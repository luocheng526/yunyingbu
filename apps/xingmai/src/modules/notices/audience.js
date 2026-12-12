import { boardOf, listPeople, orgRoleOf } from "../people/store.js";

const ownerAccounts = new Set(["罗成", "luocheng", "管理员"]);

export function publicationScope(username, person) {
  if (ownerAccounts.has(username)) return "company";
  if (!person || person.status === "离职" || person.accountPending) return null;
  if (["hr", "tech"].includes(boardOf(person))) return "company";
  return orgRoleOf(person) === "经理" ? "team" : null;
}

export function noticeAccess(username) {
  const people = listPeople();
  const accounts = people.filter(row => row.username === username);
  const person = accounts.length === 1 ? accounts[0] : null;
  const scope = publicationScope(username, person);
  const managers = people.filter(row => orgRoleOf(row) === "经理");
  const byManagerName = new Map();
  for (const row of managers) {
    // Ambiguous reporting lines cannot safely identify a team.
    byManagerName.set(row.name, byManagerName.has(row.name) ? null : String(row.id));
  }
  const id = person && String(person.id);
  const lineId = person && person.status !== "离职" && byManagerName.get(person.lineManager);

  function managerId(item) {
    if (item.audience === "company") return "";
    if (item.audience === "team") return String(item.managerId || "unknown");
    // Older notices stored only the author's display name.
    const legacy = managers.find(row => row.name === item.author || row.username === item.author);
    if (!legacy || publicationScope(legacy.username, legacy) === "company") return "";
    return byManagerName.get(legacy.name) || "unknown";
  }
  function visible(item) {
    const team = managerId(item);
    return !team || team === id || team === lineId;
  }
  return {
    scope,
    author: ownerAccounts.has(username) ? "罗成" : person?.name || username,
    audience: { audience: scope, managerId: scope === "team" ? id : "" },
    visible,
    canEdit: item => Boolean(scope && visible(item) && (scope === "company" || managerId(item) === id)),
    canDelete: item => Boolean(scope && visible(item))
  };
}
