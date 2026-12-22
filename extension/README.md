# HerTech Apply 0.5.0

Optional desktop helper for Chrome or Edge. The helper works on supported application forms in your browser. It has no control over your desktop or other apps.

## Install

1. Download the HerTech Apply ZIP from hertech.uk and unzip it into a folder you can keep.
2. In Chrome open `chrome://extensions`. In Edge open `edge://extensions`.
3. Enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`.
4. Review the site access. Save any unsaved edits before refreshing HerTech. To uninstall, select **Remove** on the same extensions page.

**Upgrading from 0.3.0 or 0.4.0** — Replace the files in the existing unpacked folder with the contents of `hertech-apply-0.5.0.zip`. Reload the extension and review the new permission for `job-boards.eu.greenhouse.io`. Check that the version reads 0.5.0. Keep only one copy enabled, save any drafts, then refresh HerTech in the same browser profile.

## Apply

Review every destination, contact field and CV on https://hertech.uk. Each application you approve may be sent without further confirmation.

- **Apply individually** to choose one vacancy at a time.
- **Apply to all** to send a reviewed list of up to 10 distinct eligible vacancies. The assistant opens the application tabs in order, using the CV assigned to each role. A form needing your input stays open for you, and the assistant moves on to the next role.
- Keep the HerTech page open to check progress, see results or stop the queue. You can keep HerTech visible in a separate window while the helper works in the application tab. Leave the application tab active in its window for automatic submission. Stopping drops waiting jobs. Applications already sent cannot be recalled and their receipts may still arrive.

Supported employer pages use `boards.greenhouse.io`, `job-boards.greenhouse.io`, `job-boards.eu.greenhouse.io`, `jobs.lever.co` or `jobs.ashbyhq.com`. A Greenhouse application stays in the region of the original link. Custom forms, missing fields, pre-filled data, additional questions, consent, upload delays, logins and human challenges can prevent automatic submission.

- On a manual handoff, use **Continue in the open form** to return to the same tab. Complete the missing fields or verification and submit there yourself. Keep both tabs open. For up to five minutes the assistant checks that vacancy for a receipt. It will only update HerTech automatically on a recognised confirmation.
- When HerTech requests a short application response, check it and approve including it in the application PDF. This leaves the original CV unchanged. Unapproved responses are excluded and the role cannot be sent in a batch until its answer is approved.
- Only a recognised application confirmation counts as submitted. If submission is uncertain, check the employer's portal or confirmation email before doing anything else. The extension never retries a click automatically.
- The helper protects against repeating an automatic attempt on the same vacancy during this browser session. A browser restart, extension reload or a different browser can reset this protection.

## Privacy

The helper uses top-level tabs to send the selected contact information and CV only to the chosen application page. Recruitment sites may save data before final submission. Only empty name, email, phone, dialling code, LinkedIn, website and CV controls are targeted. Check all suggested values on HerTech and remove any optional details you do not want shared. The helper does not select consent or answer screening, identity or eligibility questions.

The queue is held in memory on the HerTech tab. Closing or reloading the tab clears waiting jobs. No CV, contact or answer history is saved by this extension. The storage permission is used for an in-memory browser-session marker for an attempted vacancy. The marker contains only the recruitment platform, employer slug and vacancy ID. There are no analytics.

## 快速安装与使用

1. 从 hertech.uk 下载并解压压缩包，保留解压后的目录。
2. 桌面 Chrome 打开 `chrome://extensions`，Edge 打开 `edge://extensions`。开启「开发者模式」，选择「加载已解压的扩展程序」，选中含 `manifest.json` 的目录。
3. 核对权限。先保存尚未保存的简历，再刷新 HerTech 页面。卸载时回到扩展程序页选择「移除」。
4. 升级 0.3.0 或 0.4.0 时，解压 `hertech-apply-0.5.0.zip` 并替换原目录文件。在扩展管理页重新加载，核对新增的 `job-boards.eu.greenhouse.io` 访问权限和版本号 0.5.0。只保留一份启用的助手，保存草稿后，在同一浏览器用户下刷新 HerTech。
5. 核对岗位链接、联系方式和对应简历。选择「逐个投递」可单独申请一个岗位。选择「一键投递全部」可依次申请已核对且符合条件的岗位，每批最多 10 个。符合条件的表单会直接提交，无需再次确认。
6. 保留 HerTech 页面以查看进度、结果或停止投递。你可以用单独的窗口显示 HerTech。自动提交期间，请让申请页保持在它所在窗口的当前标签。需要补充信息的页面会保留，助手继续下一个岗位。停止后将清空等待中的岗位，已发出的申请无法撤回，仍可能收到回执。

助手只操作浏览器中上述五个域名的标准申请表，无法控制电脑桌面或其他应用。Greenhouse 欧洲站和美国站分别核对，不能跨区提交。遇到登录、验证码、个人问题、条款确认、已有填写内容或附件状态不明确时，请到雇主页核实。助手不会回答签证或多元化问题，也不会勾选同意条款。

投递前请核对联系方式，可删除不想分享的 LinkedIn 或个人网站链接。需要附加回答时，确认后回答会附在本次 PDF 末尾，简历原文不变。未确认回答的岗位不会加入批量投递。遇到验证或必填项，请点「回到已打开的申请表」，核对并完成提交。保持两个标签页打开，助手会继续检查该岗位的回执，最长 5 分钟。识别到成功回执后才自动更新记录。

若提交状态不明确，请先查看雇主网站或确认邮件，避免重复投递。等待中的队列仅保存在 HerTech 标签页内存中，关闭或刷新该页将清空队列。扩展仅在当前浏览器会话内使用内存记录曾尝试提交的岗位标识，不保存简历与联系方式。重启浏览器或重新加载扩展会重置防重保护。填写表格或附上 PDF 后，招聘网站可能在最终提交前就保存资料。
