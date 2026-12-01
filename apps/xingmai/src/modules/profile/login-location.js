import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { BlockList, isIP } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// XDB v3 file format and data: https://github.com/lionsoul2014/ip2region/tree/v3.18.0
const DATA_URL = "https://raw.githubusercontent.com/lionsoul2014/ip2region/c1a1fc7d5941760db3f8431dc05c48cf7f0e30a1/data/";
const databases = {
  4: { size: 11122036, hash: "8e31bbdccb5bf21028af10592d4312ec975da0bffa108c0c5d862a12190f9ad3" },
  6: { size: 37277813, hash: "939f6b46bd2b8bec3cf7c5ceb8ba782266ae9b1f35b5ba7916700dec0b7506ed" }
};
const displayCountries = new Intl.DisplayNames(["zh-CN"], { type: "region" });
const nonPublic = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3]
]) nonPublic.addSubnet(network, bits, "ipv4");
for (const [network, bits] of [["::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32]]) {
  nonPublic.addSubnet(network, bits, "ipv6");
}

function ipBytes(ip, version) {
  if (version === 4) return Buffer.from(ip.split(".").map(Number));
  if (ip.includes(".")) {
    const bytes = ipBytes(ip.slice(ip.lastIndexOf(":") + 1), 4);
    ip = ip.slice(0, ip.lastIndexOf(":") + 1) + bytes.readUInt16BE(0).toString(16) + ":" + bytes.readUInt16BE(2).toString(16);
  }
  const [head, tail] = ip.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const groups = tail === undefined ? start : [...start, ...Array(8 - start.length - end.length).fill("0"), ...end];
  const result = Buffer.alloc(16);
  groups.forEach((group, index) => result.writeUInt16BE(Number.parseInt(group, 16), index * 2));
  return result;
}

function lookup(db, address) {
  const index = 256 + (address[0] * 256 + address[1]) * 8;
  const first = db.readUInt32LE(index);
  const last = db.readUInt32LE(index + 4);
  if (!first || !last) return "";
  const width = address.length;
  const size = width * 2 + 6;
  const compare = width === 4
    ? (offset) => address.readUInt32BE() - db.readUInt32LE(offset)
    : (offset) => address.compare(db, offset, offset + width);
  let low = 0;
  let high = Math.floor((last - first) / size);
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const offset = first + middle * size;
    if (compare(offset) < 0) high = middle - 1;
    else if (compare(offset + width) > 0) low = middle + 1;
    else {
      const length = db.readUInt16LE(offset + width * 2);
      const start = db.readUInt32LE(offset + width * 2 + 2);
      return db.toString("utf8", start, start + length);
    }
  }
  return "";
}

function verified(data, spec) {
  return data.length === spec.size && createHash("sha256").update(data).digest("hex") === spec.hash;
}

async function loadData(version, spec, localDir) {
  const filename = `ip2region_v${version}.xdb`;
  const dir = localDir || join(tmpdir(), "xingmai-ip2region");
  const file = join(dir, localDir ? filename : spec.hash + ".xdb");
  const cached = await readFile(file).catch(() => null);
  if (cached && verified(cached, spec)) return cached;
  if (localDir) throw new Error("Configured XDB is missing or failed checksum");

  const res = await fetch(DATA_URL + filename, { redirect: "error", signal: AbortSignal.timeout(45_000) });
  if (!res.ok || Number(res.headers.get("content-length")) !== spec.size) {
    await res.body?.cancel();
    throw new Error("XDB download failed");
  }
  const data = Buffer.from(await res.arrayBuffer());
  if (!verified(data, spec)) throw new Error("XDB checksum failed");
  const temporary = file + "." + randomUUID();
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(temporary, data, { mode: 0o600, flag: "wx" });
    await rename(temporary, file);
  } catch {
    await rm(temporary, { force: true }).catch(() => {});
  }
  return data;
}

function database(version, localDir) {
  const spec = databases[version];
  if (!spec.pending && (!spec.retryAt || spec.retryAt <= Date.now())) {
    spec.pending = loadData(version, spec, localDir).catch((error) => {
      console.error(`Login IP location data (IPv${version}) unavailable`, error.message);
      spec.pending = null;
      spec.retryAt = Date.now() + 60_000;
      return null;
    });
  }
  return spec.pending;
}

export function warmLoginLocations() {
  const localDir = process.env.XM_LOGIN_GEOIP_DIR;
  database(4, localDir);
  database(6, localDir);
}

export async function loginLocation(ip, download = false) {
  const version = isIP(ip);
  const localDir = process.env.XM_LOGIN_GEOIP_DIR;
  if (!version || ip.includes("%") || !(download || localDir) || nonPublic.check(ip, "ipv" + version)) return null;
  const pending = database(version, localDir);
  if (!pending) return null;
  // Logins continue while a cold or unavailable lookup database is being loaded.
  const data = await Promise.race([pending, delay(500, null, { ref: false })]);
  if (!data) return null;
  const [countryName, regionName, cityName, , country] = lookup(data, ipBytes(ip, version)).split("|");
  if (!countryName || countryName === "0" || !/^[A-Z]{2}$/.test(country || "") || country === "ZZ") return null;
  const region = regionName === "0" ? "" : regionName || "";
  const city = cityName === "0" ? "" : cityName || "";
  const name = displayCountries.of(country) || countryName;
  const label = [...new Set(country === "CN" && (region || city) ? [region, city] : [name, region, city])]
    .filter(Boolean).join(" · ");
  return { country, region, city, label };
}

export function locationChanged(previous, current) {
  if (!previous) return false;
  if (previous.country !== current.country) return true;
  if (!previous.region || !current.region) return false;
  if (previous.region !== current.region) return true;
  return Boolean(previous.city && current.city && previous.city !== current.city);
}

export function mostPreciseLocation(previous, current) {
  if (!previous || locationChanged(previous, current)) return current;
  if ((!current.region && previous.region) || (!current.city && previous.city)) return previous;
  return current;
}
