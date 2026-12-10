(function () {
  'use strict';
  if (!window.XmDesktop || document.getElementById('xd-controls')) return;
  const root = document.documentElement;
  root.classList.add('xm-native');
  const login = !!document.getElementById('login-form');
  const logo = __XM_APP_ICON__;
  const paths = {
    minimize:'<path d="M5 12h14"/>',
    maximize:'<rect x="5" y="5" width="14" height="14" rx="2"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    center:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M1 12h2m18 0h2M12 1v2m0 18v2"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon:'<path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z"/>',
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
  function button(name, symbol, callback) {
    const b=document.createElement('button');b.type='button';b.title=name;b.setAttribute('aria-label',name);b.innerHTML=icon(symbol);b.addEventListener('click',callback);return b;
  }
  const controls=document.createElement('div');controls.id='xd-controls';controls.className='xd-controls';
  controls.append(button('恢复居中大小','center',()=>window.XmDesktop.center()),button('最小化','minimize',()=>window.XmDesktop.minimize()),button('最大化或还原','maximize',()=>window.XmDesktop.maximize()),button('关闭 App','close',()=>window.XmDesktop.close()));
  const top=document.querySelector('.xm-topbar');
  if (top || login) {
    const themeKey = 'xm-desktop-theme';
    let theme;
    try { theme = localStorage.getItem(themeKey); } catch (_) {}
    if (theme !== 'light' && theme !== 'dark') theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    const themeButton = button('切换深浅色', 'moon', () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(themeKey, theme); } catch (_) {}
      applyTheme();
    });
    themeButton.className = 'xd-theme-toggle';

    function applyTheme() {
      if (root.dataset.theme !== theme) root.dataset.theme = theme;
      root.style.colorScheme = theme;
      const label = theme === 'dark' ? '切换浅色' : '切换深色';
      themeButton.title = label;
      themeButton.setAttribute('aria-label', label);
      themeButton.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
    }
    new MutationObserver(() => {
      if (root.dataset.theme !== theme) applyTheme();
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    applyTheme();
    controls.prepend(themeButton);
  }
  if (top) {
    top.appendChild(controls);
  }
  else {controls.classList.add('xd-controls-floating');document.body.appendChild(controls);}
  const drag=document.createElement('div');drag.className='xd-drag-strip';drag.setAttribute('aria-hidden','true');document.body.appendChild(drag);
  if (login) return;

  const shell = document.querySelector('.xm-shell');
  const sidebar = shell?.querySelector(':scope > .xm-sider');
  if (!sidebar) return;

  sidebar.classList.add('xd-sidebar');

  function brandSidebar() {
    const link = sidebar.querySelector('.xm-brand .xm-logo');
    const mark = link?.querySelector('img');
    if (!mark || link.querySelector('.xd-brand-name')) return;

    mark.src = logo;
    mark.alt = '';
    mark.classList.add('xd-company-logo');
    const label = document.createElement('span');
    label.className = 'xd-brand-name';
    label.textContent = '甄选未来';
    link.appendChild(label);
  }

  let openSubmenu;
  let closeSubmenuTimer;

  function dismissSubmenu(restoreFocus = false) {
    clearTimeout(closeSubmenuTimer);
    if (!openSubmenu) return;
    const { trigger, panel } = openSubmenu;
    openSubmenu = null;
    if (panel.isConnected) panel.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    sidebar.classList.remove('xd-submenu-open');
    if (restoreFocus && trigger.isConnected) trigger.focus();
  }

  function positionSubmenu() {
    if (!openSubmenu) return;
    const { trigger, panel } = openSubmenu;
    const anchor = trigger.getBoundingClientRect();
    const scrollArea = trigger.closest('.xm-menu')?.getBoundingClientRect();
    if (!anchor.width || (scrollArea && (anchor.bottom <= scrollArea.top || anchor.top >= scrollArea.bottom))) {
      dismissSubmenu();
      return;
    }
    const left = sidebar.getBoundingClientRect().right - 1;
    const top = Math.max(8, Math.min(anchor.top, innerHeight - panel.offsetHeight - 8));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }

  function showSubmenu(trigger, moveFocus = false) {
    const panel = trigger.nextElementSibling;
    const firstLink = panel?.querySelector('a[href]:not([hidden])');
    if (!panel?.matches('.xm-submenu[popover]') || !firstLink) return;
    clearTimeout(closeSubmenuTimer);
    if (openSubmenu?.trigger !== trigger) {
      dismissSubmenu();
      openSubmenu = { trigger, panel };
      sidebar.classList.add('xd-submenu-open');
      panel.showPopover();
      trigger.setAttribute('aria-expanded', 'true');
      positionSubmenu();
    }
    if (moveFocus) firstLink.focus();
  }

  function isInOpenSubmenu(target) {
    return openSubmenu && target instanceof Node &&
      (openSubmenu.trigger.contains(target) || openSubmenu.panel.contains(target));
  }

  function syncSidebar() {
    brandSidebar();
    if (openSubmenu && !openSubmenu.panel.isConnected) dismissSubmenu();
    for (const trigger of sidebar.querySelectorAll('.xm-menu-parent')) {
      const panel = trigger.nextElementSibling;
      if (!panel?.matches('.xm-submenu')) continue;
      if (!panel.hasAttribute('popover')) {
        const group = trigger.closest('[data-xm-group]');
        panel.id ||= 'xd-submenu-' + encodeURIComponent(group.dataset.xmGroup);
        panel.setAttribute('popover', 'manual');
        trigger.setAttribute('aria-controls', panel.id);
      }
      const expanded = String(panel === openSubmenu?.panel);
      if (trigger.getAttribute('aria-expanded') !== expanded) trigger.setAttribute('aria-expanded', expanded);
    }
  }

  syncSidebar();
  new MutationObserver(syncSidebar).observe(sidebar, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'],
  });
  new ResizeObserver(positionSubmenu).observe(sidebar);
  sidebar.addEventListener('scroll', positionSubmenu, { capture: true, passive: true });

  sidebar.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const trigger = event.target.closest('.xm-menu-parent');
    if (trigger) showSubmenu(trigger);
    else if (isInOpenSubmenu(event.target)) clearTimeout(closeSubmenuTimer);
  });

  sidebar.addEventListener('pointerout', event => {
    if (!isInOpenSubmenu(event.target) || isInOpenSubmenu(event.relatedTarget)) return;
    clearTimeout(closeSubmenuTimer);
    closeSubmenuTimer = setTimeout(() => {
      if (!openSubmenu?.panel.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) {
        dismissSubmenu();
      }
    }, 160);
  });

  sidebar.addEventListener('click', event => {
    const trigger = event.target.closest('.xm-menu-parent');
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    showSubmenu(trigger, event.detail === 0);
  }, true);

  sidebar.addEventListener('click', event => {
    if (event.target.closest('.xm-submenu a[href]')) {
      dismissSubmenu(event.detail === 0);
    }
  });

  sidebar.addEventListener('focusout', event => {
    if (isInOpenSubmenu(event.target) && !isInOpenSubmenu(event.relatedTarget) &&
        !openSubmenu.trigger.matches(':hover') && !openSubmenu.panel.matches(':hover')) {
      dismissSubmenu();
    }
  });

  document.addEventListener('pointerdown', event => {
    if (!isInOpenSubmenu(event.target)) dismissSubmenu();
  }, true);

  document.addEventListener('keydown', event => {
    if ((event.key === 'Escape' && openSubmenu) ||
        (event.key === 'ArrowLeft' && openSubmenu?.panel.contains(event.target))) {
      event.preventDefault();
      dismissSubmenu(isInOpenSubmenu(document.activeElement));
    } else if (event.key === 'ArrowRight' && sidebar.contains(event.target) &&
        event.target.matches('.xm-menu-parent')) {
      event.preventDefault();
      showSubmenu(event.target, true);
    }
  });
  window.addEventListener('blur', () => dismissSubmenu());
})();
