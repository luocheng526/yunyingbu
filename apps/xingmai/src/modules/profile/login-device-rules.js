import { deviceVerificationPolicy, deviceVerificationTarget, LoginVerificationError } from "./login-device-verification.js";

export const LOGIN_DEVICE_RULES_SCHEMA = `CREATE TABLE IF NOT EXISTS xm_login_device_rules (
  kind VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rule_key VARCHAR(191) COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (kind, rule_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const optionalRoles = ["储备", "运营", "助理"];
const roleKey = (team, role) => JSON.stringify([team, role]);

export function createLoginDeviceRulesStore(query) {
  return {
    async list() {
      const [rows] = await query("SELECT kind, rule_key FROM xm_login_device_rules");
      return rows;
    },
    async required(personId, team, role) {
      const [rows] = await query(
        "SELECT 1 FROM xm_login_device_rules WHERE (kind = 'person' AND rule_key = ?) OR (kind = 'role' AND rule_key = ?) LIMIT 1",
        [String(personId), roleKey(team, role)]
      );
      return rows.length > 0;
    },
    async set(kind, key, enabled) {
      if (enabled) {
        await query(
          "INSERT INTO xm_login_device_rules (kind, rule_key) VALUES (?, ?) ON DUPLICATE KEY UPDATE rule_key = VALUES(rule_key)",
          [kind, key]
        );
      } else {
        await query("DELETE FROM xm_login_device_rules WHERE kind = ? AND rule_key = ?", [kind, key]);
      }
    }
  };
}

export function editableLoginDeviceRules(people, roleOf, rows, env = process.env) {
  const rules = new Set(rows.map((row) => row.kind + ":" + row.rule_key));
  const teams = new Map();
  const members = [];
  for (const person of people) {
    if (person.demo || person.status !== "在职" || !person.username || person.id == null ||
        person.username === "罗成" || person.username.toLowerCase() === "luocheng") continue;
    const input = { username: person.username, owner: false, person, people, roleOf, additionalRule: true };
    const target = deviceVerificationTarget(input, env);
    if (!target?.managerName) continue;
    if (!teams.has(target.managerName)) {
      try {
        deviceVerificationPolicy(input, env);
        teams.set(target.managerName, new Set(optionalRoles));
      } catch (error) {
        if (!(error instanceof LoginVerificationError)) throw error;
        teams.set(target.managerName, null);
      }
    }
    const teamRoles = teams.get(target.managerName);
    if (!teamRoles) continue;
    if (!target.required) teamRoles.add(target.role);
    const id = String(person.id);
    members.push({
      id, name: person.name, username: person.username, team: target.managerName, role: target.role,
      defaultRequired: target.required, enabled: rules.has("person:" + id)
    });
  }
  return {
    teams: [...teams].filter(([, roles]) => roles).map(([name, roles]) => ({
      name,
      roles: [...roles].map((role) => ({ name: role, enabled: rules.has("role:" + roleKey(name, role)) }))
    })),
    people: members
  };
}

export function loginDeviceRuleUpdate(settings, input) {
  if (typeof input?.enabled !== "boolean") return null;
  if (input.kind === "person" && typeof input.id === "string" &&
      settings.people.some((person) => person.id === input.id)) {
    return { kind: "person", key: input.id, enabled: input.enabled };
  }
  if (input.kind === "role" && typeof input.team === "string" && typeof input.role === "string" &&
      settings.teams.some((team) => team.name === input.team && team.roles.some((role) => role.name === input.role))) {
    const key = roleKey(input.team, input.role);
    if (key.length <= 191) return { kind: "role", key, enabled: input.enabled };
  }
  return null;
}
