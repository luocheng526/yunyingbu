# 新设备登录邮箱验证

功能开关默认关闭。在现有登录页验证密码后，罗成和花名册中主管及以上账号的新浏览器需要输入 6 位邮件验证码。已登录的会话继续有效。验证码有效期 5 分钟，同一个验证码最多尝试 5 次。成功验证后，该浏览器对该账号的信任有效期为 90 天，清除站点 Cookie 后需要再次验证。

罗成使用单独配置的收件地址。其他受保护账号按组织中心花名册的「经理」归属，使用该经理登录账号对应的收件地址。经理本人归属自己时由本人收件。

## 上线配置

1. 为专用的 QQ 发件邮箱开启 IMAP/SMTP，并生成授权码。应用通过服务器的 `/usr/bin/curl` 与 `smtp.qq.com:465` 建立 TLS 连接后发送邮件。发件地址与 SMTP 登录账号使用同一个 QQ 邮箱。收件邮箱正常收信即可。
2. 确认经理归属和邮箱映射，按组织中心显示的登录账号填写经理键。罗成使用固定键 `罗成`。收件地址使用管理员维护的配置。
3. 在服务的私有环境文件中配置以下项目。示例地址仅供说明。

```dotenv
LOGIN_DEVICE_VERIFICATION_ENABLED=0
LOGIN_DEVICE_VERIFICATION_FROM=sender@qq.com
LOGIN_DEVICE_VERIFICATION_SMTP_NETRC=/etc/mengkai-qq-smtp.netrc
LOGIN_DEVICE_VERIFICATION_RECIPIENTS='{"罗成":"owner@example.com","manager-login":"manager@example.com"}'
```

SMTP 凭据文件应由服务账号 `mengkai` 读取，权限设为 `0600`。文件格式为 `machine smtp.qq.com login sender@qq.com password YOUR_SMTP_AUTHORIZATION_CODE`。授权码只填写在服务器私有配置里。

4. 确认生产应用使用 MySQL、站点通过 HTTPS 提供登录，并完成收信确认后，将开关设为 `1`，走版本发布中心的服务重启流程。用新浏览器分别验收罗成和一个主管账号，检查验证码收件人和登录成功后的再次登录。
5. 自动化登录客户端需要处理登录接口返回的 HTTP 202 验证步骤，或使用已通过验证的浏览器登录。验证码发送故障需要临时恢复原登录流程时，可把开关设为 `0` 后通过发布流程重启服务。

## 按团队启用

保留 `LOGIN_DEVICE_VERIFICATION_ENABLED=0`，把花名册中的经理姓名以英文逗号分隔填入 `LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE`。新版本只要求所列经理及归属他们的主管及以上人员验证，独立罗成账号可继续使用密码登录。收件人配置仍使用各经理的登录账号作为键。

```dotenv
LOGIN_DEVICE_VERIFICATION_ENABLED=0
LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE=沈子晗,韩梦凯
```

暂停按团队验证时，清空团队名单并保持总开关为 `0`，然后通过发布流程重新加载配置。团队名单非空时优先按团队判定。

## 发信服务器

默认使用 QQ 邮箱的 `smtps://smtp.qq.com:465`。在服务环境文件里设置 `LOGIN_DEVICE_VERIFICATION_SMTP_URL` 可切换发信端点。程序对两种方式都要求 TLS，并校验证书。

| 发信服务 | SMTP URL | 凭据文件里的 `machine` |
| --- | --- | --- |
| QQ 邮箱 SSL/TLS | `smtps://smtp.qq.com:465` | `smtp.qq.com` |
| QQ 邮箱 STARTTLS | `smtp://smtp.qq.com:587` | `smtp.qq.com` |
| 阿里云邮件推送（杭州） | `smtps://smtpdm.aliyun.com:465` | `smtpdm.aliyun.com` |

切换发信服务时，同步修改 `LOGIN_DEVICE_VERIFICATION_FROM` 和 `LOGIN_DEVICE_VERIFICATION_SMTP_NETRC`，使用新服务提供的发件地址和 SMTP 凭据。验证负责人的邮箱继续在 `LOGIN_DEVICE_VERIFICATION_RECIPIENTS` 配置。
