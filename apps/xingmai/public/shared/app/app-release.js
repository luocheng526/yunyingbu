(() => {
  "use strict";

  const cursorKey = "xmAppliedSiteRelease";
  const urlKey = "_xmRelease";
  const compare = (a, b) => a.at - b.at || a.id - b.id;
  const valid = value => value && Number.isSafeInteger(value.id) && value.id >= 0 &&
    Number.isSafeInteger(value.at) && value.at >= 0;

  function clearReleaseMarker(marker) {
    function clear() {
      const url = new URL(location.href);
      if (url.searchParams.get(urlKey) !== marker) return;
      url.searchParams.delete(urlKey);
      history.replaceState(history.state, "", url);
    }

    if (!window.XmDesktop || document.getElementById("xd-controls")) {
      clear();
      return;
    }

    // The desktop main process checks the navigation URL before attaching its
    // controls. Keep that URL stable until it has completed the check.
    const observer = new MutationObserver(() => {
      if (!document.getElementById("xd-controls")) return;
      observer.disconnect();
      clear();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
  }

  function start() {
    // Every production release now has a Windows installer. Its existing
    // native updater shows the notification, including when the window is hidden.
    if (window.XmDesktop?.platform === "win32") return;
    const toolbar = document.querySelector(".xm-user");
    if (!toolbar || !document.documentElement.classList.contains("xm-installed-app")) return;

    function remember(release) {
      applied = release;
      try { localStorage.setItem(cursorKey, JSON.stringify(release)); } catch (_) {}
    }

    let applied = null;
    try {
      const stored = JSON.parse(localStorage.getItem(cursorKey));
      if (valid(stored)) applied = stored;
    } catch (_) {}
    const url = new URL(location.href);
    const token = url.searchParams.get(urlKey)?.match(/^(\d+)\.(\d+)$/);
    if (token) {
      const loaded = { id: Number(token[1]), at: Number(token[2]) };
      if (valid(loaded) && (!applied || compare(loaded, applied) > 0)) remember(loaded);
      clearReleaseMarker(token[0]);
    }

    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = "/shared/app/app-release.css";
    document.head.appendChild(style);

    const entry = document.createElement("button");
    entry.type = "button";
    entry.id = "xm-site-release-entry";
    entry.textContent = "有更新";
    entry.setAttribute("aria-haspopup", "dialog");
    entry.hidden = true;
    toolbar.prepend(entry);

    const dialog = document.createElement("dialog");
    dialog.id = "xm-site-release-dialog";
    dialog.setAttribute("aria-labelledby", "xm-site-release-title");
    dialog.innerHTML = `
      <h2 id="xm-site-release-title">页面有更新</h2>
      <p>请先保存正在编辑的内容，再应用更新。</p>
      <p role="status" hidden></p>
      <form method="dialog">
        <button type="submit" autofocus>稍后</button>
        <button type="button" data-apply>应用更新</button>
      </form>
    `;
    document.body.appendChild(dialog);
    const title = dialog.querySelector("h2");
    const status = dialog.querySelector('[role="status"]');
    const apply = dialog.querySelector("[data-apply]");
    let pending = null;
    let notified = applied;

    function show() {
      if (!dialog.open) dialog.showModal();
    }
    entry.addEventListener("click", show);
    apply.addEventListener("click", async () => {
      if (!pending) return;
      const release = pending;
      status.hidden = false;
      status.textContent = "正在加载新版…";
      apply.disabled = true;
      try {
        await window.__xmApplySiteRelease(`${release.id}.${release.at}`);
        status.hidden = true;
      } catch (_) {
        status.textContent = "暂时无法加载新版，请稍后重试。";
      } finally {
        apply.disabled = false;
      }
    });

    const events = new EventSource("/api/desktop/release-events?site=1");
    events.addEventListener("site-release", event => {
      let releases;
      try { releases = JSON.parse(event.data); } catch (_) { return; }
      if (!Array.isArray(releases)) return;
      releases = releases.filter(valid).sort((a, b) => compare(b, a));
      if (!applied) {
        // The first page load already used the current deployment.
        remember(releases[0] || { id: 0, at: 0 });
        notified = applied;
        return;
      }
      const unseen = releases.filter(release => compare(release, applied) > 0);
      if (!unseen.length) return;
      pending = unseen[0];
      entry.hidden = false;
      title.textContent = unseen.length === 1 ? "页面有更新" : `有 ${unseen.length} 项页面更新`;
      if (compare(pending, notified) > 0) {
        notified = pending;
        show();
      }
    });
    window.addEventListener("pagehide", event => {
      if (!event.persisted) events.close();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
