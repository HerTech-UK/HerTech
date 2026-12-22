// Original practice briefs. The linked providers host reference material, not these tasks.
// Durations estimate an exercise with the tools ready, not an entire course.
(function (root) {
  'use strict';
  const guides = new Map();
  const normalise = value => value.trim().toLowerCase();
  function guide(names, title, link, minutes, learn, project, check) {
    for (const name of names.split('|')) {
      const key = normalise(name);
      if (guides.has(key)) throw new Error('Duplicate study guide ' + name);
      guides.set(key, {title, url:'https://' + link, minutes, learn, project, check});
    }
  }
  // Tools with the same project brief still point to their own documentation.
  function source(skill, title, link) {
    const item = guides.get(normalise(skill));
    item.title = title;
    item.url = 'https://' + link;
  }
  const short = [15, 30, 15], standard = [20, 50, 20], build = [30, 90, 30];

  // Data, search and machine learning
  guide('Machine learning / Search', 'scikit-learn · NDCG', 'scikit-learn.org/stable/modules/generated/sklearn.metrics.ndcg_score.html', [30,120,60],
    ['Use a small set of query–document pairs to check how a ranking metric rewards relevant results near the top.', '给一组查询和候选文档标注相关性，观察排序指标如何奖励排在前面的相关结果。'],
    ['Use fictional adverts and label query relevance before testing. Compare a keyword baseline with a learned ranking model on held-out queries.', '用虚构职位做搜索原型，预先标注相关性。留出一组查询，对比关键词排序与机器学习排序。'],
    ['Keep the relevance labels and NDCG@5 for each query. Inspect one regression and write a decision note about quality, latency and rollback.', '保留标注与每个查询的 NDCG@5。找出一次退步，说明如何权衡质量与延迟，以及何时回退。']);
  guide('Python / Robotics', 'ROS 2 · Python tutorials', 'github.com/ros2/ros2_documentation/blob/jazzy/source/Tutorials/Beginner-Client-Libraries/Writing-A-Simple-Py-Publisher-And-Subscriber.rst', [30,90,30],
    ['Trace how a Python ROS 2 node publishes and receives a timestamped reading.', '梳理 Python 节点如何在 ROS 2 中发布和接收带时间戳的读数。'],
    ['Simulate a stream of distance readings in Python. Flag missing timestamps and measurements that arrive out of order.', '用 Python 模拟距离传感器数据流，标记缺失时间戳和乱序读数。'],
    ['Replay normal and faulty inputs. Keep the expected flags, the observed flags and one missed case to investigate.', '回放正常和异常输入，对照预期与实际标记，留下一个待排查的边界案例。']);
  guide('Python', 'The Python Tutorial', 'docs.python.org/3/tutorial/', standard,
    ['Practise reading a CSV, grouping rows in a dictionary and handling errors.', '练习读取 CSV，用字典分组，处理异常。'],
    ['Write a script that counts fictional job adverts by city and flags duplicate IDs.', '写脚本按城市统计虚构职位，标记重复的岗位编号。'],
    ['Test a missing city and a repeated ID. Save the input, output and tests.', '测试城市缺失和编号重复两种情况，保存输入、输出和测试。']);
  guide('SQL|PostgreSQL|MySQL', 'PostgreSQL tutorial', 'www.postgresql.org/docs/current/tutorial.html', standard,
    ['Try a left join and compare counting rows with counting distinct IDs.', '练习左连接，比较统计行数和统计不同编号的区别。'],
    ['Join mock event and booking tables. Calculate attendance by city, including empty events.', '连接模拟的活动表和报名表，按城市统计出席人数，保留零出席的活动。'],
    ['Check duplicate bookings and zero attendance by hand. Keep your query and expected totals.', '手算重复报名和零出席的结果，保存查询及预期总数。']);
  source('MySQL', 'MySQL tutorial', 'dev.mysql.com/doc/refman/8.4/en/tutorial.html');
  guide('NoSQL', 'MongoDB data modelling', 'www.mongodb.com/docs/manual/data-modeling/', standard,
    ['Compare embedding a list with referencing another document.', '比较嵌入列表和引用其他文档两种方式。'],
    ['Model sample meetups and venues for a city search. Sketch both designs.', '为按城市查活动设计两种活动与场地文档结构。'],
    ['Show how a venue change affects each model and explain your choice.', '演示场地变动时两种结构分别要更新什么，解释你的选择。']);
  guide('R|Data analysis', 'R for Data Science', 'r4ds.hadley.nz/', standard,
    ['Practise filtering rows, grouping dates and summarising a measure.', '练习筛选记录、按日期分组和汇总指标。'],
    ['Compare weekday and weekend attendance in a fictional events dataset.', '用虚构的活动数据比较工作日和周末的出席率。'],
    ['Save a reproducible notebook with group sizes, a chart and one limitation.', '保存可复现的笔记本，列明样本数、图表和一项局限。']);
  guide('Excel|Financial modelling', 'Microsoft Excel help', 'support.microsoft.com/en-gb/excel', standard,
    ['Learn how absolute references separate input assumptions from formulae.', '学习用绝对引用把假设参数和公式分开。'],
    ['Build a sample workshop budget with attendance, ticket price and venue cost as inputs.', '制作模拟工作坊预算，用出席人数、票价和场地成本作输入。'],
    ['Test zero bookings and break-even attendance. Show the formulae and mark assumptions.', '测试零报名和盈亏平衡两种情形，展示公式并标出假设。']);
  guide('Power BI|Tableau|Looker|Dashboards|Data visualisation', 'Power BI learning hub', 'learn.microsoft.com/en-us/power-bi/', standard,
    ['Compare a trend chart with a category breakdown. Define the denominator of each rate.', '比较趋势图与分类图，明确每个比率的分母。'],
    ['Build a dashboard of fictional workshop sign-ups and attendance with a city filter.', '用虚构数据搭建工作坊报名与出席看板，添加城市筛选。'],
    ['Reconcile one city with the raw rows. Save a screenshot and one decision the chart supports.', '选一座城市核对原始记录，保存截图并写下图表能支持的一个决策。']);
  source('Tableau', 'Tableau getting started', 'help.tableau.com/current/guides/get-started-tutorial/en-us/get-started-tutorial-home.htm');
  source('Looker', 'Google Cloud Looker documentation', 'cloud.google.com/looker/docs');
  source('Data visualisation', 'UK Analysis Function chart guidance', 'analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/');
  guide('pandas|Data cleaning|Data quality', 'pandas tutorials', 'pandas.pydata.org/docs/getting_started/intro_tutorials/', standard,
    ['Inspect data types, missing fields and duplicate identifiers.', '检查数据类型、缺失字段和重复编号。'],
    ['Clean a small mock job feed. Normalise city names and separate rows with invalid dates.', '清理一份模拟职位表，统一城市名称，隔离日期异常的记录。'],
    ['Reconcile row counts, rerun the script and document every rejected row.', '核对行数，重跑脚本，记录每条剔除原因。']);
  guide('Spark|Snowflake|ETL|Data pipelines|Airflow', 'Apache Airflow tutorials', 'airflow.apache.org/docs/apache-airflow/stable/tutorial/', build,
    ['Trace one record from ingestion to validation and aggregation.', '跟踪一条记录从导入、校验到汇总的全过程。'],
    ['Create a two-day pipeline for mock booking files with a daily total and a rejection log.', '为两天的模拟报名文件建立处理流程，输出每日总数和异常记录。'],
    ['Run day two twice. Show the totals do not double and explain how to recover a failed run.', '重复运行第二天的任务，验证没有重复计数，说明失败如何恢复。']);
  source('Spark', 'Apache Spark quick start', 'spark.apache.org/docs/latest/quick-start.html');
  source('Snowflake', 'Snowflake tutorials', 'docs.snowflake.com/en/user-guide-getting-started');
  guide('Statistics|Experiment design|A/B testing', 'NIST experiment design handbook', 'www.itl.nist.gov/div898/handbook/pri/pri.htm', standard,
    ['Identify the experimental unit, outcome and potential confounders.', '识别实验单位、结果指标和潜在混杂因素。'],
    ['Plan a randomised test of two reminder messages. Use synthetic group counts to estimate the difference.', '设计两种提醒文案的随机实验，用模拟的分组人数估算效果差异。'],
    ['Report group sizes, uncertainty and what the simulated results cannot establish.', '记录各组样本数、不确定性及模拟结果无法说明的问题。']);
  guide('Machine learning|scikit-learn|Data science|Predictive modelling', 'scikit-learn getting started', 'scikit-learn.org/stable/getting_started.html', build,
    ['Learn why the test set must stay separate when fitting a model and its preprocessing.', '了解训练模型和拟合预处理步骤时为何要隔离测试集。'],
    ['Use the built-in iris dataset to compare a decision tree with a majority-class baseline.', '用内置鸢尾花数据集比较决策树与始终预测多数类别的基线。'],
    ['Record the split, confusion matrix and one misclassification. Save the notebook and seed.', '记录数据划分、混淆矩阵和一条误判，保存笔记本及随机种子。']);
  guide('NLP', 'scikit-learn text features', 'scikit-learn.org/stable/modules/feature_extraction.html', build,
    ['Compare token counts and TF-IDF weights on two short documents.', '用两段短文比较词频与 TF-IDF 权重。'],
    ['Build a search demo over 20 fictional adverts. Rank the results for five queries by cosine similarity.', '用 20 则虚构招聘信息搭建搜索原型，按余弦相似度为五次查询排序。'],
    ['Label relevant results yourself. Compare the top three with keyword matching and explain one miss.', '自行标注相关性，对比两种方法的前三条结果，解释一个漏检案例。']);
  guide('LLMs', 'Hugging Face LLM Course', 'huggingface.co/learn/llm-course/chapter1/1', build,
    ['Trace tokenisation and identify where a generated answer might lack support.', '了解分词流程，找出生成答案可能缺少依据的地方。'],
    ['Give an available model ten fictional job adverts. Compare two prompts that extract required skills and quote evidence.', '用现有模型处理十则虚构招聘信息，对比两种提取必备技能并引用原文的提示词。'],
    ['Check the extracted skills against manual labels. Keep both prompts and examples of unsupported answers.', '将提取结果与人工标注核对，保存两版提示词及缺乏依据的回答。']);
  guide('Deep learning|PyTorch|TensorFlow', 'PyTorch basics', 'docs.pytorch.org/tutorials/beginner/basics/intro.html', build,
    ['Trace the input shape, loss and update step of a small neural network.', '梳理小型神经网络的输入维度、损失和参数更新步骤。'],
    ['Train a tiny classifier on a subset of Fashion-MNIST and vary one training setting.', '在 Fashion-MNIST 子集上训练小型分类器，只调整一个训练参数。'],
    ['Plot training and validation loss. Record the settings and explain where the curves diverge.', '绘制训练和验证损失曲线，记录配置并解释曲线分离的原因。']);
  source('TensorFlow', 'TensorFlow beginner quickstart', 'www.tensorflow.org/tutorials/quickstart/beginner');
  guide('Computer vision', 'OpenCV image processing', 'docs.opencv.org/4.x/d2/d96/tutorial_py_table_of_contents_imgproc.html', standard,
    ['Try grayscale conversion and thresholding on simple shapes.', '用几何图形练习灰度转换和阈值分割。'],
    ['Count objects in synthetic images with varying brightness and overlap.', '统计不同亮度和重叠程度的合成图片中的物体数量。'],
    ['Compare counts with known totals and annotate a failed detection.', '对比已知数量，标注一次识别错误。']);
  guide('AI research|Research publications', 'NeurIPS paper checklist', 'neurips.cc/public/guides/PaperChecklist', build,
    ['Pick one open paper. Identify its hypothesis, comparison method and stated limits.', '选一篇公开论文，梳理研究假设、对比方法和局限。'],
    ['Write a short replication plan for one table using a small public dataset.', '选一张结果表，用小型公开数据集设计复现实验。'],
    ['List data sources, parameters and gaps. Distinguish planned runs from results you reproduced.', '列出数据来源、参数及差距，区分计划实验与已经复现的结果。']);

  // Engineering, mobile and QA
  guide('JavaScript|TypeScript|Java|C++|C#|.NET|Kotlin|Swift|Go|Rust|Software development', 'MDN JavaScript Guide', 'developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', standard,
    ['Practise functions, collections and input validation in your chosen language.', '用目标语言练习函数、集合和输入校验。'],
    ['Build a small booking calculator that validates dates and rejects duplicate bookings.', '编写预约小程序，校验日期并拒绝重复预约。'],
    ['Save three test cases covering normal, empty and duplicate input, with run instructions.', '保存正常、空值和重复输入三类测试及运行说明。']);
  source('TypeScript', 'TypeScript Handbook', 'www.typescriptlang.org/docs/handbook/intro.html');
  source('Java', 'Learn Java', 'dev.java/learn/');
  source('C++', 'Microsoft C++ documentation', 'learn.microsoft.com/en-us/cpp/cpp/');
  source('C#', 'Microsoft C# tutorials', 'learn.microsoft.com/en-us/dotnet/csharp/tour-of-csharp/tutorials/');
  source('.NET', 'Microsoft .NET tutorials', 'learn.microsoft.com/en-us/dotnet/core/tutorials/');
  source('Kotlin', 'Kotlin tour', 'kotlinlang.org/docs/kotlin-tour-welcome.html');
  source('Swift', 'A Swift Tour', 'docs.swift.org/swift-book/documentation/the-swift-programming-language/guidedtour/');
  source('Go', 'Go tutorials', 'go.dev/doc/tutorial/');
  source('Rust', 'The Rust Programming Language', 'doc.rust-lang.org/book/');
  guide('HTML|CSS|Frontend development|React|Vue|Angular', 'MDN web development', 'developer.mozilla.org/en-US/docs/Learn_web_development', standard,
    ['Explore labelled form controls, responsive layout and empty states.', '学习带标签的表单控件、响应式布局和空状态。'],
    ['Build an events page with a city selector, accessible cards and a no-results message.', '制作带城市筛选、无障碍卡片和无结果提示的活动页。'],
    ['Test at phone width and with a keyboard. Capture a short demo showing both.', '在手机宽度和纯键盘操作下测试，录制一段演示。']);
  source('React', 'React quick start', 'react.dev/learn');
  source('Vue', 'Vue tutorial', 'vuejs.org/tutorial/');
  source('Angular', 'Angular tutorials', 'angular.dev/tutorials');
  guide('iOS|Android|Flutter|React Native|Mobile development', 'Flutter documentation', 'docs.flutter.dev/get-started', build,
    ['Trace navigation between a list and a detail screen.', '练习列表页和详情页之间的导航。'],
    ['Build a two-screen event browser with a local favourites list.', '制作双屏活动浏览应用，加入本地收藏列表。'],
    ['Test back navigation and an empty list. Save emulator screenshots and build steps.', '测试返回导航和空列表，保存模拟器截图和构建步骤。']);
  source('iOS', 'Apple SwiftUI tutorials', 'developer.apple.com/tutorials/swiftui');
  source('Android', 'Android Basics with Compose', 'developer.android.com/courses/android-basics-compose/course');
  source('React Native', 'React Native introduction', 'reactnative.dev/docs/getting-started');
  guide('APIs|Django|FastAPI|Node.js|Express.js|Backend development|Full stack development|Spring Boot|GraphQL', 'MDN server-side development', 'developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Server-side', build,
    ['Trace a request from a client to a handler and its response.', '跟踪客户端请求、服务端处理和返回结果。'],
    ['Build a local API for a fictional jobs list with a city filter and a simple client.', '为虚构职位表编写本地 API，加入城市筛选和简单客户端。'],
    ['Save request and response examples for a match, no matches and invalid input.', '保留匹配成功、无结果和无效输入时的请求与响应。']);
  source('Django', 'Django first application', 'docs.djangoproject.com/en/stable/intro/tutorial01/');
  source('FastAPI', 'FastAPI tutorial', 'fastapi.tiangolo.com/tutorial/');
  source('Node.js', 'Learn Node.js', 'nodejs.org/en/learn/getting-started/introduction-to-nodejs');
  source('Express.js', 'Express hello world', 'expressjs.com/en/starter/hello-world.html');
  source('Spring Boot', 'Spring REST service guide', 'spring.io/guides/gs/rest-service');
  source('GraphQL', 'Learn GraphQL', 'graphql.org/learn/');
  guide('Git|Teamwork', 'GitHub Flow', 'docs.github.com/en/get-started/using-github/github-flow', short,
    ['Trace a change from issue to branch, review and merge.', '梳理从需求、分支到审查和合并的步骤。'],
    ['In a practice repository, fix a broken setup instruction and open a pull request.', '在练习仓库修复一处安装说明并创建合并请求。'],
    ['Review the diff from a new contributor’s perspective. Keep the review notes and revision.', '从新贡献者视角审阅差异，保存审查意见和修改。']);
  guide('Software testing|Test cases|Test automation|Selenium|Playwright|Cypress', 'Playwright introduction', 'playwright.dev/docs/intro', standard,
    ['Identify the preconditions, action and expected result for a form submission.', '明确表单提交的前置条件、操作和预期结果。'],
    ['Write three tests for your own local form covering success, empty input and duplicate submission.', '为本地自建表单编写成功、空值和重复提交三种测试。'],
    ['Show one failing test, apply a fix, rerun the suite and retain both reports.', '记录一次失败，修复后重跑测试，保留两次报告。']);
  source('Selenium', 'Selenium WebDriver', 'www.selenium.dev/documentation/webdriver/');
  source('Cypress', 'Cypress first test', 'docs.cypress.io/app/end-to-end-testing/writing-your-first-end-to-end-test');

  // Architecture, reliability and defensive practice
  guide('AWS|Azure|Google Cloud|Solution architecture|Microservices', 'AWS Well-Architected Framework', 'docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html', standard,
    ['Compare availability, operating effort and cost for two service designs.', '比较两种服务设计的可用性、维护工作量和成本。'],
    ['Diagram a booking service, database and queue for a mock event site. No cloud account required.', '为虚构活动网站画出预约服务、数据库和队列，无需开通云账号。'],
    ['Walk through a queue outage. Document the fallback, assumptions and trade-offs.', '推演队列故障，写下备用方案、前提和取舍。']);
  source('Azure', 'Azure Architecture Center', 'learn.microsoft.com/en-us/azure/architecture/');
  source('Google Cloud', 'Google Cloud Architecture Center', 'cloud.google.com/architecture');
  source('Microservices', 'Microsoft microservices architecture', 'learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices');
  guide('Docker|Kubernetes', 'Docker introduction', 'docs.docker.com/get-started/', build,
    ['Learn how a container image, runtime configuration and health checks fit together.', '梳理镜像、运行配置和健康检查的关系。'],
    ['Run a sample web app in a local container or local cluster. Add a health check.', '在本地容器或集群运行示例应用，配置健康检查。'],
    ['Restart it and record how you verified recovery. Save the configuration without secrets.', '重启应用，记录恢复验证过程，保存不含密钥的配置。']);
  source('Kubernetes', 'Kubernetes basics', 'kubernetes.io/docs/tutorials/kubernetes-basics/');
  guide('CI/CD|Jenkins|DevOps', 'GitHub Actions quickstart', 'docs.github.com/en/actions/get-started/quickstart', standard,
    ['Identify build, test and release stages in a sample workflow.', '识别工作流中的构建、测试和发布阶段。'],
    ['Create a build and test workflow for a personal practice project, without deploying it.', '为个人练习项目建立构建和测试流程，无需部署。'],
    ['Show that a failing test stops the build. Save the run log before and after the fix.', '验证测试失败时流程会停止，保留修复前后的日志。']);
  source('Jenkins', 'Jenkins Pipeline', 'www.jenkins.io/doc/book/pipeline/');
  guide('Terraform|Ansible', 'Terraform tutorials', 'developer.hashicorp.com/terraform/tutorials', standard,
    ['Compare desired configuration with current state and preview a change.', '比较目标配置与当前状态，预览一次变更。'],
    ['Describe a local practice directory and sample configuration file using declarative code.', '使用声明式代码描述本地练习目录和样例配置文件。'],
    ['Run a second preview and explain whether anything would change. Keep the diff.', '再次预览并解释还有哪些变化，保留差异记录。']);
  source('Ansible', 'Ansible getting started', 'docs.ansible.com/ansible/latest/getting_started/');
  guide('Site reliability|Observability', 'Google SRE book', 'sre.google/sre-book/monitoring-distributed-systems/', standard,
    ['Choose one latency measure and one error-rate measure for a user journey.', '为用户流程选择一个延时指标和一个出错率指标。'],
    ['Chart simulated API traffic. Define an alert for sustained errors.', '绘制模拟 API 流量图，为持续报错设定告警条件。'],
    ['Compare a transient spike and an outage. Save the alert rule and response notes.', '对比短暂波动和持续中断，保存告警规则及响应说明。']);
  guide('Cyber security|Information security|Network security|Risk management', 'NCSC small business guide', 'www.ncsc.gov.uk/collection/small-business-guide', short,
    ['Review access controls, updates and backups for a small organisation.', '学习小型机构的访问控制、更新和备份措施。'],
    ['Create a risk register for a fictional charity with three assets, owners and safeguards.', '为虚构慈善机构建立风险表，列出三项资产、负责人和防护措施。'],
    ['Prioritise one safeguard and define how to verify it using a mock checklist.', '确定一项优先措施，用模拟检查表说明如何验证。']);
  guide('SIEM|Incident response', 'Microsoft Sentinel incident investigation', 'learn.microsoft.com/en-us/azure/sentinel/investigate-cases', standard,
    ['Separate a recorded event, an alert and an incident in a sample timeline.', '在示例时间线中区分事件记录、告警和需要处理的事故。'],
    ['Group fictional alerts by timestamp and affected service. Write a handover for the response team.', '按时间和受影响服务整理虚构告警，撰写响应交接记录。'],
    ['Mark facts, unknowns and owners. Check each conclusion against the simulated log.', '标注事实、未知项和负责人，对照模拟日志核实每个结论。']);
  guide('Cisco|TCP/IP|Routing|VLAN|DNS|Network administration', 'Cisco Networking Academy', 'www.netacad.com/', standard,
    ['Trace a name lookup and the route between two devices in a network diagram.', '在网络图上追踪名称解析和两个设备间的通信路径。'],
    ['Draw two office networks with address ranges, gateways, VLANs and a DNS service.', '绘制两个办公室网络，标注地址范围、网关、VLAN 和 DNS 服务。'],
    ['Trace a sample request on paper. Mark each hop and one possible failure point.', '在纸上推演一次请求，标出每一跳和一个潜在故障点。']);
  source('DNS', 'Cloudflare DNS introduction', 'www.cloudflare.com/learning/dns/what-is-dns/');
  guide('Active Directory|Windows Server', 'Microsoft Active Directory Domain Services', 'learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/active-directory-domain-services-overview', short,
    ['Distinguish users, groups and organisational units.', '区分用户、组和组织单位。'],
    ['Design a fictional department directory and a role-based access matrix on paper.', '在纸上设计虚构部门目录和按角色划分的权限表。'],
    ['Walk through a team transfer and identify any permissions to remove.', '推演员工转岗，标出应当移除的权限。']);
  guide('IT support|Ticket management|Troubleshooting|Problem solving|Linux', 'Ubuntu command line tutorial', 'ubuntu.com/tutorials/command-line-for-beginners', short,
    ['Practise checking the current folder and listing files in a local sandbox.', '在本地练习环境查看当前路径和文件列表。'],
    ['Create a mock support ticket about a misplaced file. Reproduce the issue in a test folder.', '为找不到文件的问题编写模拟工单，在测试目录复现问题。'],
    ['Document symptoms, cause and resolution. Retest from the original starting folder.', '记录现象、原因和解决办法，从原目录重新验证。']);
  source('Ticket management', 'Atlassian service requests', 'www.atlassian.com/itsm/service-request-management');


  // Design, product and delivery
  guide('Figma|Sketch|UI|Prototyping|Wireframing|Product design', 'Figma Help Centre', 'help.figma.com/hc/en-us', standard,
    ['Study reusable controls and links between frames.', '学习如何复用控件、连接不同页面。'],
    ['Sketch a job alert form, then link the form, error and confirmation states in a clickable prototype.', '画出职位提醒表单的线框图，将填写、报错和确认页连成可点击的原型。'],
    ['Try a blank submission and correct it on a narrow screen. Save a walkthrough of both paths.', '在窄屏上空白提交，再修正错误，录下两条操作路径。']);
  source('Sketch', 'Sketch documentation', 'www.sketch.com/docs/');
  guide('Design systems|Accessibility', 'GOV.UK Design System', 'design-system.service.gov.uk/components/', standard,
    ['Inspect how the text input component links its label, hint and error.', '了解文本框如何关联标签、提示和错误信息。'],
    ['Create a reusable job title field with default, focus and error states.', '制作可复用的职位输入框，展示默认、聚焦和报错状态。'],
    ['Check keyboard focus and the accessible name. Record a failing case and your fix.', '检查键盘焦点和无障碍名称，记录一个问题及修复过程。']);
  source('Accessibility', 'W3C WAI tutorials', 'www.w3.org/WAI/tutorials/');
  guide('UX|User research|User interviews|Usability testing|Qualitative research', 'GOV.UK user research', 'www.gov.uk/service-manual/user-research', standard,
    ['Compare an open interview prompt with an observed usability task.', '比较开放式访谈问题与可观察的可用性任务。'],
    ['Ask a willing peer to find and save a role in a prototype. Observe silently, then ask what felt unclear.', '请一位自愿的同伴用原型查找并收藏职位。先观察，再询问哪里不清楚。'],
    ['Pair each design recommendation with an anonymous observation. Flag what one session cannot establish.', '为每条设计建议附一条匿名观察，指出单次访谈无法验证的假设。']);
  guide('Survey design|Market research', 'Pew Research Center questionnaire design', 'www.pewresearch.org/writing-survey-questions/', short,
    ['Check how question order and answer options can influence responses.', '了解题目顺序和选项如何影响回答。'],
    ['Draft five neutral questions about job search tools, alternatives and recent usage.', '围绕求职工具、替代选择和近期使用情况，设计五道中立的问题。'],
    ['Pilot the survey with a peer. Revise an ambiguous question and explain the change.', '请同伴试填问卷，修改一道含糊的问题并说明原因。']);
  guide('Product management|Product discovery|Product strategy|Roadmapping', 'Atlassian product management', 'www.atlassian.com/agile/product-management', standard,
    ['Trace a customer problem from discovery to a measurable outcome.', '梳理从发现用户问题到确定可衡量结果的过程。'],
    ['Draft a now, next and later roadmap for missed application deadlines. Rank two solutions by impact and effort.', '针对错过申请截止日期的问题，按影响和成本比较两种方案，排出近期、中期和远期计划。'],
    ['State a risky assumption, a cheap experiment and the result that would change your priorities.', '写出关键假设、低成本实验，以及什么结果会改变优先级。']);
  guide('Business analysis|Requirements gathering|Process mapping|User stories', 'GOV.UK user stories', 'www.gov.uk/service-manual/agile-delivery/writing-user-stories', standard,
    ['Study the link between user needs, stories and acceptance criteria.', '学习用户需求、用户故事和验收标准的关系。'],
    ['Map the steps from event booking to attendance, including a full event. Write a story for the waiting list.', '画出活动报名到出席的流程，覆盖满员情况，为候补名单写一则用户故事。'],
    ['Walk through joining, cancelling and duplicate bookings against your acceptance criteria.', '按验收标准逐项检查加入、取消和重复报名三种情形。']);
  guide('Agile|Scrum|Jira|Agile delivery|Project management|Project planning', 'GOV.UK agile delivery', 'www.gov.uk/service-manual/agile-delivery', short,
    ['Review sprint goals, dependencies and the definition of done.', '学习迭代目标、任务依赖和完成标准。'],
    ['Plan a week of work for an event map. Create a board with tasks, owners, dependencies and a sprint goal.', '为活动地图安排一周工作，建立看板，标明任务、负责人、依赖和迭代目标。'],
    ['Simulate a late data feed. Document the revised scope and how you would demonstrate the result.', '模拟数据源延迟交付，记录范围调整和成果演示方式。']);
  source('Scrum', 'The Scrum Guide', 'scrumguides.org/scrum-guide.html');
  source('Jira', 'Atlassian Jira guides', 'www.atlassian.com/software/jira/guides');
  guide('Stakeholder communication|Communication', 'GOV.UK agile tools and techniques', 'www.gov.uk/service-manual/agile-delivery/agile-tools-techniques', short,
    ['Identify the decision your audience needs to make.', '确定听众需要做出的决定。'],
    ['Record a 90-second update on a delayed launch. Include evidence, two options and a recommendation.', '录一段 90 秒的延期上线汇报，说明依据、两个方案和建议。'],
    ['Ask a listener to repeat the decision, owner and deadline. Revise any unclear point.', '请听众复述决定、负责人和期限，再修改不清楚的地方。']);

  // Robotics, electronics and creative technology
  guide('ROS|Robotics', 'ROS 2 Jazzy turtlesim tutorial', 'github.com/ros2/ros2_documentation/blob/jazzy/source/Tutorials/Beginner-CLI-Tools/Introducing-Turtlesim/Introducing-Turtlesim.rst', build,
    ['Follow the turtlesim tutorial and identify the velocity and pose topics.', '按教程运行 turtlesim，找出速度和位姿话题。'],
    ['In simulation, publish movement commands to trace a square and log the starting and ending poses.', '在模拟器中发布运动指令，让小海龟走正方形，记录起止位姿。'],
    ['Compare the final position error at two speeds. Save the commands, plot and explanation.', '比较两种速度的终点误差，保存指令、图表和解释。']);
  guide('MATLAB', 'MathWorks MATLAB Onramp', 'matlabacademy.mathworks.com/details/matlab-onramp/gettingstarted', standard,
    ['Practise vector operations and labelled plots.', '练习向量运算和图表标注。'],
    ['Generate a sine wave with synthetic noise and compare two moving average windows.', '生成含模拟噪声的正弦波，比较两种滑动平均窗口。'],
    ['Chart both outputs against the clean signal. Report the mean absolute error and smoothing trade-off.', '对照原始信号绘图，报告平均绝对误差和平滑处理的取舍。']);
  guide('Arduino|Embedded systems|Microcontrollers|Firmware|Raspberry Pi', 'Arduino built-in examples', 'docs.arduino.cc/built-in-examples/', build,
    ['Study the blink without delay example and elapsed-time checks.', '学习非阻塞闪灯示例和计时方法。'],
    ['Use a simulator or board to blink a status light while logging a periodic heartbeat.', '用模拟器或开发板控制状态灯闪烁，同时定时输出运行日志。'],
    ['Change the blink rate. Use timestamps to show whether heartbeat timing changed.', '修改闪烁频率，通过时间戳核对日志周期是否变化。']);
  source('Raspberry Pi', 'Raspberry Pi Pico documentation', 'www.raspberrypi.com/documentation/microcontrollers/');
  guide('RTOS', 'FreeRTOS documentation', 'www.freertos.org/Documentation/00-Overview', build,
    ['Study how tasks block on queues and resume when data arrives.', '了解任务等待队列数据和恢复执行的机制。'],
    ['In a simulator, pass mock sensor readings between producer and consumer tasks through a bounded queue.', '在模拟器中建立有界队列，让两个任务发送和接收模拟传感器读数。'],
    ['Slow the consumer. Log queue depth and demonstrate how your design handles a full queue.', '降低接收速度，记录队列深度，展示队列已满时的处理方式。']);
  guide('FPGA|Verilog', 'HDLBits Verilog exercises', 'hdlbits.01xz.net/wiki/Main_Page', build,
    ['Review a clocked counter and synchronous reset.', '学习时钟计数器和同步复位。'],
    ['Write a four-bit counter with enable and reset in Verilog and simulate it.', '用 Verilog 编写带使能和复位的四位计数器，并运行仿真。'],
    ['Annotate waveforms for reset, hold and wraparound. Note which clock edge triggers each change.', '标注复位、保持和回绕的波形，说明变化发生在哪个时钟沿。']);
  guide('Hardware design|PCB|Circuit design|Electronics', 'KiCad getting started', 'docs.kicad.org/9.0/en/getting_started_in_kicad/getting_started_in_kicad.html', build,
    ['Trace how a schematic symbol maps to a footprint.', '学习原理图符号与封装之间的对应关系。'],
    ['Draw a simple LED indicator schematic and lay out its connector, resistor and LED on a virtual board.', '绘制 LED 指示灯电路，在虚拟电路板上布置连接器、电阻和 LED。'],
    ['Run electrical and design rule checks. Save the schematic, board view and any fixes.', '运行电气与设计规则检查，保存原理图、布线图和修复记录。']);
  guide('CAD|3D modelling', 'Autodesk Fusion tutorials', 'www.autodesk.com/learn/ondemand/collection/self-paced-learning-for-fusion', build,
    ['Study constrained sketches and extrusion.', '学习草图约束和拉伸。'],
    ['Model a sensor bracket with a mounting hole, adjustable thickness and rounded corners.', '建立带安装孔、可调厚度和圆角的传感器支架模型。'],
    ['Change the thickness and check hole alignment. Export two dimensioned views.', '更改厚度，检查孔位是否对齐，导出两张带尺寸的视图。']);
  guide('Game development|Godot|Unity|Unreal Engine', 'Godot first 2D game', 'docs.godotengine.org/en/stable/getting_started/first_2d_game/index.html', build,
    ['Review movement, collision events and scene resets.', '学习移动控制、碰撞事件和场景重置。'],
    ['Build a small game where the player collects three objects before a timer expires.', '制作一个限时收集三个物件的小游戏。'],
    ['Record a win, timeout and restart. Check that scores reset and each object counts once.', '录下成功、超时和重新开始的过程，确认分数重置且每件物品只计一次。']);
  source('Unity', 'Unity Learn', 'learn.unity.com/');
  source('Unreal Engine', 'Epic Games Unreal Engine documentation', 'dev.epicgames.com/documentation/en-us/unreal-engine/');
  guide('Creative coding|TouchDesigner|p5.js|Three.js|Interactive installations', 'p5.js tutorials', 'p5js.org/tutorials/', standard,
    ['Explore how pointer coordinates can control a shape in a scene.', '学习如何用指针坐标控制画面中的图形。'],
    ['Create an interactive scene where pointer movement changes colour and scale. Add a resting state.', '制作随指针移动改变颜色和大小的交互场景，加入静止状态。'],
    ['Record the response at centre, edges and idle. Explain how you limited the range.', '录制中心、边缘和静止时的画面，解释如何限制变化范围。']);
  source('TouchDesigner', 'Derivative TouchDesigner learning', 'learn.derivative.ca/');
  source('Three.js', 'Three.js manual', 'threejs.org/manual/');

  // Documentation, commercial and customer roles
  guide('Technical writing|API documentation|User guides|Docs as code', 'Google technical writing', 'developers.google.com/tech-writing', standard,
    ['Identify your reader, prerequisites and one task they need to complete.', '确定读者、前置条件和他们要完成的一项任务。'],
    ['Write a Markdown quickstart for a mock jobs API. Include a sample request, response and error recovery.', '为模拟职位接口编写 Markdown 快速指南，包含请求、响应和错误处理。'],
    ['Have someone follow the instructions from scratch. Keep the version diff showing what you clarified.', '请同伴从头操作，保留修改前后的版本差异，体现你澄清了哪些步骤。']);
  source('Docs as code', 'GitHub Markdown guide', 'docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax');
  source('API documentation', 'OpenAPI guide', 'learn.openapis.org/');
  guide('CRM|Salesforce|Sales pipeline', 'Salesforce Trailhead', 'trailhead.salesforce.com/content/learn/modules/lex_salesforce_basics', standard,
    ['Trace the relationship between an account, a contact and an opportunity.', '学习客户、联系人和销售机会的关联方式。'],
    ['Model a pipeline for five fictional employers. Assign each opportunity a stage, value and next step.', '为五家虚构雇主建立销售管道，填写阶段、金额和下一步。'],
    ['Compare stage totals with the original records and flag opportunities without a follow-up date.', '对照原始记录核查各阶段金额，标出缺少跟进日期的机会。']);
  guide('Proof of concept|Technical demos|Pre-sales', 'Atlassian project poster', 'www.atlassian.com/team-playbook/plays/project-poster', standard,
    ['Define a customer problem and one testable success criterion.', '明确客户问题和一个可验证的成功标准。'],
    ['Build a small prototype to filter fictional vacancies. Record a two-minute demo around a buyer’s use case.', '制作筛选虚构职位的原型，围绕采购方的需求录制两分钟演示。'],
    ['Run one positive and one empty search. Document limitations and what a pilot would need to prove.', '分别测试有结果和无结果的查询，记录局限和试点需要验证的内容。']);
  guide('Customer success|Customer onboarding|Customer retention', 'GOV.UK measuring service success', 'www.gov.uk/service-manual/measuring-success', short,
    ['Define first value and a meaningful return visit for a new customer.', '界定新客户首次获得价值和有效回访的标志。'],
    ['Map onboarding for a job alert tool. Use fictional activity logs to find drop-off and draft a follow-up message.', '梳理职位提醒工具的新用户引导流程，用模拟日志定位流失步骤并起草跟进消息。'],
    ['Calculate the share of activated customers who returned within a week and state the denominator.', '计算已激活客户中一周内回访的比例，明确分母。']);
  guide('SEO', 'Google SEO Starter Guide', 'developers.google.com/search/docs/fundamentals/seo-starter-guide', short,
    ['Review descriptive titles, headings and link text.', '了解如何编写清晰的页面标题、小标题和链接文字。'],
    ['Rewrite the title, summary and navigation links on a practice graduate jobs page for a specific search intent.', '围绕一种搜索意图，改写毕业生职位练习页的标题、摘要和导航链接。'],
    ['Save the before and after HTML. Identify which search metric you would monitor and why.', '保留修改前后的 HTML，说明要跟踪的搜索指标及理由。']);

  function get(skill, lang = 'en') {
    if (typeof skill !== 'string') return null;
    const item = guides.get(normalise(skill));
    if (!item) return null;
    const i = /^zh(?:$|[-_])/i.test(lang) ? 1 : 0;
    return {
      title: item.title, url: item.url, learn: item.learn[i], project: item.project[i],
      check: item.check[i], minutes: [...item.minutes]
    };
  }

  const api = Object.freeze({get});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HTLearningGuides = api;
})(typeof window === 'object' ? window : globalThis);
