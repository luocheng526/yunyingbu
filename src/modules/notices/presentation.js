const formats = new Set(["standard", "action", "people", "image"]);
const groups = new Set(["promotion", "regular", "welcome"]);

function text(value, limit, label, required = false) {
  const result = String(value ?? "").trim();
  if (result.length > limit) throw Error(label + "最多 " + limit + " 个字");
  if (required && !result) throw Error("请填写" + label);
  return result;
}

function jpeg(value, max) {
  if (!value) return "";
  if (typeof value !== "string" || value.length > max || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw Error("图片无效或过大，请重新选择");
  }
  return value;
}

export function parsePresentation(data) {
  if (!data) return {type:"standard"};
  if (!formats.has(data.type)) throw Error("请选择公告模板");
  const layouts = data.type === "people" ? ["bulletin","classic","album","journey","spotlight"] : ["classic","memo","brief","letter"];
  if (data.layout && !layouts.includes(data.layout)) throw Error("请选择有效版式");
  const style = data.layout && data.layout !== "classic" ? {layout:data.layout} : {};
  if (data.type === "image") {
    const image = jpeg(data.image, 2700000);
    if (!image) throw Error("请选择海报图片");
    return {type:"image", image};
  }
  if (data.type === "people") {
    if (!Array.isArray(data.people) || !data.people.length || data.people.length > 24) throw Error("每张海报请添加 1 至 24 位成员");
    const people = data.people.map(person => {
      if (!groups.has(person?.kind)) throw Error("请选择人员动态类型");
      const position=text(person.position,40,"岗位名称");
      const matte=person.photo?jpeg(person.matte,30000):"";
      return {kind:person.kind, ...(position?{position}:{}), ...(matte?{matte}:{}), name:text(person.name,30,"成员姓名",true), department:text(person.department,60,"部门"),
        role:text(person.role,100,"岗位或介绍"), photo:jpeg(person.photo,640000)};
    });
    return {type:"people", ...style, people};
  }
  if (data.type === "action") return {type:"action", ...style, due:text(data.due,80,"办理时限",true)};
  return {type:"standard", ...style};
}
