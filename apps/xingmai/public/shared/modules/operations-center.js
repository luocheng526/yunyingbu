(function () {
  const modules = window.XmModules || (window.XmModules = {});
  const pages = {
    "new-products": "新品管理",
    "new-stores": "新店管理",
    "top100-products": "TOP150商品"
  };
  const centers = { shen: "沈子晗运营中心", han: "韩梦凯运营中心" };


  for (const [center, name] of Object.entries(centers)) {
    for (const [slug, title] of Object.entries(pages)) {
      modules["/" + center + "/" + slug] = {
        mount(root) {
          const page = document.createElement("section");
          page.className = "xm-page page";
          const parent = document.createElement("p");
          parent.className = "kicker";
          parent.textContent = name;
          const heading = document.createElement("h1");
          let stopped = false, cleanup;
          heading.textContent = title;
          page.append(parent, heading);
          if (slug === "new-products") {
            import("/shared/product-table.mjs").then(({ productTable }) => {
              if (root.contains(page)) page.append(productTable(center, name));
            }).catch(() => page.append("新品管理加载失败，请刷新重试"));
          }
          root.replaceChildren(page);
          if (slug === "top100-products") {
            import("/shared/top-goods.mjs").then(({ mountTopGoods }) => {
              if (!stopped && root.contains(page)) cleanup = mountTopGoods(page, center);
            }).catch(() => page.append("TOP150商品加载失败，请刷新重试"));
            return () => { stopped = true; cleanup?.(); };
          }
        }
      };
    }
  }
})();
