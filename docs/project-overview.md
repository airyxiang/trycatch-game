# Game 工程概览

> 文档基于 2026-07-25 的工作区状态整理。

## 1. 工程简介

本工程是一个本地游戏集合，当前包含游戏逻辑、Web 服务、多个浏览器小游戏和 Electron 桌面封装。

工程最初以 Python 双人回合制逻辑演示为入口，之后扩展为由 FastAPI 提供统一入口的 Game Hub。用户可以通过浏览器或 Electron 桌面窗口访问以下内容：

- **Bullet & Dodge**：带石头剪刀布先手判定、实弹/空包弹选择和闪避机制的回合制对战。
- **Kana Typing**：独立的假名打字小游戏。
- **Side Scroller Demo**：Canvas 横版射击演示。
- **Top-down Tactical Shooter**：Canvas 俯视角战术射击演示。

## 2. 技术栈

| 范围 | 技术 |
| --- | --- |
| 游戏核心 | Python、`dataclasses`、策略模式 |
| Web 服务 | FastAPI、Uvicorn、Pydantic |
| 会话存储 | 进程内内存存储；可选 Redis |
| 浏览器端 | HTML、CSS、原生 JavaScript、Canvas |
| 桌面端 | Electron、electron-builder |
| 静态资源 | PNG、GIF、BMP、WAV、MP3 |

Python 依赖记录在 `requirements.txt`：

- `fastapi`
- `uvicorn`
- `redis`

Node.js 开发依赖记录在 `package.json`：

- `electron`
- `electron-builder`

## 3. 总体架构

```text
CLI
 └── main.py
      └── game/（回合制游戏领域模型、引擎和 AI 策略）

Browser / Electron
 └── FastAPI（webapp/app.py）
      ├── /                  Game Hub 菜单
      ├── /bullet           Bullet & Dodge
      ├── /kana             Kana Typing
      ├── /sidescroller     横版射击
      ├── /topdown          俯视角战术射击
      ├── /api/game/*       Bullet & Dodge API
      ├── /static           Web 前端资源
      └── /resources        图片和音效资源
```

Electron 不重写游戏逻辑。启动桌面应用时，它会：

1. 查找项目虚拟环境中的 Python，找不到时使用 `python3`。
2. 选择一个本地空闲端口。
3. 以进程内存为存储后端启动 Uvicorn。
4. 等待 HTTP 服务可用。
5. 在安全配置的 `BrowserWindow` 中加载本地 Game Hub。
6. 窗口关闭或应用退出时终止 Uvicorn 子进程。

## 4. 目录与模块职责

```text
.
├── main.py                  Python CLI 入口
├── game/                    Bullet & Dodge 通用游戏核心
│   ├── models.py            枚举、规则错误、配置和状态模型
│   ├── engine.py            完整对局执行引擎
│   └── strategies.py        策略协议和随机 AI
├── webapp/                  FastAPI 服务与 Web 前端
│   ├── app.py               页面路由、静态目录和游戏 API
│   ├── game_service.py      Web 对局状态机与动作结算
│   ├── schemas.py           API 请求、响应和会话模型
│   ├── store.py             内存/Redis 会话持久化
│   └── static/              菜单及三个浏览器游戏
├── kata-typing/             独立假名打字游戏
├── electron/                Electron 主进程
├── resources/               游戏图片、角色素材和音效
├── scripts/run_web.sh       Web 开发启动脚本
├── start.sh                 简单的 Uvicorn 启动命令
├── requirements.txt         Python 依赖
├── package.json             Electron 配置和脚本
└── dump.rdb                 Redis 数据快照
```

### 4.1 `game/`

`game/` 是与展示层无关的回合制游戏核心：

- `models.py` 定义子弹类型、石头剪刀布选项、玩家状态、弹药状态、回合上下文、事件和最终结果。
- `engine.py` 负责决定先手、验证动作、消耗弹药、结算闪避/伤害、切换回合和判定胜负。
- `strategies.py` 用 `Strategy` 协议抽象玩家策略，并提供概率驱动的 `RandomStrategy`。

