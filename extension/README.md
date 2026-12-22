# HerTech Apply 0.4.0

Optional desktop helper for Chrome or Edge. This unpacked build is for manual installation.

## Install

1. Download the HerTech Apply ZIP from hertech.uk and unzip it into a folder you can keep.
2. In Chrome open `chrome://extensions`. In Edge open `edge://extensions`.
3. Enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`.
4. Review the site access. Save any unsaved edits before refreshing HerTech. To uninstall, select **Remove** on the same extensions page.

If you already use 0.3.0, update the unpacked files in their existing folder and reload that extension. Keep only one copy enabled and refresh HerTech.

## Apply

Review every destination, contact field and CV on https://hertech.uk. Each application you approve may be sent without further confirmation.

- **Apply individually** to choose one vacancy at a time.
- **Apply to all** to send a reviewed list of up to 10 distinct eligible vacancies. The assistant opens the application tabs in order, using the CV assigned to each role. A form needing your input stays open for you, and the assistant moves on to the next role.
- Keep the HerTech page open while the assistant works. Return there to check results or stop the queue. Stopping drops waiting jobs. An application that has already been sent cannot be recalled. You may still see a receipt arrive.

The helper supports hosted vacancies on boards.greenhouse.io, job-boards.greenhouse.io, jobs.lever.co and jobs.ashbyhq.com. Custom forms, missing fields, pre-filled data, additional questions, consent, upload delays, logins and human challenges can prevent automatic submission.

- On a manual handoff, check the new tab, complete the fields and submit the form there yourself.
- Only a recognised application confirmation counts as submitted. If submission is uncertain, check the employer's portal or confirmation email before doing anything else. The extension never retries a click automatically.
- The helper protects against repeating an automatic attempt on the same vacancy during this browser session. A browser restart, extension reload or a different browser can reset this protection.

## Privacy

The helper uses top-level tabs to send the selected contact information and CV only to the chosen application page. Recruitment sites may save data before final submission. Only empty name, email, phone and CV controls are targeted. The helper does not select consent or answer screening, identity or eligibility questions.

The queue is held in memory on the HerTech tab. Closing or reloading the tab clears waiting jobs. No CV, contact or answer history is saved by this extension. The storage permission is used for an in-memory browser-session marker for an attempted vacancy. The marker contains only the recruitment platform, employer slug and vacancy ID. There are no analytics.

## 快速安装与使用

1. 从 hertech.uk 下载并解压压缩包，保留解压后的目录。
2. 桌面 Chrome 打开 `chrome://extensions`，Edge 打开 `edge://extensions`。开启「开发者模式」，选择「加载已解压的扩展程序」，选中含 `manifest.json` 的目录。
3. 核对权限。先保存尚未保存的简历，再刷新 HerTech 页面。卸载时回到扩展程序页选择「移除」。
4. 已安装 0.3.0 的用户可用新版文件替换原目录内容，在扩展管理页重新加载该扩展。只保留一份启用的助手，然后刷新 HerTech。
5. 核对岗位链接、联系方式和对应简历。选择「逐个投递」可单独申请一个岗位。选择「一键投递全部」可依次申请已核对且符合条件的岗位，每批最多 10 个。符合条件的表单会直接提交，无需再次确认。
6. 运行期间请保留 HerTech 页面，助手会依次打开申请页。需要补充信息的页面会保留，助手继续下一个岗位。返回 HerTech 可以查看进度或停止投递。停止后将清空等待中的岗位，已发出的申请无法撤回，仍可能收到回执。

仅支持上述四个域名的标准岗位页。遇到登录、验证码、个人问题、条款确认、已有填写内容或附件状态不明确时，请到雇主页核实。助手不会回答签证或多元化问题，也不会勾选同意条款。

若提交状态不明确，请先查看雇主网站或确认邮件，避免重复投递。等待中的队列仅保存在 HerTech 标签页内存中，关闭或刷新该页将清空队列。扩展仅在当前浏览器会话内使用内存记录曾尝试提交的岗位标识，不保存简历与联系方式。重启浏览器或重新加载扩展会重置防重保护。填写表格或附上 PDF 后，招聘网站可能在最终提交前就保存资料。
