/** Data-center submenu. Homepage owns the left rail; this list is for /api/data/nav and in-page links. */

export const DATA_NAV = {
  parent: { href: "/data", label: "数据中心" },
  children: [
    { href: "/data/overview", label: "渠道总览" },
    { href: "/data/shops", label: "渠道详情" },
    { href: "/data/goods", label: "商品总览" },
    { href: "/data/paid", label: "实时看板" }
  ]
};

export function getNav() {
  return { ok: true, module: "data", ...DATA_NAV };
}