### 4.2 `webapp/`

`webapp/` 将游戏核心包装为可交互的 HTTP 应用：

- `app.py` 创建 FastAPI 应用，挂载页面、静态资源和 REST API。
- `game_service.py` 管理人机对局状态机，并执行石头剪刀布、攻击和闪避动作。
- `schemas.py` 使用 Pydantic 定义持久化会话和公开 API 数据。
- `store.py` 提供会话读取、保存、过期清理和 Redis 连接关闭逻辑。
- `static/` 包含菜单页、Bullet & Dodge 页面和两个 Canvas 射击演示。

### 4.3 `kata-typing/`

这是一个相对独立的浏览器小游戏，由自己的 HTML、CSS 和 JavaScript 构成。FastAPI 将该目录挂载到 `/kana`。

### 4.4 `resources/`

资源目录包含：

- 俯视角和横版演示使用的图片。
- Sailor Moon 相关背景、角色、敌人和动作素材。
- 枪械、装填等音效。

该目录由 FastAPI 通过 `/resources` 暴露，并在 Electron 打包时复制到应用资源目录。

## 5. Bullet & Dodge 规则

默认配置如下：

| 配置 | 默认值 |
| --- | ---: |
| 初始生命值 | 3 |
| 初始闪避次数 | 5 |
| 初始实弹 | 3 |
| 初始空包弹 | 3 |
| 弹药总上限 | 6 |
| 实弹上限 | 3 |
| 空包弹上限 | 3 |

主要流程：

1. 双方通过石头剪刀布决定先手，平局时重新选择。
2. 攻击方在仍有对应弹药时选择实弹或空包弹。
3. 防守方在仍有闪避次数时决定是否闪避。
4. 未闪避的实弹造成 1 点伤害；空包弹不造成伤害。
5. 成功闪避会消耗一次闪避；若躲过实弹，防守方尝试回收一发实弹，但不能突破弹药上限。
6. 一方生命值归零时另一方获胜；双方弹药耗尽且无人死亡时为平局。

随机 AI 默认具有：

- 65% 的实弹偏好概率。
- 35% 的闪避概率。

CLI 支持指定随机种子、仅输出胜者，以及批量模拟多局游戏并统计先手胜率。

## 6. Web 状态机与 API

Web 对局包含四个阶段：

| 阶段 | 含义 |
| --- | --- |
| `awaiting_rps` | 等待玩家选择石头、剪刀或布 |
| `awaiting_human_bullet` | 玩家是攻击方，等待选择子弹 |
| `awaiting_human_dodge` | AI 是攻击方，等待玩家决定是否闪避 |
| `finished` | 对局结束 |

API：

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `POST` | `/api/game/new` | 创建新对局 |
| `GET` | `/api/game/{game_id}/state` | 获取当前对局状态 |
| `POST` | `/api/game/{game_id}/rps` | 提交石头剪刀布选择 |
| `POST` | `/api/game/{game_id}/action` | 提交子弹选择或闪避选择 |

服务端只向玩家公开对手的生命值、闪避次数和弹药总数，不公开对手的实弹/空包弹构成。状态响应最多返回最近 20 条事件。

## 7. 会话存储

存储后端由 `STORE_BACKEND` 环境变量控制：

- 默认值为 `memory`，使用进程内字典保存会话。
- 设置为 `redis` 时，使用 `REDIS_URL` 连接 Redis。

会话默认存活 3600 秒。内存后端最多保存 2048 个会话，并在读操作时清理过期数据。

需要注意：

- 内存后端不适合多进程部署，进程重启后数据会丢失。
- Redis 读写异常当前会被捕获；读取失败表现为会话不存在，写入失败不会向调用方报错。

## 8. 浏览器游戏

### 8.1 Bullet & Dodge

`webapp/static/app.js` 负责调用游戏 API、渲染双方状态、控制当前阶段可用动作并展示事件日志。该玩法依赖 FastAPI 后端。

