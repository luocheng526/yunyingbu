import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const code = await readFile(new URL("../../../public/shared/modules/academy.js", import.meta.url), "utf8");
const css = await readFile(new URL("../../../public/academy.css", import.meta.url), "utf8");
const nav = await readFile(new URL("../../../public/shared/nav.js", import.meta.url), "utf8");

test("academy keeps the summary and its three tools on supported site routes", () => {
  const window = {};
  runInNewContext(code, { window });
  assert.deepEqual(Object.keys(window.XmModules), ["/academy", "/academy/courses", "/academy/exams", "/academy/handbook"]);
  for (const [route, module] of Object.entries(window.XmModules)) {
    assert.equal(typeof module.mount, "function");
    assert.ok(nav.includes('"' + route + '": "academy"'));
  }
});

test("the original dashboard sections stay present without invented statistics", () => {
  for (const section of ["academy-metrics", "academy-hero-row", "academy-quick-grid", "academy-recommend-grid", "academy-library-grid", "academy-learning", "academy-promotion"]) {
    assert.ok(code.includes(section), section);
    assert.ok(css.includes("." + section), section);
  }
  assert.match(code, /filter\(\(item\) => item\.published\)/);
  assert.match(code, /track\.paperReady/);
  assert.match(code, /node\.hasBody/);
  assert.match(code, /\/academy\/courses\?course=/);
  assert.match(code, /\/academy\/handbook\?section=/);
  assert.doesNotMatch(code + css, /1,240|82%|2\.4万人|近3个月利润达成|运营主管 Lv3/);
});

test("saved slide media and server-side handbook edit permissions drive rendering", () => {
  assert.match(code, /const slide = page\.slide && page\.slide\.url/);
  assert.match(code, /canEdit = Boolean\(data\.canEdit\)/);
  assert.match(code, /canEdit \?\s*'<details/);
});
