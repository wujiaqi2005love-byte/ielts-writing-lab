# 开发指南

`frontend/src` 是 React + TypeScript 工作台，Vite 开发时代理 `/api`。FastAPI 位于 `backend`，生产模式直接提供已构建的静态文件。独立提示词位于 `prompts`。Pydantic 校验模型输出，SQLite 按次保存报告和对应原文。

## Windows 开发模式

在项目目录执行以下命令。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8765 --reload
```

另开终端。

```powershell
cd frontend
npm ci
npm run dev
```

打开 Vite 提示的本地地址。若需在无后端环境下调试纯前端在线预览模式，可在 `frontend` 目录运行 `npm run dev:preview`（或访问本地开发地址并附加 `?preview=1`），构建静态预览包可运行 `npm run build:preview`（输出至 `frontend/dist-preview`）。测试时在项目目录运行 `.\.venv\Scripts\python.exe -m pytest -q`，在前端目录运行 `npm test` 和 `npm run build`。连接测试使用模拟兼容接口，不消耗真实额度。可通过 `IELTS_DB` 指向独立的测试数据文件。

## 调整提示词

`recognize.txt` 负责多页识别，`lesson.txt` 负责编排精讲，`grade.txt` 负责评分。输出结构定义在 `backend/schemas.py`。新增字段时同步更新前端类型与示例。引用证据需要逐字匹配原稿。范文改写保存在独立的报告字段里。

## 数据管理

备份前停止服务，把整个 `data` 目录复制到备份位置。恢复时，把备份文件放回同一位置后启动。Docker 使用命名卷，需要对整个卷备份。浏览器中未同步的草稿只在对应站点的本地存储中可恢复。项目目前设计为一个标签页编辑草稿，多个标签页同时保存时最后写入生效。

## 发布

CI 会在 GitHub 上传后运行测试和前端构建。提交前确认 gitignore 生效，不要加入个人作文、数据库、API Key 或无授权的教材。
