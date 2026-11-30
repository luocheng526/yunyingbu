// Also evaluated in the browser immediately before the login click.
export function passwordPageIssue(doc) {
  const text = String(doc.body?.innerText || "");
  if (/操作频繁|请求拦截|访问频繁|请求过于频繁/.test(text)) return "limited";
  const fields = doc.querySelectorAll?.("input") || [];
  const hasCodeField = Array.from(fields).some(node => {
    if (!/验证码|短信码|校验码/.test(node.placeholder || "") && node.autocomplete !== "one-time-code") return false;
    if (node.closest?.('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (node.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 2 && rect.height > 2;
  });
  const verificationPrompt = /请(?:先)?(?:完成|进行)(?:安全|身份|短信|手机|滑块)?验证|(?:需要|必须)(?:先)?(?:完成|进行)(?:安全|身份|短信|手机|滑块)?验证|请(?:输入|填写)(?:短信|手机|图形)?验证码|请(?:按住|拖动|滑动)(?:下方|图中|下面的)?滑块|拖动滑块完成验证/;
  if (hasCodeField || verificationPrompt.test(text)) return "verification";
  if (/请联系客服解除|账号(?:已|被)?(?:冻结|锁定)/.test(text)) return "account";
  if (/(?:账号或密码(?:不正确|错误|不匹配)|密码(?:不正确|错误))(?=$|[，。！？；,!.;\r\n])/.test(text)) return "credentials";
  return "";
}

const passwordPageFailures = {
  limited: ["京东限制当前登录请求，请稍后重试", "platform_limited"],
  verification: ["京东要求完成登录验证，请在服务器登录窗口处理", "login", true],
  account: ["京东限制当前账号登录，冷却后自动重试"],
  credentials: ["京东提示账号或密码不正确，请核对组织中心配置，冷却后自动重试"]
};

/** One normal password submission; platform verification always belongs to the user. */
export async function recoverPasswordSession(deps, credentials, signal) {
  const fail = (message, code = "login", needsHuman = false) => {
    throw Object.assign(new Error(message), { code, needsHuman });
  };
  const checkIssue = issue => {
    if (Object.hasOwn(passwordPageFailures, issue)) fail(...passwordPageFailures[issue]);
  };
  let submitted = false;
  for (let attempt = 0; attempt < 64; attempt++) {
    const page = await deps.page();
    if (signal?.aborted || (deps.allowed && !deps.allowed())) fail("采集已取消", "timeout");
    const limited = deps.limit();
    if (limited) fail(limited, "platform_limited");
    const url = URL.canParse(page?.href) ? new URL(page.href) : null;
    const isHttps = url?.protocol === "https:";
    const isLogin = isHttps && ["passport.jd.com", "passport.shop.jd.com"].includes(url.hostname);
    const isMerchant = isHttps && url.hostname === "shop.jd.com";
    if (/^https?:$/.test(url?.protocol || "") && !isLogin && !isMerchant) {
      fail("登录页面地址异常，冷却后自动重试");
    }
    // This callback must verify the native shop identity before returning cookies.
    if (isMerchant) {
      const cookies = await deps.verifiedSession(page);
      if (cookies?.length) return cookies;
    }
    if (isLogin) checkIssue(page.passwordIssue);
    if (!submitted && isLogin && page.accountVisible && page.passwordVisible) {
      if (!credentials?.loginName || !credentials?.password) fail("组织中心缺少登录账号，请补全后重试");
      submitted = true;
      let result;
      try { result = await deps.submit(credentials.loginName, credentials.password); }
      catch { fail("自动登录表单暂时无法提交，冷却后自动重试"); }
      checkIssue(result?.issue);
      if (!result?.submitted) fail("京东登录表单暂未就绪，冷却后自动重试");
    }
    await deps.sleep(500, signal);
  }
  fail(submitted ? "自动登录暂未完成，冷却后自动重试" : "京东登录表单暂未就绪，冷却后自动重试");
}