### 8.2 Side Scroller Demo

横版射击演示主要实现在 `webapp/static/sidescroller.js`。它使用 Canvas 绘制并处理本地输入、游戏循环、角色移动、射击和场景交互，不依赖游戏 API。

### 8.3 Top-down Tactical Shooter

俯视角演示主要实现在 `webapp/static/topdown.js`，包含视野、听觉、掩体、射击、地图和小地图等机制。

当前工作区版本还包含尚未提交的增强：

- 游戏画面由 2 倍缩放调整为 3 倍缩放。
- 支持从本地导入玩家角色贴图。
- 可配置精灵图行列、偏移、帧尺寸、缩放和动画帧率。
- 贴图和配置保存在浏览器 `localStorage` 中。

### 8.4 Kana Typing

假名打字游戏位于独立目录 `kata-typing/`，通过静态页面直接运行，同时被统一接入 Game Hub。

## 9. 运行方式

### 9.1 运行 Python CLI

```bash
python main.py
python main.py --seed 42
python main.py --simulate 1000
python main.py --quiet
```

### 9.2 运行 Web 应用

最简方式：

```bash
python -m pip install -r requirements.txt
python -m uvicorn webapp.app:app --reload --port 8000
```

也可以使用：

```bash
./start.sh
```

或使用会自动安装依赖、检查 Redis 并启动 Uvicorn 的开发脚本：

```bash
./scripts/run_web.sh
```

服务启动后访问：

```text
http://127.0.0.1:8000/
```

若需要 Redis 存储，应设置：

```bash
export STORE_BACKEND=redis
export REDIS_URL=redis://127.0.0.1:6379/0
```

### 9.3 运行 Electron

```bash
npm install
npm start
```

Electron 默认使用内存会话存储。可通过 `GAME_PYTHON` 指定 Python 可执行文件。

### 9.4 构建 macOS 应用

```bash
npm run dist:mac
npm run dmg:mac
```

`dist:mac` 生成未打包目录，`dmg:mac` 生成 DMG。当前打包配置会包含 Electron 主进程、Web 应用、游戏资源、Kana Typing 和 Python 依赖清单。

## 10. 当前工程状态

### 已具备

- 可复用的回合制游戏领域模型和引擎。
- 可重复随机结果的 CLI 与批量模拟能力。
- FastAPI 游戏大厅和 Bullet & Dodge API。
- 内存/Redis 两种会话后端。
- 三个浏览器游戏入口和一个独立打字游戏。
- Electron 本地桌面启动与 macOS 打包配置。
- 较丰富的图片、角色动画和音效素材。

### 尚缺失或需要关注

- 仓库中没有 `tests/`，也没有已配置的自动化测试命令。
- 没有统一的根目录 README，开发与运行信息分散在脚本和配置中。
- Python 和 JavaScript 依赖未锁定到完整的确定版本。
- Electron 构建会携带 Python 源码和依赖清单，但不会自动提供独立 Python 运行时或预安装 Python 包。
- Redis 异常处理偏静默，故障时难以区分“会话不存在”和“存储不可用”。
- `game/engine.py` 与 `webapp/game_service.py` 都实现了部分回合结算规则，后续修改规则时需要保持两处一致。
- 工作区包含 Python 缓存、Redis 快照、IDE 配置、未跟踪的 Electron 文件及尚未提交的俯视角游戏改动，需要在提交前明确纳入范围。

## 11. 建议的后续方向

以下内容仅作为后续维护参考，不属于当前实现：

1. 为游戏引擎、Web 状态机和 API 增加确定性自动化测试。
2. 让 CLI 与 Web 共用同一套回合结算服务，减少规则重复。
3. 明确 Redis 故障策略，并补充日志和可观测性。
4. 补充根目录 README、环境要求和 Electron 发布说明。
5. 整理 `.gitignore` 与静态资源来源，避免运行产物进入版本库。
