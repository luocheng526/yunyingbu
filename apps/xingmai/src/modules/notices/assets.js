import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

// Ship the large local inference models and fonts in fixed-size release artifacts.
// The browser receives the original byte stream and can cache it on the device.
const manifest = JSON.parse(fs.readFileSync(new URL("./assets.json", import.meta.url), "utf8"));
const types = { ttf: "font/ttf", wasm: "application/wasm", onnx: "application/octet-stream" };

export async function sendNoticeAsset(req, res, next) {
  const name = req.params.name;
  if (!Object.hasOwn(manifest, name)) return res.sendStatus(404);
  const { key, bytes, parts } = manifest[name];
  async function* readParts() {
    for (let index = 0; index < parts; index++) {
      const file = new URL(`./assets/${key}/${index}.bin`, import.meta.url);
      yield* fs.createReadStream(file);
    }
  }
  try {
    res.set({ "Content-Type": types[name.split(".").pop()], "Content-Length": String(bytes),
      "Cache-Control": "private, max-age=86400", ETag: '"' + key + '"' });
    if (req.fresh) return res.status(304).end();
    if (req.method === "HEAD") return res.end();
    await pipeline(Readable.from(readParts()), res);
  } catch (error) {
    if (!res.destroyed) next(error);
  }
}
