# Quick Start Guide

Taking over the project? Start with [HANDOVER.md](./HANDOVER.md). It has the same set-up in more detail, with the expected result of every step.

## Get Started

You need Node.js 22 and an empty local database server (MariaDB 10.6 or MySQL).

### 1. Clone the Project and Install Dependencies

```bash
git clone https://github.com/qirenwang/Refactoring.git
cd Refactoring
npm ci
```

### 2. Configure Environment Variables

Copy the environment variable template and edit it:

```bash
cp docs/env.template.txt .env
```

Edit the `.env` file and set the following items:

```bash
# Database on your own computer
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=sweetlab_local
DB_PASS=your_local_password
DB_NAME=sweetl23_partner_demo

# Two different random values
SESSION_SECRET=your_random_secret
ACCOUNT_RECOVERY_ENCRYPTION_KEY=another_random_secret
```

> Tip: `docs/env.template.txt` explains every variable. Do not put the production database in `.env`.

### 3. Create the Database

```bash
npm run init-db
```

It prints `Done: 40 tables, 25 polymers, 8 data-source types.` and refuses to touch a database that already has tables.

### 4. Start the Development Server

```bash
npm run dev
```

On successful startup, you will see:

```
Database connected successfully
Server running on port 3001
Environment: development
Local access: http://localhost:3001
Network access: http://192.168.x.x:3001
```

### 5. Access the Application

Open your browser and navigate to: `http://localhost:3001`. Create the first account on `/signup`.

---

## Common Development Tasks

| Task | Action |
|------|--------|
| Modify page styles | Edit `public/css/mp_style.css` |
| Modify frontend interaction logic | Edit the corresponding JS file in `public/js/` |
| Modify page templates | Edit the corresponding `.ejs` file in `views/` |
| Add/modify API endpoints | Edit `routes/api.js` |
| Modify authentication logic | Edit `routes/auth.js` or `middleware/auth.js` |
| Add new page routes | Edit `routes/pages.js` and create the corresponding `.ejs` file |
| Modify database configuration | Edit `config/database.js` |
| Modify email service | Edit `services/emailService.js` |

---

## Project Structure Quick Reference

```
Key files:
├── app.js                 ← Application entry point
├── config/database.js     ← Database connection config
├── config/session.js      ← Session configuration
├── middleware/auth.js      ← Authentication middleware
├── routes/
│   ├── api.js             ← API endpoints (data save/query)
│   ├── auth.js            ← Authentication (login/signup/password reset)
│   └── pages.js           ← Page routes (EJS rendering)
├── services/
│   └── emailService.js    ← Email sending service
├── views/                 ← EJS page templates
│   ├── data_forms/        ← 6-step data entry forms
│   └── partials/          ← Shared template partials (header/sidebar/footer)
├── public/
│   ├── css/               ← Stylesheets
│   └── js/                ← Frontend scripts
└── docs/                  ← Project documentation
```

---

## NPM Scripts

```bash
npm run dev        # Development mode (nodemon hot reload)
npm start          # Production mode
npm run init-db    # Create the tables and reference lists in an empty database
npm test           # Run the tests (no database needed)
```

---

## Docker Quick Start

`docker-compose.yml` is for a Linux host: it uses host networking and mounts your working copy, including `node_modules`. Production does not use it (manual §9.1), and local development does not need it.

```bash
# Build and start
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

---

## FAQ

### Q: Database connection failed?
A: Check that the local database server is running and that the `DB_*` values in `.env` are correct (`DB_PASS` must not be empty). Try a manual connection test:
```bash
mysql -h 127.0.0.1 -P 3306 -u sweetlab_local -p sweetl23_partner_demo
```
If it says "Access denied" for an account created with host `'%'`, create the account with host `'localhost'` instead (HANDOVER.md, A3).

### Q: Port already in use?
A: Change the `PORT` value in `.env` to another port (e.g., 3002). The default is 3001 to avoid conflicts with the Docker container.

### Q: Canvas errors?
A: Ensure the project uses `@napi-rs/canvas` rather than `canvas`. In Docker environments, system dependencies like `libcairo2-dev` are required (already included in the Dockerfile).

### Q: Page styles not updating after changes?
A: View caching is disabled in development mode. If you still see cached content, clear your browser cache or use a hard refresh (Ctrl+Shift+R / Cmd+Shift+R).

### Q: Email sending fails?
A: The app runs without mail settings; only password-reset and contact-form mail is not sent. To send mail, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` in `.env`.

---

Full documentation: [Handover](./HANDOVER.md) | [Developer Manual (English)](./DEVELOPER_MANUAL_EN.md) | [开发者手册 (中文，已过时)](./DEVELOPER_MANUAL.md)

---

*Last updated: 2026-12-15*
