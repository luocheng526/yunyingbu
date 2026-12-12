import { productGroups, fields } from "./product-fields.mjs";
import { button, element, newProductDialog } from "./product-entry.mjs";

function viewPhoto(card, img) {
  const dialog = element("dialog", "op-photo-dialog");
  dialog.setAttribute("aria-label", "查看图片");
  const close = button("关闭", "op-secondary");
  close.onclick = () => dialog.close();
  const full = element("img");
  full.src = img.src;
  full.alt = img.alt;
  dialog.append(full, close);
  card.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
}

export function productTable(center, centerName) {
    if (!document.getElementById("operations-products-css")) {
      const css = document.createElement("link");
      css.id = "operations-products-css";
      css.rel = "stylesheet";
      css.href = "/shared/operations-products.css";
      document.head.appendChild(css);
    }
    const card = document.createElement("div");
    card.className = "op-products";
    const shortcuts = document.createElement("nav");
    shortcuts.className = "op-jumps";
    shortcuts.setAttribute("aria-label", "定位到表格分组");
    const viewport = document.createElement("div");
    viewport.className = "op-sheet-scroll";
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-label", "新品管理表，可横向滚动");
    const table = document.createElement("table");
    table.setAttribute("aria-label", "新品管理");
    const head = table.createTHead();
    const groups = head.insertRow();
    const columns = head.insertRow();
    for (const group of productGroups) {
      const band = document.createElement("th");
      band.scope = "colgroup";
      band.colSpan = group.fields.length;
      band.textContent = group.title;
      if (group.note) {
        const note = document.createElement("span");
        note.className = "op-buy-note";
        note.textContent = group.note;
        band.append(note);
      }
      groups.append(band);
      for (const [, title] of group.fields) {
        const field = document.createElement("th");
        field.scope = "col";
        field.textContent = title;
        columns.append(field);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = group.title;
      button.addEventListener("click", () => {
        viewport.scrollLeft += band.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
      });
      shortcuts.append(button);
    }
    const body = table.createTBody();
    viewport.append(table);
    const empty = document.createElement("p");
    empty.className = "op-empty";
    empty.textContent = "暂无新品记录";
    const endpoint = "/api/operations-products/" + center;
    const add = button("新增新品", "op-primary op-add");
    add.onclick = () => newProductDialog(card, centerName, endpoint, item => {
      mergeRecords([item]);
      notice.textContent = "已保存新品：" + item.values.name;
    });
    const notice = element("span", "op-saved");
    notice.setAttribute("role", "status");
    const toolbar = element("div", "op-sheet-toolbar");
    const acl = window.__xmBootUser?.siteAcl;
    toolbar.append(shortcuts, notice);
    if (!acl?.configured || acl.paths?.["/" + center + "/new-products"]?.edit) toolbar.append(add);
    card.append(toolbar, viewport, empty);
    const records = new Map();
    function mergeRecords(items) {
      for (const item of items) records.set(item.id, item);
      body.replaceChildren();
      const ordered = Array.from(records.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      for (const item of ordered) {
        const row = body.insertRow();
        for (const [key, title] of fields) {
          const cell = row.insertCell();
          cell.textContent = item.values[key] || "";
          for (const photo of item.photos[key] || []) {
            const show = button("", "op-thumbnail");
            show.setAttribute("aria-label", "查看" + title.split("\n")[0] + "：" + photo.name);
            const img = element("img");
            img.loading = "lazy";
            img.alt = photo.name;
            img.src = endpoint + "/" + item.id + "/" + photo.file;
            show.append(img);
            show.onclick = () => viewPhoto(card, img);
            cell.append(show);
          }
        }
      }
      empty.hidden = records.size > 0;
      empty.textContent = "暂无新品记录";
    }
    async function loadRecords() {
      empty.textContent = "正在读取新品…";
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        if (!response.ok) throw new Error();
        const { items } = await response.json();
        mergeRecords(items);
      } catch {
        empty.hidden = false;
        empty.textContent = "新品记录读取失败 ";
        const retry = button("重新加载", "op-secondary");
        retry.onclick = loadRecords;
        empty.append(retry);
      }
    }
    loadRecords();
    return card;
  }

