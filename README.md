# IELTS Writing Lab · 雅思写作实验室

[English](README.en.md) · [开发指南](docs/development.md)

把雅思题目和范文变成可练习的写作课。支持 Academic Task 1、General Training Task 1 和 Task 2。中文界面，学习资料和记录存于本机。

## Windows 下载版

从 [最新 Release](https://github.com/wujiaqi2005love-byte/ielts-writing-lab/releases/latest) 下载 Windows x64 ZIP，完整解压后双击 `IELTS-Writing-Lab.exe`。下载版已包含运行环境。

## Windows 源码启动

1. 安装 [Python 3.11+](https://www.python.org/downloads/) 和 [Node.js 24 LTS](https://nodejs.org/) 并加入 PATH。
2. 双击 `Start.bat`。首次运行需要联网安装依赖。
3. 打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)。启动窗口要保持打开，按 Ctrl+C 可停止。
4. 首页可以载入示例素材，或从「体验示例批改」载入练习草稿。示例只针对内置素材生成固定报告。

端口冲突时，可在项目目录运行 `Start.bat -Port 8766`。本地记录保存在 `data/lab.sqlite3`。停止软件后可备份整个 `data` 目录。

## Docker

运行 `docker compose up -d --build`，访问同一地址。学习记录存入命名卷 `learning-data`。运行 `docker compose down` 可停止服务。通过容器使用宿主机上的模型时，可尝试 `http://host.docker.internal:11434/v1` 等地址，宿主机模型服务需允许来自容器的连接。

## 自有模型配置

在「模型设置」按分类或搜索名称打开供应商卡片，填写 API Key 后点「获取模型列表」。可分别从列表设置文本模型和视觉模型，也可以试用预设或手动填写模型 ID，最后点击「应用并使用模型」。填写 Base URL 时，保留服务商文档要求的版本路径，例如 `/v1`；软件会拼接 `/chat/completions` 或 `/models`。有些兼容接口没有模型列表，仍可手动输入。

| 接口 | MVP 支持 |
| --- | --- |
| OpenAI | Chat Completions，按所选模型能力处理文字和图片 |
| DeepSeek、Kimi、小米 MiMo、OpenRouter | 兼容接口预设。按账号权限和所选模型能力处理文字或图片 |
| Ollama / LM Studio | 本地 OpenAI-compatible 接口。图片支持取决于模型与服务设置 |
| 其他服务 | 接受 OpenAI-compatible Chat Completions 格式即可尝试 |
| Anthropic Messages、Gemini 原生、Azure 专有路由 | 暂无原生适配 |

可分别测试文本和视觉连接。视觉测试检查接口是否接受图像请求。截图识别后需要核对题目、范文和图表数值，再点击确认填入。模型返回结构不规范或无法引用原句时，界面会提示重试。

## 学习外观

在首页的「目标分数」卡片直接修改雅思目标，软件会随草稿自动保存。在顶部点击「学习背景」，可选九张为项目制作的写实地标插图，也可以上传 JPG、PNG 或 WebP，或者切换为纯色。自定义图片会压缩并保存在当前浏览器，不经过后端或模型服务。

范文精讲分为导入素材、核对原文和学习报告。报告按审题、段落与逐句、词汇与练习、全文与复盘组织。

## 已实现

- 分别上传题目与范文的多页截图，保序识别和确认。支持 PNG、JPEG、WebP，最多 6 张，单张 5 MB。
- 结构化审题、论证路径图、逐句译解、可迁移词汇、参考范文改进、学习计划和带答案的专项练习。
- 学习、练习、考试三种写作视图，目标分、实时字数、倒计时、单草稿自动保存和文本导出。
- 单篇综合估分区间、四项分数、原文证据与逐句修改。区分错误、表达建议和升级。
- 学习记忆从本地 SQLite 的实际批改报告动态汇总。两篇及以上作文出现同类问题时标记为反复，展示原句、修改、复练思路和报告入口。同一篇作文重复批改按最新报告统计，包含升级前的数据。

## 世界新闻实验室与用量

打开左侧「实验室」。卫星地球按当前时间计算昼夜分界，可以拖动、缩放或使用国家搜索筛选近七天英文报道。卫星纹理由项目本地提供。新闻来自公开 RSS 与限定媒体的国家检索，保留来源、发布时间和原文链接。应用模型后可选用 AI 排序或生成双语学习稿。可粘贴自己要学习的原文段落逐句翻译。朗读支持浏览器语音、OpenAI 兼容语音接口和 MiMo 预设音色。

「模型设置 → 余额与用量」支持查询 DeepSeek 和 MiMo 账户余额、MiMo 套餐余量及折后日消费，以及 OpenRouter 当前 Key 的额度与当日用量。其他服务的余额以其控制台为准。本软件从本版本起记录响应返回的用量，供应商未返回金额时，可按模型录入价格估算。估算无法反映所有缓存折扣、套餐条件或其他应用的用量。

## 私密性与边界

密钥只保存在当前页面内存中，随模型请求传给本地后端，再通过授权头发给配置的服务。刷新时清空。应用不将密钥写入数据库、浏览器存储和日志。模型配置中的 Base URL、模型名及待同步草稿可保存在浏览器中。截图只在识别请求中使用。使用云端模型时，所选服务商会收到完成本次任务所需的作文、题目或图片。

应用设计为个人电脑单用户运行，绑定回环地址。所有报告是学习估计，不能作为官方成绩使用。评分维度参照 [IELTS 写作评分描述](https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf)。

当前版本尚无深色主题、拖拽论证图、多模型复核、流式输出、草稿版本列表、练习历史、间隔复习、账户和跨设备同步。建议在同一浏览器标签页操作草稿，数据库保留最新草稿和每份提交报告的快照。

## 许可

[MIT](LICENSE)。内置示例为本项目自编素材。卫星地球使用 [NASA Blue Marble](https://science.nasa.gov/resource/blue-marble/) 和 [NASA Earth at Night](https://www.nasa.gov/wp-content/uploads/2019/11/earth_at_night_508.pdf) 纹理，由 [three-globe 示例资源](https://github.com/vasturiano/three-globe) 分发。
