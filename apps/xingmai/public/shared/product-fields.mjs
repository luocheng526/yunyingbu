// Stable keys keep saved records independent of the wording and order of the headers.
export const productGroups = [
  { title: "选品信息", fields: [
    ["cycle", "选品周期"], ["selector", "选品人"], ["name", "产品名称"],
    ["category2", "二级类目"], ["category3", "三级类目"],
    ["market", "市场体量\n（截图商智热门关键词红海词）", "photos"],
    ["evidence", "选择的产品数据", "photos"], ["productPhoto", "产品图或者竞对主图", "photos"],
    ["reason", "选品理由", "long"], ["qualified", "是否合格\n（不合格写理由）", "long"]
  ] },
  { title: "采买", note: "以快为主\n1.如果是通货  1688和自营都有 包装一样 那么以自营为主\n2.有一些1688找不到  采买自营或者天猫  看他的生产厂家", fields: [
    ["purchased", "采买时间", "date"], ["arrival", "预估到货时间", "date"], ["orderPhoto", "订单截图", "photos"],
    ["sample", "是否留样\n（经理填写）"], ["packagePhoto", "包装图", "photos"],
    ["listPhoto", "清单图", "photos"], ["samplePhoto", "产品实物图", "photos"]
  ] },
  { title: "分析产品", fields: [
    ["experience", "使用体验感\n需要改进的地方", "long"], ["material", "包装材质"], ["badReviews", "预估差评\n（原因）", "long"]
  ] },
  { title: "货源厂家", fields: [
    ["supplier", "店铺名\n（1688写公司）"], ["offline", "供应链是否有线下"], ["price", "1688采购价格"],
    ["sourceUrl", "货源链接"], ["contact", "是否已加\n货源联系方式"], ["stockList", "货盘表是否已要"]
  ] },
  { title: "店铺名+第一个SKU", fields: [
    ["shop1", "店铺1"], ["shop2", "店铺2"], ["shop3", "店铺3"], ["shop4", "店铺4"], ["shop5", "店铺5"], ["shop6", "店铺6"]
  ] }
];
export const fields = productGroups.flatMap(group => group.fields);
export const maxImageBytes = 10 * 1024 * 1024;
export const maxTotalImageBytes = 50 * 1024 * 1024;
