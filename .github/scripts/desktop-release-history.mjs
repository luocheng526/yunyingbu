import assert from "node:assert/strict";

const manifestNames = { windows: "desktop-update.json", mac: "desktop-update-mac.json" };
const tagPatterns = {
  windows: /^desktop-v0\.3\.(0|[1-9][0-9]{0,4})$/,
  mac: /^desktop-mac-v0\.3\.(0|[1-9][0-9]{0,4})$/,
};

export async function recentDesktopVersions(version, platform, readPage) {
  const current = Number(version.split(".").at(-1));
  const revisions = new Set([current]);
  for (let page = 1; page <= 30; page++) {
    const releases = await readPage("/releases?per_page=100&page=" + page);
    assert.ok(Array.isArray(releases), "GitHub release history is missing");
    for (const release of releases) {
      const revision = Number(tagPatterns[platform].exec(release.tag_name)?.[1]);
      if (revision < current && !release.draft && release.published_at &&
          (platform === "mac" || !release.prerelease) &&
          release.assets.some(asset => asset.name === manifestNames[platform] && asset.state === "uploaded")) {
        revisions.add(revision);
      }
    }
    if (releases.length < 100) {
      return [...revisions].sort((a, b) => b - a).slice(0, 10).map(revision => "0.3." + revision);
    }
  }
  throw new Error("Could not finish scanning desktop release history");
}
