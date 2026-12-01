const api = "/api/profile/login-device-rules";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const styles = `
  .xm-device-rules{box-sizing:border-box;width:min(760px,calc(100vw - 32px));max-height:calc(100dvh - 32px);padding:0;border:1px solid var(--xm-line,#dce4ed);border-radius:14px;background:var(--xm-card,#fff);color:var(--xm-ink,#182236);box-shadow:0 20px 60px #12213a38}
  .xm-device-rules::backdrop{background:#0b183d66}
  .xm-device-rules header{padding:18px 20px;border-bottom:1px solid var(--xm-line,#e1e7f0);display:flex;gap:16px;align-items:start;justify-content:space-between}
  .xm-device-rules h2{font-size:18px;margin:0 0 6px}
  .xm-device-rules p,.xm-device-rules small{color:var(--xm-muted,#54647c);font-size:13px;margin:0}
  .xm-device-rules .rules-body{padding:14px 20px 18px}
  .xm-device-rules .rules-tabs,.xm-device-rules .rules-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
  .xm-device-rules button,.xm-device-rules input,.xm-device-rules select{font:inherit;color:inherit;border:1px solid var(--xm-line,#dce4ed);border-radius:8px;min-height:34px;padding:5px 10px;background:var(--xm-card,#fff)}
  .xm-device-rules button{cursor:pointer;white-space:nowrap}
  .xm-device-rules button[aria-pressed=true]{color:var(--xm-primary,#1769e8);border-color:var(--xm-primary,#1769e8)}
  .xm-device-rules button:disabled{cursor:wait;opacity:.65}
  .xm-device-rules input{box-sizing:border-box;max-width:100%}
  .xm-device-rules .rules-table{max-height:min(55vh,470px);overflow:auto}
  .xm-device-rules table{border-collapse:collapse;text-align:left;width:100%;min-width:460px;font-size:13px}
  .xm-device-rules th,.xm-device-rules td{padding:8px;white-space:nowrap;border-bottom:1px solid var(--xm-line,#e1e7f0)}
  .xm-device-rules th{position:sticky;top:0;background:var(--xm-card,#fff)}
  .xm-device-rules td small{display:block;margin-top:2px}
  .xm-device-rules .rules-action{width:1%;text-align:right}
  .xm-device-rules .rules-status:not(:empty){margin:8px 0 12px}
  .xm-device-rules .rules-status.is-error{color:var(--xm-ui-red,#c32932)}
  .xm-device-rules .rules-empty{padding:12px 0}
  .xm-device-rules [hidden]{display:none!important}
`;

async function request(options) {
  const result = await fetch(api, { credentials: "same-origin", ...options });
  const data = await result.json().catch(() => ({}));
  if (!result.ok || !data.ok) throw new Error(data.error || "暂时无法读取登录验证码设置");
  return data;
}

