# AI 求职投递（#jobs）上线步骤

网页代码已经在 `index.html` 里了。还要在 Supabase 做下面两步，功能才能完整用起来。大约需要 10 分钟。

## 1. 建数据表（必须做）

1. 打开 Supabase 项目，进入 **SQL Editor → New query**。
2. 把 `supabase-migration-003-applications.sql` 的全部内容粘贴进去，点 **Run**。
3. 看到 `Success` 就完成了。这个脚本可以重复运行。

完成后「我的投递」列表就能用了。用户可以：
- 定制简历后一键投递，自动记录；
- 手动添加投递；
- 修改状态、备注，或者删除记录。

「定制简历」用的是现有的 `cv-review` 函数，不需要另外部署。它和「AI CV check」共用次数：第一次免费，之后需要会员。

## 2. 部署「读取确认邮件」函数（可选，晚点做也行）

不部署的话，点「用 AI 读取」会提示「读取邮件功能还没开通」，其他功能都不受影响。

方法 A：在 Supabase 网页上部署
1. 进入 **Edge Functions → Deploy a new function → Via Editor**。
2. 函数名填 `application-from-email`，名字必须完全一样。
3. 把 `supabase/functions/application-from-email/index.ts` 的内容粘贴进去，点 **Deploy**。

方法 B：用命令行部署
```bash
supabase functions deploy application-from-email --project-ref <你的项目 ref>
```

然后检查 **Edge Functions → Secrets** 里有没有 `ANTHROPIC_API_KEY`。如果 `cv-review` 已经在用这个 key，通常就已经有了，不用再加。

如果想换模型，可以另外加一个 `ANTHROPIC_MODEL`，不加就默认用 `claude-haiku-5-5`。

每个用户每 24 小时最多读取 20 封邮件，用来控制成本。要改的话，修改函数里的 `DAILY_LIMIT`。

## 隐私说明
- 每个用户的投递记录只有她自己能看到和修改，这一点由 RLS 规则保证。
- 粘贴进来的邮件只发给 Anthropic 做识别，不会保存。保存下来的只有识别出的公司、岗位、日期、状态和链接。
