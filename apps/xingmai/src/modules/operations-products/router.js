import express from "express";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fields, maxImageBytes, maxTotalImageBytes } from "../../../public/shared/product-fields.mjs";
import { orgNavFlags } from "../home/nav-items.js";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const photoKeys = new Set(fields.filter(([, , type]) => type === "photos").map(([key]) => key));
const formats = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
const defaultDir = fileURLToPath(new URL("../../../data/operations-products/", import.meta.url));
const invalid = message => Object.assign(new Error(message), { status: 400 });

function imageFormat(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "png";
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "jpg";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "gif";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  throw invalid("请选择 PNG、JPEG、WebP 或 GIF 图片");
}

async function readRecord(dir, id) {
  return JSON.parse(await readFile(path.join(dir, id, "record.json"), "utf8"));
}

async function saveProduct(dir, req) {
  if (!Buffer.isBuffer(req.body)) throw invalid("请选择表单内容并重新保存");
  let form;
  try {
    form = await new Response(req.body, { headers: { "Content-Type": req.get("Content-Type") } }).formData();
  } catch { throw invalid("表单或图片未完整上传，请重试"); }
  const id = form.get("id");
  if (typeof id !== "string" || !uuid.test(id)) throw invalid("新品记录编号无效");
  const values = {};
  for (const [key] of fields) {
    const value = form.get(key) ?? "";
    if (typeof value !== "string" || value.length > 5000) throw invalid("单个字段最多填写 5000 字");
    values[key] = value.trim();
  }
  if (!values.name) throw invalid("请填写产品名称");
  const record = { id, createdAt: new Date().toISOString(), values, photos: {} };
  await mkdir(dir, { recursive: true });
  const staging = await mkdtemp(path.join(dir, ".upload-"));
  try {
    let total = 0;
    for (const [key, image] of form) {
      if (typeof image === "string") continue;
      if (!photoKeys.has(key.slice(6)) || !key.startsWith("photo:")) throw invalid("图片字段无效");
      total += image.size;
      if (!image.size || image.size > maxImageBytes || total > maxTotalImageBytes) throw invalid("每张图片限 10 MB，每条新品图片共限 50 MB");
      const bytes = Buffer.from(await image.arrayBuffer());
      const file = randomUUID() + "." + imageFormat(bytes);
      await writeFile(path.join(staging, file), bytes);
      (record.photos[key.slice(6)] ||= []).push({ file, name: image.name });
    }
    await writeFile(path.join(staging, "record.json"), JSON.stringify(record));
    try {
      await rename(staging, path.join(dir, id));
    } catch (error) {
      if (!["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"].includes(error.code)) throw error;
      // A retry after a lost response receives the already committed record.
      return await readRecord(dir, id);
    }
    return record;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export function productsRouter(baseDir = defaultDir) {
  const router = express.Router();
  router.use("/:center", (req, res, next) => {
    const { center } = req.params;
    if (!["shen", "han"].includes(center)) return res.sendStatus(404);
    if (!req.user) return res.sendStatus(401);
    const access = req.user.siteAcl;
    const page = access?.paths?.["/" + center + "/new-products"];
    if (!orgNavFlags(req.user)[center] || (access?.configured && (!page?.enter || (req.method === "POST" && !page.edit)))) return res.sendStatus(403);
    res.locals.productDir = path.join(baseDir, center);
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/:center", async (_req, res, next) => {
    try {
      const dir = res.locals.productDir;
      const ids = await readdir(dir).catch(error => { if (error.code === "ENOENT") return []; throw error; });
      const items = await Promise.all(ids.filter(id => uuid.test(id)).map(id => readRecord(dir, id)));
      res.json({ items: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
    } catch (error) { next(error); }
  });
  router.post("/:center", express.raw({ type: "multipart/form-data", limit: maxTotalImageBytes + 1024 * 1024 }), async (req, res, next) => {
    try { res.status(201).json(await saveProduct(res.locals.productDir, req)); } catch (error) { next(error); }
  });
  router.get("/:center/:id/:file", (req, res) => {
    const { id, file } = req.params;
    const [stem, ext, extra] = file.split(".");
    if (!uuid.test(id) || !uuid.test(stem) || extra !== undefined || !Object.hasOwn(formats, ext)) return res.sendStatus(404);
    res.set("X-Content-Type-Options", "nosniff").type(formats[ext]).sendFile(path.join(res.locals.productDir, id, file));
  });
  router.use((error, _req, res, _next) => {
    const status = error.status || 500;
    res.status(status).json({ error: status === 413 ? "每条新品图片共限 50 MB" : status === 400 ? error.message : "读取或保存失败，请重试" });
  });
  return router;
}
