export function openMetricPicker(card, metrics, applied, onApply) {
  const draft = [...applied];
  const dialog = document.createElement("dialog");
  dialog.className = "tg-metric-dialog";
  dialog.setAttribute("aria-label", "更多数据");
  dialog.innerHTML = `
    <header><h2>更多数据</h2><button type="button" data-close aria-label="关闭">×</button></header>
    <div class="tg-picker-body">
      <section class="tg-available">
        <input type="search" aria-label="搜索指标" placeholder="输入指标关键字" autofocus>
        <div class="tg-options"></div><p hidden>暂无匹配指标</p>
      </section>
      <section class="tg-selected"><h3 aria-live="polite"></h3><div class="tg-selected-list"></div></section>
    </div>
    <footer><button type="button" data-cancel class="op-secondary">取消</button>
    <button type="button" data-confirm class="op-primary">确定</button></footer>`;
  const search = dialog.querySelector("input[type=search]");
  const options = dialog.querySelector(".tg-options");
  const chosen = dialog.querySelector(".tg-selected-list");
  const checkboxes = new Map();
  let draggedKey = null;
  function clearDropMark() {
    chosen.querySelector("[data-drop]")?.removeAttribute("data-drop");
  }
  function move(key, nextIndex) {
    const index = draft.indexOf(key);
    if (index === nextIndex || nextIndex < 0 || nextIndex >= draft.length) return;
    draft.splice(index, 1);
    draft.splice(nextIndex, 0, key);
    renderChosen();
    chosen.children[nextIndex].firstElementChild.focus();
  }
  function remove(key) {
    draft.splice(draft.indexOf(key), 1);
    checkboxes.get(key).checked = false;
    renderChosen();
  }
  function renderChosen() {
    dialog.querySelector("h3").textContent = "已选 " + draft.length + " / " + metrics.size;
    chosen.replaceChildren(...draft.map((key, index) => {
      const row = document.createElement("div");
      const label = metrics.get(key)[0];
      const name = document.createElement("span");
      name.textContent = label;
      name.className = "tg-drag-metric";
      name.draggable = true;
      name.tabIndex = 0;
      name.title = "拖动调整顺序，也可用上下方向键移动";
      name.onkeydown = event => {
        if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        move(key, index + (event.key === "ArrowUp" ? -1 : 1));
      };
      name.ondragstart = event => {
        draggedKey = key;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", label);
        row.classList.add("tg-dragging");
      };
      name.ondragend = () => {
        draggedKey = null;
        row.classList.remove("tg-dragging");
        clearDropMark();
      };
      const insertAfter = event => event.clientY >= row.getBoundingClientRect().top + row.offsetHeight / 2;
      row.ondragover = event => {
        if (draggedKey === null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        clearDropMark();
        if (key !== draggedKey) row.dataset.drop = insertAfter(event) ? "after" : "before";
      };
      row.ondragleave = event => {
        if (!row.contains(event.relatedTarget)) row.removeAttribute("data-drop");
      };
      row.ondrop = event => {
        if (draggedKey === null) return;
        event.preventDefault();
        const source = draggedKey;
        draggedKey = null;
        clearDropMark();
        if (source !== key) {
          const slot = index + Number(insertAfter(event));
          move(source, slot - Number(draft.indexOf(source) < slot));
        }
      };
      const del = document.createElement("button");
      del.type = "button";
      del.textContent = "×";
      del.setAttribute("aria-label", "移除 " + label);
      del.onclick = () => {
        remove(key);
        const adjacent = chosen.children[Math.min(index, draft.length - 1)];
        (adjacent?.lastElementChild || search).focus();
      };
      row.append(name, del);
      return row;
    }));
  }
  for (const [key, [name]] of metrics) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = draft.includes(key);
    checkboxes.set(key, input);
    input.onchange = () => {
      if (!input.checked) { remove(key); return; }
      draft.push(key);
      renderChosen();
    };
    label.append(input, name);
    options.append(label);
  }
  search.oninput = () => {
    const keyword = search.value.trim().toLowerCase();
    for (const label of options.children) label.hidden = !label.textContent.toLowerCase().includes(keyword);
    dialog.querySelector(".tg-available p").hidden = !!options.querySelector("label:not([hidden])");
  };
  renderChosen();
  dialog.querySelector("[data-confirm]").onclick = () => { onApply(draft); dialog.close(); };
  dialog.querySelector("[data-cancel]").onclick = dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  card.append(dialog);
  dialog.showModal();
}
