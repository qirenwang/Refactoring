# 快速入门指南

接手项目请先看 [HANDOVER.md](./HANDOVER.md)：搭建步骤相同，但更详细，每一步都写了预期结果。

## 快速开始

需要 Node.js 22，以及一个空的本机数据库（MariaDB 10.6 或 MySQL）。

### 1. 克隆项目并安装依赖

```bash
git clone https://github.com/qirenwang/Refactoring.git
cd Refactoring
npm ci
```

### 2. 配置环境变量

复制环境变量模板并编辑：

```bash
cp docs/env.template.txt .env
```

编辑 `.env` 文件，填写以下几项：

```bash
# 本机数据库
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=sweetlab_local
DB_PASS=your_local_password
DB_NAME=sweetl23_partner_demo

# 两个不同的随机值
SESSION_SECRET=your_random_secret
ACCOUNT_RECOVERY_ENCRYPTION_KEY=another_random_secret
```

> 提示：每个变量的说明见 `docs/env.template.txt`。不要把生产数据库写进 `.env`。

### 3. 建库

```bash
npm run init-db
```

成功时会打印 `Done: 40 tables, 25 polymers, 8 data-source types.`。如果数据库里已经有表，它会拒绝执行，不做任何改动。

### 4. 启动开发服务器

```bash
npm run dev
```

服务器启动后会显示：

```
Database connected successfully
Server running on port 3001
Environment: development
Local access: http://localhost:3001
Network access: http://192.168.x.x:3001
```

### 5. 访问应用

打开浏览器访问：`http://localhost:3001`，在 `/signup` 注册第一个账号。

---

## 常用开发任务

| 任务 | 操作 |
|------|------|
| 修改页面样式 | 编辑 `public/css/mp_style.css` |
| 修改前端交互逻辑 | 编辑 `public/js/` 下对应的 JS 文件 |
| 修改页面模板 | 编辑 `views/` 下对应的 `.ejs` 文件 |
| 添加/修改 API 接口 | 编辑 `routes/api.js` |
| 修改认证逻辑 | 编辑 `routes/auth.js` 或 `middleware/auth.js` |
| 添加新页面路由 | 编辑 `routes/pages.js` 并创建对应 `.ejs` 文件 |
| 修改数据库配置 | 编辑 `config/database.js` |
| 修改邮件服务 | 编辑 `services/emailService.js` |

---

## 项目结构速查

```
核心文件:
├── app.js                 ← 应用主入口
├── config/database.js     ← 数据库连接配置
├── config/session.js      ← Session 配置
├── middleware/auth.js      ← 认证中间件
├── routes/
│   ├── api.js             ← API 接口 (数据保存/查询)
│   ├── auth.js            ← 认证 (登录/注册/密码重置)
│   └── pages.js           ← 页面路由 (渲染 EJS)
├── services/
│   └── emailService.js    ← 邮件发送服务
├── views/                 ← EJS 页面模板
│   ├── data_forms/        ← 6步数据录入表单
│   └── partials/          ← 公共模板片段 (header/sidebar/footer)
├── public/
│   ├── css/               ← 样式文件
│   └── js/                ← 前端脚本
└── docs/                  ← 项目文档
```

---

## NPM 脚本

```bash
npm run dev        # 开发模式 (nodemon 热重载)
npm start          # 生产模式
npm run init-db    # 在空数据库里建表并写入参考数据
npm test           # 运行测试（不需要数据库）
```

---

## Docker 快速启动

`docker-compose.yml` 只适用于 Linux 主机：它使用 host 网络，并挂载整个工作目录（包括 `node_modules`）。生产环境不用它（见英文手册 §9.1），本机开发也不需要它。

```bash
# 构建并启动
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止
docker-compose down
```

---

## 常见问题

### Q: 数据库连接失败？
A: 检查本机数据库是否已启动，以及 `.env` 中的 `DB_*` 是否正确（`DB_PASS` 不能为空）。可尝试手动连接测试：
```bash
mysql -h 127.0.0.1 -P 3306 -u sweetlab_local -p sweetl23_partner_demo
```
如果用 `'%'` 创建的账号提示 "Access denied"，请改用 `'localhost'` 创建（见 HANDOVER.md 的 A3）。

### Q: 端口被占用？
A: 修改 `.env` 中的 `PORT` 为其他端口（如 3002）。默认使用 3001 以避免与 Docker 容器冲突。

### Q: Canvas 报错？
A: 确保使用 `@napi-rs/canvas` 而非 `canvas`。Docker 环境中需要安装 `libcairo2-dev` 等系统依赖（Dockerfile 已包含）。

### Q: 启动后页面样式不更新？
A: 开发模式下已禁用视图缓存。如果仍有缓存，请清除浏览器缓存或使用强制刷新 (Ctrl+Shift+R)。

### Q: 邮件发送失败？
A: 不配置邮件也能运行，只是找回密码和联系表单的邮件发不出去。需要发邮件时，在 `.env` 中填写 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`。

---

详细文档请参阅：[交接文档 (英文)](./HANDOVER.md) | [Developer Manual (English)](./DEVELOPER_MANUAL_EN.md) | [开发者手册 (中文，已过时)](./DEVELOPER_MANUAL.md)

---

*文档最后更新: 2026-12-15*