export function openLoginDeviceRules(trigger) {
  const dialog = document.createElement("dialog");
  dialog.className = "xm-device-rules";
  dialog.setAttribute("aria-labelledby", "login-device-rules-title");
  dialog.innerHTML = `
    <style>${styles}</style>
    <header><div>
      <h2 id="login-device-rules-title">新设备验证码</h2>
      <p>给已开通邮件验证的团队追加规则，验证码发给对应经理。</p>
    </div><button type="button" data-close>关闭</button></header>
    <div class="rules-body">
      <div class="rules-tabs" role="group" aria-label="规则类型">
        <button type="button" aria-pressed="true" data-mode="person">按人员</button>
        <button type="button" aria-pressed="false" data-mode="role">按职级</button>
      </div>
      <div class="rules-filters">
        <select aria-label="团队"></select>
        <input type="search" aria-label="搜索姓名或账号" placeholder="搜索姓名或账号">
      </div>
      <p class="rules-status" role="status"></p>
      <div class="rules-table"></div>
    </div>
  `;
  const teamSelect = dialog.querySelector("select");
  const search = dialog.querySelector("input");
  const tip = dialog.querySelector(".rules-status");
  const table = dialog.querySelector(".rules-table");
  const modes = [...dialog.querySelectorAll("[data-mode]")];
  let data;
  let mode = "person";
  let items = [];
  let saving = false;
  let closed = false;

  const setStatus = (text, error = false) => {
    tip.textContent = text;
    tip.classList.toggle("is-error", error);
  };

  function action(item, index) {
    if (mode === "person" && item.defaultRequired && !item.enabled) return "—";
    const label = item.enabled ? "取消" : "启用";
    return '<button type="button" data-rule-index="' + index + '">' + label +
      (mode === "person" ? "个人规则" : "职级规则") + "</button>";
  }

  function render() {
    if (!data) return;
    const team = data.teams.find((entry) => entry.name === teamSelect.value);
    const keyword = search.value.trim().toLowerCase();
    const byPerson = mode === "person";
    if (byPerson) {
      items = data.people.filter((person) =>
        (!team || person.team === team.name) &&
        [person.name, person.username].some((value) => String(value).toLowerCase().includes(keyword)));
    } else {
      items = team?.roles || [];
    }
    if (!items.length) {
      table.innerHTML = '<p class="rules-empty">' +
        (data.teams.length ? "暂无匹配的规则对象" : "暂无可配置的团队，请确认对应经理已设置收件邮箱") + "</p>";
      return;
    }

    const columns = byPerson ? ["成员", "职级", "团队", "验证规则", "操作"] : ["职级", "验证规则", "操作"];
    table.innerHTML = '<table aria-label="新设备验证码规则"><thead><tr>' +
      columns.map((name) => '<th scope="col">' + name + "</th>").join("") + "</tr></thead><tbody>" +
      items.map((item, index) => {
        if (!byPerson) {
          return "<tr><td>" + escapeHtml(item.name) + "</td><td>" + (item.enabled ? "已启用" : "未启用") +
            '</td><td class="rules-action">' + action(item, index) + "</td></tr>";
        }
        const roleEnabled = data.teams.find((entry) => entry.name === item.team)?.roles
          .some((role) => role.name === item.role && role.enabled);
        const sources = [item.defaultRequired && "默认规则", item.enabled && "个人规则", roleEnabled && "职级规则"]
          .filter(Boolean).join("、") || "未启用";
        return "<tr><td><strong>" + escapeHtml(item.name) + "</strong>" +
          (item.username === item.name ? "" : "<small>" + escapeHtml(item.username) + "</small>") +
          "</td><td>" + escapeHtml(item.role) + "</td><td>" + escapeHtml(item.team) +
          "</td><td>" + sources + '</td><td class="rules-action">' + action(item, index) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function switchMode(next) {
    mode = next;
    search.hidden = mode === "role";
    const allTeams = teamSelect.querySelector('option[value=""]');
    if (allTeams) allTeams.disabled = mode === "role";
    if (mode === "role" && !teamSelect.value) teamSelect.value = data.teams[0]?.name || "";
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    render();
  }

  async function save(event) {
    const button = event.target.closest("[data-rule-index]");
    if (!button || saving) return;
    const item = items[Number(button.dataset.ruleIndex)];
    if (!item) return;
    const enabled = !item.enabled;
    const update = mode === "person" ? { kind: "person", id: item.id, enabled } :
      { kind: "role", team: teamSelect.value, role: item.name, enabled };
    saving = true;
    dialog.setAttribute("aria-busy", "true");
    const controls = [button, teamSelect, search, ...modes];
    for (const control of controls) control.disabled = true;
    setStatus("正在保存…");
    try {
      await request({
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update)
      });
      if (closed) return;
      item.enabled = enabled;
      render();
      table.querySelector('[data-rule-index="' + button.dataset.ruleIndex + '"]')?.focus();
      setStatus("规则已保存，下次从新设备登录时生效。");
    } catch (error) {
      if (!closed) setStatus(error.message, true);
    } finally {
      saving = false;
      for (const control of controls) control.disabled = false;
      dialog.removeAttribute("aria-busy");
    }
  }

  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    closed = true;
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }, { once: true });
  for (const button of modes) button.addEventListener("click", () => {
    if (data && !saving) switchMode(button.dataset.mode);
  });
  teamSelect.addEventListener("change", render);
  search.addEventListener("input", render);
  table.addEventListener("click", save);
  document.body.append(dialog);
  dialog.showModal();
  setStatus("正在读取规则…");
  request().then((result) => {
    if (closed) return;
    data = result;
    teamSelect.replaceChildren(new Option("全部团队", ""), ...data.teams.map((team) => new Option(team.name, team.name)));
    setStatus("");
    render();
  }).catch((error) => { if (!closed) setStatus(error.message, true); });
  return () => { if (dialog.open) dialog.close(); };
}
