import { productGroups, fields, maxImageBytes, maxTotalImageBytes } from "./product-fields.mjs";

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
export function button(label, className = "") {
  const node = element("button", className, label);
  node.type = "button";
  return node;
}

function attachments(field, label, files, setError, allFiles) {
  const wrap = element("div", "op-attachments");
  const picker = element("input");
  picker.type = "file";
  picker.multiple = true;
  picker.accept = "image/jpeg,image/png,image/gif,image/webp";
  picker.setAttribute("aria-label", label + "上传图片");
  const list = element("div", "op-previews");
  picker.onchange = () => {
    const incoming = [...picker.files];
    picker.value = "";
    if (incoming.some(f => !f.size || f.size > maxImageBytes)) return setError("每张图片需大于 0 字节且不超过 10 MB");
    const total = [...allFiles.values()].flat().concat(incoming).reduce((sum, entry) => sum + (entry.file || entry).size, 0);
    if (total > maxTotalImageBytes) return setError("每条新品的图片合计最多 50 MB");
    setError("");
    for (const file of incoming) {
      const entry = { file, url: URL.createObjectURL(file) };
      files.push(entry);
      const tile = element("div", "op-preview");
      const img = element("img");
      img.src = entry.url;
      img.alt = file.name;
      const remove = button("×", "op-remove");
      remove.setAttribute("aria-label", "移除" + file.name);
      remove.onclick = () => {
        files.splice(files.indexOf(entry), 1);
        URL.revokeObjectURL(entry.url);
        tile.remove();
      };
      tile.append(img, remove);
      list.append(tile);
    }
  };
  wrap.append(picker, list);
  field.append(wrap);
}

export function newProductDialog(card, centerName, endpoint, onSaved) {
  const dialog = element("dialog", "op-editor");
  dialog.setAttribute("aria-label", "新增新品");
  const form = element("form", "op-form");
  const title = element("header", "op-editor-head");
  title.append(element("div", "op-center-name", centerName), element("h2", "", "新增新品"));
  const content = element("div", "op-form-scroll");
  const footer = element("footer", "op-editor-foot");
  const status = element("span", "op-form-error");
  status.setAttribute("role", "status");
  const setError = message => { status.textContent = message; };
  const cancel = button("取消", "op-secondary");
  cancel.onclick = () => dialog.close();
  const save = button("保存新品", "op-primary");
  save.type = "submit";
  footer.append(status, cancel, save);
  const images = new Map();
  const recordId = crypto.randomUUID();
  let pending = false;
  for (const group of productGroups) {
    const section = element("fieldset", "op-fieldset");
    section.append(element("legend", "", group.title));
    const grid = element("div", "op-form-grid");
    for (const [key, title, type] of group.fields) {
      const block = element("div", "op-field" + (type === "photos" || type === "long" ? " op-wide" : ""));
      const id = "op-" + recordId + "-" + key;
      const label = element("label", "", title.replace(/\n/g, " ") + (key === "name" ? " *" : ""));
      label.htmlFor = id;
      const input = element(type === "long" || type === "photos" ? "textarea" : "input");
      input.id = id;
      input.name = key;
      input.required = key === "name";
      input.maxLength = 5000;
      if (type === "date") input.type = "date";
      if (input.tagName === "TEXTAREA") input.rows = 2;
      block.append(label, input);
      if (type === "photos") {
        images.set(key, []);
        attachments(block, title.split("\n")[0], images.get(key), setError, images);
      }
      grid.append(block);
    }
    section.append(grid);
    content.append(section);
  }
  form.append(title, content, footer);
  dialog.append(form);
  dialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    for (const list of images.values()) for (const entry of list) URL.revokeObjectURL(entry.url);
    dialog.remove();
  }, { once: true });
  form.onsubmit = async event => {
    event.preventDefault();
    if (pending) return;
    const name = form.elements.namedItem("name");
    if (!name.value.trim()) { name.focus(); setError("请填写产品名称"); return; }
    const data = new FormData();
    data.set("id", recordId);
    for (const [key] of fields) data.set(key, form.elements.namedItem(key).value.trim());
    for (const [key, list] of images) for (const { file } of list) data.append("photo:" + key, file);
    pending = true;
    content.inert = true;
    cancel.disabled = save.disabled = true;
    save.textContent = "保存中…";
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.id !== recordId) {
        throw new Error(response.status === 403 ? "当前账号没有新增权限" : result.error || "保存失败，请重试");
      }
      onSaved(result);
      dialog.close();
    } catch (error) {
      setError(error instanceof TypeError ? "连接失败，请重试，已填写内容仍保留" : error.message);
    } finally {
      pending = false;
      content.inert = false;
      cancel.disabled = save.disabled = false;
      save.textContent = "保存新品";
    }
  };
  card.append(dialog);
  dialog.showModal();
}
