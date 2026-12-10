
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const code = await readFile(new URL("../../../public/shared/modules/academy.js", import.meta.url), "utf8");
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

test("the summary uses published resources and links to the matching item", () => {
  assert.match(code, /filter\(\(item\) => item\.published\)/);
  assert.match(code, /filter\(\(item\) => item\.paperReady\)/);
  assert.match(code, /if \(node\.hasBody\)/);
  assert.match(code, /\/academy\/courses\?course=/);
  assert.match(code, /\/academy\/handbook\?section=/);
  assert.doesNotMatch(code, /1,240|82%|申请晋升|推荐课程|正在打开这一档/);
});

test("saved slide media and server-side handbook edit permissions drive rendering", () => {
  assert.match(code, /const slide = page\.slide && page\.slide\.url/);
  assert.match(code, /canEdit = Boolean\(data\.canEdit\)/);
  assert.match(code, /canEdit \?\s*'<details/);
});
