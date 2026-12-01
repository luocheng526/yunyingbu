import { spawn } from "node:child_process";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { stat } from "node:fs/promises";
import { isAbsolute } from "node:path";

export const LOGIN_DEVICE_COOKIE = "mk_login_device";
export const TRUSTED_DEVICE_MS = 90 * 24 * 60 * 60 * 1000;
const CODE_MS = 5 * 60_000;
const RESEND_MS = 60_000;
const MAIL_WINDOW_MS = 15 * 60_000;
const MAIL_WINDOW_LIMIT = 10;
const MAX_ATTEMPTS = 5;
const PROTECTED_ROLES = new Set(["主管", "主管/储备", "副主管", "经理", "副经理", "总监", "运营总监", "副总监", "总经理"]);
const MANAGER_ROLES = new Set(["经理", "副经理", "总经理"]);

export class LoginVerificationError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

function mailbox(value) {
  const text = String(value || "").trim();
  return /^[a-z0-9][a-z0-9.!_%+'-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(text) && text.length <= 254 ? text : "";
}

export function loginDeviceVerificationEnabled(env = process.env) {
  return env.LOGIN_DEVICE_VERIFICATION_ENABLED === "1" || Boolean(env.LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE?.trim());
}

export function deviceVerificationTarget({ owner, person, roleOf }, env = process.env) {
  if (!loginDeviceVerificationEnabled(env)) return null;
  const role = person ? roleOf(person) : "";
  if (!owner && !role) return null;
  const managerName = owner ? "" : String(person.lineManager || (MANAGER_ROLES.has(role) ? person.name : "")).trim();
  const teamScope = env.LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE?.trim();
  if (teamScope && (owner || !managerName || !teamScope.split(",").some((name) => name.trim() === managerName))) {
    return null;
  }
  return { role, managerName, required: owner || PROTECTED_ROLES.has(role) };
}

export function deviceVerificationPolicy(input, env = process.env) {
  const { username, owner, person, people = [], roleOf, additionalRule } = input;
  const target = deviceVerificationTarget(input, env);
  if (!target || (!target.required && !additionalRule)) return null;
  const { managerName } = target;

  let recipients;
  try {
    recipients = JSON.parse(env.LOGIN_DEVICE_VERIFICATION_RECIPIENTS || "{}");
  } catch {
    recipients = null;
  }
  let recipientKey = "罗成";
  if (!owner) {
    const matches = people.filter((row) => row.name === managerName);
    if (matches.length !== 1 || matches[0].status !== "在职" || !MANAGER_ROLES.has(roleOf(matches[0]))) {
      throw new LoginVerificationError(503, "该账号的经理验证邮箱尚未配置，请联系管理员");
    }
    recipientKey = matches[0].username;
  }
  const recipient = recipients && Object.hasOwn(recipients, recipientKey) ? mailbox(recipients[recipientKey]) : "";
  const from = mailbox(env.LOGIN_DEVICE_VERIFICATION_FROM);
  if (!recipient || !from) {
    throw new LoginVerificationError(503, "该账号的登录验证邮箱尚未配置，请联系管理员");
  }
  return {
    from, recipient,
    recipientType: owner || recipientKey === username ? "self" : "manager",
    key: digest(JSON.stringify([username, owner ? "owner" : person.id, recipientKey, recipient.toLowerCase()]))
  };
}

export function loginDeviceToken(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : "";
}

export function makeLoginDeviceToken() {
  return randomBytes(32).toString("hex");
}

export function loginSmtpEndpoint(value = process.env.LOGIN_DEVICE_VERIFICATION_SMTP_URL) {
  const endpoint = new URL(String(value || "").trim() || "smtps://smtp.qq.com:465");
  const protocol = endpoint.protocol.slice(0, -1);
  if (!["smtp", "smtps"].includes(protocol) || !endpoint.hostname || endpoint.username || endpoint.password ||
      (endpoint.pathname && endpoint.pathname !== "/") || endpoint.search || endpoint.hash) {
    throw new Error("Invalid login verification SMTP endpoint");
  }
  return { protocol, url: endpoint.protocol + "//" + endpoint.host };
}

export function createLoginDeviceVerifier({ findTrusted, saveTrusted, sendCode = sendLoginCode, now = Date.now }) {
  const challenges = new Map();
  const lastSent = new Map();
  const recipientSends = new Map();
  const secret = randomBytes(32);
  const codeDigest = (id, code) => createHmac("sha256", secret).update(id + ":" + code).digest();

  function forget(id, challenge) {
    if (challenges.get(id) === challenge) challenges.delete(id);
  }

  return {
    async isTrusted(policy, token) {
      return Boolean(token && await findTrusted(policy.key, digest(token), now()));
    },
    async begin(policy, token, username) {
      const current = now();
      const deviceHash = digest(token);
      for (const [id, challenge] of challenges) {
        if (challenge.expiresAt <= current) forget(id, challenge);
      }
      for (const [key, expiry] of lastSent) {
        if (expiry <= current) lastSent.delete(key);
      }
      for (const [key, window] of recipientSends) {
        if (window.expiresAt <= current) recipientSends.delete(key);
      }
      const recipient = policy.recipient.toLowerCase();
      const window = recipientSends.get(recipient) || { count: 0, expiresAt: current + MAIL_WINDOW_MS };
      const retryAt = Math.max(lastSent.get(username) || 0, window.count >= MAIL_WINDOW_LIMIT ? window.expiresAt : 0);
      if (retryAt > current) {
        const retryAfter = Math.ceil((retryAt - current) / 1000);
        throw new LoginVerificationError(429, "验证码发送过于频繁，请稍后重试", { retryAfter });
      }
      lastSent.set(username, current + RESEND_MS);
      window.count += 1;
      recipientSends.set(recipient, window);

      const id = randomBytes(24).toString("hex");
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      for (const [priorId, challenge] of challenges) {
        if (challenge.username === username && challenge.deviceHash === deviceHash) forget(priorId, challenge);
      }
      try {
        await sendCode({ from: policy.from, recipient: policy.recipient, username, code });
      } catch {
        throw new LoginVerificationError(503, "验证码暂时无法发送，请稍后重试或联系管理员");
      }
      challenges.set(id, {
        key: policy.key, username, deviceHash, hash: codeDigest(id, code), attempts: 0, expiresAt: now() + CODE_MS
      });
      return { verificationRequired: true, challengeId: id, recipientType: policy.recipientType, expiresIn: CODE_MS / 1000 };
    },
    async verify(policy, token, id, code) {
      const challenge = challenges.get(id);
      const deviceHash = token ? digest(token) : "";
      if (!challenge || challenge.key !== policy.key || challenge.deviceHash !== deviceHash || challenge.expiresAt <= now()) {
        throw new LoginVerificationError(400, "验证已失效，请重新获取验证码", { restartVerification: true });
      }
      const correct = typeof code === "string" && /^[0-9]{6}$/.test(code) && timingSafeEqual(challenge.hash, codeDigest(id, code));
      if (!correct) {
        challenge.attempts += 1;
        if (challenge.attempts < MAX_ATTEMPTS) {
          throw new LoginVerificationError(400, "验证码有误，请核对后重试");
        }
        forget(id, challenge);
        throw new LoginVerificationError(429, "验证码尝试次数已用完，请重新获取", { restartVerification: true });
      }
      forget(id, challenge);
      await saveTrusted(policy.key, deviceHash, now() + TRUSTED_DEVICE_MS);
    }
  };
}

async function sendLoginCode({ from, recipient, username, code }) {
  const endpoint = loginSmtpEndpoint();
  const credentialsFile = process.env.LOGIN_DEVICE_VERIFICATION_SMTP_NETRC || "";
  if (!isAbsolute(credentialsFile)) throw new Error("Missing login verification SMTP credential file");
  const credentials = await stat(credentialsFile);
  if (!credentials.isFile() || (credentials.mode & 0o077) !== 0) {
    throw new Error("Login verification SMTP credential file must be private");
  }

  const subject = Buffer.from("星脉甄选登录验证码").toString("base64");
  const body = Buffer.from(
    "账号 " + username + " 正在登录星脉甄选。\n" +
    "验证码为 " + code + "，5 分钟内有效，仅可使用一次。\n" +
    "请核实登录人的身份后再提供验证码。"
  ).toString("base64").match(/.{1,76}/g).join("\r\n");
  const message = [
    "From: " + from, "To: " + recipient, "Subject: =?UTF-8?B?" + subject + "?=",
    "Date: " + new Date().toUTCString(), "Message-ID: <" + randomBytes(16).toString("hex") + "@" + from.split("@").at(-1) + ">",
    "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64", "", body, ""
  ].join("\r\n");
  return new Promise((resolve, reject) => {
    const child = spawn("/usr/bin/curl", [
      "--disable", "--silent", "--noproxy", "*", "--globoff", "--proto", "=" + endpoint.protocol,
      "--connect-timeout", "5", "--max-time", "12", "--ssl-reqd",
      "--url", endpoint.url, "--netrc-file", credentialsFile,
      "--mail-from", from, "--mail-rcpt", recipient, "--upload-file", "-"
    ], { stdio: ["pipe", "ignore", "ignore"], timeout: 13_000, killSignal: "SIGKILL" });
    child.once("error", reject);
    child.once("close", (status) => status === 0 ? resolve() : reject(new Error("Mail submission failed")));
    child.stdin.once("error", reject);
    child.stdin.end(message);
  });
}
