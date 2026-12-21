# HerTech Pro 自助付款

[打开会员页](https://hertech.uk/#membership) · [打开 Stripe 后台](https://dashboard.stripe.com/) · [打开 HerTech 云函数密钥设置](https://supabase.com/dashboard/project/lpnfipdrxmdolqlsvkos/functions/secrets)

普通会员默认单次购买 **£19.99 / 30 天**，到期停止。主动切换到 **自动续费** 并在收银台确认 **£19.99 / 月** 后才会订阅。付款由 Stripe 确认。管理员无需逐单开单、收截图或点同意。

## 商户负责人首次启用

1. 登录 [Stripe](https://dashboard.stripe.com/)，核对 HerTech 商户和正式模式。先完成 [账户激活](https://docs.stripe.com/get-started/account/activate) 及待办验证。确认有经营和收款资格，商户位于英国，可以收卡款、接收结算，并核对 Stripe 中的结算银行账户。HerTech 原有手工转账的账户不会自动成为 Stripe 的结算账户。
2. 在 [Stripe API keys](https://dashboard.stripe.com/apikeys) 选正式环境，创建专用的受限服务端密钥。下表给出所需权限。不要把密钥发给其他人、粘贴到聊天框、网站代码、仓库或工单里。
3. 由拥有项目管理权限的负责人在 [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/lpnfipdrxmdolqlsvkos/functions/secrets) 新建下表中的配置。建议一次保存。保留旧版测试变量，避免影响已有通道。
4. 用 HerTech 管理员账号登录 [会员与用量](https://hertech.uk/#membership)，刷新后点 **连接 Stripe 并启用自助结账**。再次确认商户和结算信息后启用。系统检查收款能力，建立两档价格、账单管理和回调。启用本身不会扣款。成功后才向会员提供结账。
5. 用普通账号查看会员页。默认应为单次购买，选择按月后应明确显示自动续费和取消说明。如果结账显示测试横幅，请停止并核对环境。确认 Stripe 中的回调投递正常，第一笔真实订单按实际服务需要由会员本人发起。

| Supabase 名称 | 填写内容 |
|---|---|
| `HT_STRIPE_KEY` | Stripe 正式服务端受限密钥，前缀 `rk_live_` |
| `HT_STRIPE_PUBLISHABLE_KEY` | 同一商户的正式公钥，前缀 `pk_live_`。首次配置时填入可使用站内 Stripe 表单。留空时跳转 Stripe 官方收银台 |
| `HT_STRIPE_MODE` | 正式上线使用 `live`。未配置时默认测试 |

| 用途 | Stripe 资源 |
|---|---|
| 读取 | 当前商户、支付方式配置、订阅、发票及其付款、PaymentIntents、Charges、Disputes |
| 读写 | Customers、Checkout Sessions、Products、Prices、Customer Portal 配置和会话、Webhook Endpoints |
| 站内表单额外读写 | Payment Method Domains，注册 hertech.uk |
| 无需 | 转出余额、发起结算、代客户退款、连接其他商户 |

具体选项以 Stripe 的 [密钥权限](https://docs.stripe.com/keys) 为准。请勿将管理员身份、卡号、银行登录信息交给第三方。Apple Pay、Google Pay 和单次购买的 [Pay by Bank](https://docs.stripe.com/payments/pay-by-bank) 是否展示，取决于账户、付款方式设置、设备和订单资格。请在 Stripe 后台查看可用方式。

## 付款后的处理

- 付款成功后自动核验会员、环境、商品、金额、付款凭据及到账状态，按付款周期开通。单次购买按 30 × 24 小时计算，现有会员系统按 UTC 日期授权，覆盖最后一秒所在日。月订阅以 Stripe 的计费周期为准。
- Pro 享有滚动 24 小时内最多 50 次快速定制和滚动 30 天内最多 40 次深度精修。面试和申请写作沿用原额度。
- 会员可从 **管理账单** 更换付款方式或取消续费，取消后保留本期已付款权益。全额退款会撤销对应权益，退款与取消续费是两个操作。发生争议会停用对应权益，胜诉后由团队核对 Stripe 记录再处理。
- 页面关闭或银行验证中断后，回到会员页继续付款或刷新状态。等待清算时不要重复付款。未结清订单与尚未结束的订阅需先处理完再删除账户。无法登录时由团队核对身份后在 Stripe 处理取消。
- 已有的银行转账付款单继续按原流程处理。出现冲突时先核实原付款单，避免重复收款。

## 技术核验

测试环境只向已验证的管理员开放。使用 [Stripe 测试资料](https://docs.stripe.com/testing) 检查付款。测试不会新增正式会员、扣真钱或产生结算。未部署新服务的项目需要依序执行 014、015、016 数据库迁移，并部署 `self-checkout` 和 `checkout-events`。前者验证已登录用户，后者只接受 [Stripe 签名](https://docs.stripe.com/webhooks/signature)。回调签名密钥存放在 Supabase Vault。

如启用失败，检查商户待办项、密钥环境、权限、域名和回调状态。不要重复建立同名商品或回调。若回调已创建但密钥保存失败，请尽快在同一商户重试。超过 23 小时需维护人员核对回调与 Vault 配置。已有正式订阅时不要靠关闭服务或替换为测试密钥来取消订阅，Stripe 的后续扣款与 HerTech 页面开关相互独立。
