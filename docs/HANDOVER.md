# Project handover

For the person taking over the MicroPlastics Data Entry System, and for the AI assistant helping them. Written 2026-12-15.

The system is a web application (Node.js, Express, EJS, MariaDB) in which researchers record microplastics samples: where and when each was taken, what was in it, and which data source it comes from. The live site is https://entry.sweet-lab.org.

| You want to | Go to |
|---|---|
| start now | [The prompt](#the-prompt) |
| set up your own computer | [Part A](#part-a-set-up-your-own-computer) |
| know what the previous maintainer still has to give you | [Part B](#part-b-what-you-need-from-the-previous-maintainer) |
| change the live site | [Part C](#part-c-the-live-site) |
| see what is unfinished | [Part D](#part-d-unfinished-work) |
| understand the code and the database | [DEVELOPER_MANUAL_EN.md](DEVELOPER_MANUAL_EN.md) |

## The prompt

Open your AI coding assistant (Claude Code, Cursor, Codex or similar) in an empty folder and paste this:

```text
I am taking over a web project, the MicroPlastics Data Entry System (Node.js, Express, MariaDB).
Set it up from scratch on this computer, get it running, then help me take over the work.

Repository: https://github.com/qirenwang/Refactoring (branch main)

1. Find out my operating system and which tools I already have (Git, Node.js, a database server, Docker).
   Tell me what is missing and ask before you install anything.
2. Clone the repository. Read docs/HANDOVER.md completely, then sections 2, 3, 9 and 12 of
   docs/DEVELOPER_MANUAL_EN.md.
3. Follow Part A of HANDOVER.md step by step. Compare every step with the result the document gives.
   If it differs, stop and find the cause before going on.
4. When the site runs, let me create my account in the browser myself (I have to type a verification code).
   Then guide me through entering one test sample and check that it appears on the map.
5. Finish with a summary: what you installed, what you changed, where the passwords are stored, how to start
   and stop everything, and what is still open.

Rules:
- Use only the database on this computer. Do not connect to, deploy to or change the live site
  (entry.sweet-lab.org) or its database until I write "release to the live site".
- Put passwords and keys only in .env. Never commit them or send them anywhere: the repository is public.
- If you need an account or password you do not have, ask me. Do not guess. Part A needs none.
```

## Rules for the AI assistant

1. Before any command that touches a database, check that `DB_HOST` in `.env` is `127.0.0.1`.
2. The live site, its server and its database are in daily use. Leave them alone until the person tells you, in the current conversation, to release to the live site. Then follow Part C.
3. Passwords and keys go only into `.env` and `.env.production`. Both are git-ignored. Stage files by name, not with `git add -A`.
4. The person types the verification code on the sign-up and log-in pages.
5. If a document and the code disagree, the code is right. Tell the person.

---

## Part A. Set up your own computer

Everything runs locally: the application, the database and the test data. You need no account or password from anyone.

Tested on 2026-12-15 on macOS with Node.js 22.17, MariaDB 10.6.28 and MySQL 9.4.0, including a run with the table-name rules that Windows uses. Docker and a real Windows computer were not tested. They only change how the database is installed (A1 and A3).

### A1. Install the tools

| Tool | Version |
|---|---|
| Git | any recent version |
| Node.js | 22 LTS (newer versions were not tested) |
| Database server | MariaDB 10.6, which the live site uses, or MySQL (9.4 was tested) |

Choose one way to get the database:

| Your computer | Database |
|---|---|
| Any system with Docker | `docker run -d --name sweetlab-db -p 127.0.0.1:3306:3306 -v sweetlab-db:/var/lib/mysql -e MARIADB_ROOT_PASSWORD=<root password> mariadb:10.6` |
| macOS without Docker | `brew install mariadb@10.6`, then `brew services start mariadb@10.6`. Homebrew stops offering this version on 2027-06-01 |
| Windows without Docker | MySQL Community Server from https://dev.mysql.com/downloads/mysql/. MariaDB no longer offers 10.6 on its download page |

The application itself does not need Docker. The `docker-compose.yml` in the repository is not part of this set-up.

### A2. Get the code

```bash
git clone https://github.com/qirenwang/Refactoring.git
cd Refactoring
npm ci
```

### A3. Create a database account

Run this as the root user of your database, with a password you make up:

```sql
CREATE USER 'sweetlab_local'@'localhost' IDENTIFIED BY '<password>';
GRANT ALL PRIVILEGES ON sweetl23_partner_demo.* TO 'sweetlab_local'@'localhost';
```

With Docker, write `'%'` instead of `'localhost'` in both lines, because the connection comes from outside the container. Without Docker, keep `'localhost'`: a standard MariaDB installation has an anonymous account that makes a `'%'` account fail with "Access denied".

### A4. Create `.env`

Copy `docs/env.template.txt` to `.env` in the project folder and fill in:

| Variable | Value |
|---|---|
| `DB_PASS` | the password from A3 (it must not be empty) |
| `DB_PORT` | only if your database does not use 3306 |
| `SESSION_SECRET` | a random value from the command below |
| `ACCOUNT_RECOVERY_ENCRYPTION_KEY` | a second random value |

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Leave the mail settings empty for now.

### A5. Create the tables

```bash
npm run init-db
```

Expected:

```text
Done: 40 tables, 25 polymers, 8 data-source types.
There are no user accounts yet. Start the app (npm run dev) and create one on /signup.
```

This creates the current structure and fills the reference lists. Do not run the files in `db/` afterwards; they are upgrades for older databases and are already included. The command refuses to touch a database that already has tables.

### A6. Run the tests

```bash
npm test
```

Expected: 271 tests, 271 pass, 0 fail.

### A7. Start the application

```bash
npm run dev
```

Expected in the output: `Database connected successfully` and `Server running on port 3001`. `Email transporter verification failed` is normal while the mail settings are empty.

| Open | Expected |
|---|---|
| http://localhost:3001/api/health | `"success":true` |
| http://localhost:3001/api/references | 25 `polymers` and 8 `dataSourceTypes` |
| http://localhost:3001/home | a map without markers, and "No data available" below it |

The pages load the map library, jQuery and the map tiles from public servers, so the browser needs internet access.

### A8. Create an account and enter a sample

The person does this part.

1. Open http://localhost:3001/signup, fill in the form and type the verification code.
2. Open **Enter and Edit Data**, then **Interactive Form Entry**. The form has six steps. In step 1, give the location coordinates, otherwise it cannot appear on the map. Step 2 requires a data source.
3. Save, then open http://localhost:3001/home. The sample is on the map.

### A9. Optional: mail and real data

- **Mail** (password reset and contact form): fill in the `SMTP_*` values of a mail account you control and restart. `Email transporter is ready to send emails` means it works. Gmail needs an app password.
- **Real data**: load a backup from the previous maintainer into an empty database instead of doing A5 (manual §10.1; on MySQL first apply the small edit in §3.4). Then run the files in `db/` that are newer than the backup, in the order of manual §6.2. Backups contain personal data. Keep them in `db/backups/`, which is git-ignored, and never commit them.

### A10. Stop

Press Ctrl+C in the terminal that runs the application. Stop the database with `docker stop sweetlab-db`, `brew services stop mariadb@10.6`, or the Windows Services panel.

---

## Part B. What you need from the previous maintainer

Part A works without any of this. None of it is in the repository, because the repository is public. Ask for it in private.

| Item | Needed for |
|---|---|
| Write access to the GitHub repository, or ownership of it | pushing changes |
| cPanel and WHM logins for the InMotion server | server terminal, firewall, Remote MySQL, phpMyAdmin |
| Your SSH key on the server, and your IP address in the firewall's allow list | copying files to the server |
| Production database user and password, and your IP address under cPanel → Remote MySQL | backups and migrations |
| A copy of `/app/.env` from the container `myapp-container` | the live settings, including the mail account |
| The database backups in `db/backups/` | two of them are the only copies of the samples removed on 2026-08-18 and 2026-11-07 |
| `SweetLab_Microplastics_Bulk_Upload_Template_7_30_26.xlsx` | bulk upload (Part D) |
| The folder `.claude/cross-check-20261105/deploy/` | the scripts used for the November release: compare, deploy, roll back |
| Contact details of the project lead and the people who enter data | decisions, and announcing maintenance |

Once you have access, change the passwords the previous maintainer knew: cPanel, WHM, production database and mail account. The last two are also in the container's `.env`, so update that file at the same time.

---

## Part C. The live site

Manual §9 describes the server, the deploy commands and the firewall. Read it before your first release.

### State on 2026-12-20

- The live site runs the code of commit `1062e3a` (pull request #6), released on 2026-12-20.
- Its database has every migration in `db/`, up to `20261219_add_soil_texture_method.sql`.
- Nothing is waiting to be released.
- `scripts/export-database.js` was added to `main` after that release. It runs on your own computer and the application never loads it, so it was not copied to the server. The container has no such file, and its `package.json` lacks the one test file the script added to the `test` line.

### Production settings

`.env` always describes your own computer. For a release, create `.env.production` next to it with the five `DB_*` values of the production database, and name it on the command line when a step needs it:

```bash
node --env-file=.env.production scripts/backup-database.js
```

Never start the application with it. A local copy connected to the production database takes password-reset jobs of real users, who then get a link to `localhost` or no mail at all.

### The last release (2026-12-20), as the pattern for the next one

Two changes went live together on 2026-12-20, because both change `routes/api.js` and `public/js/form-handler.js`:

- the access date of a data source became optional for unpublished sources (types 5 to 8);
- the soil texture fields in step 4 of the entry form were repaired: both dropdowns list their options when the step opens, the Soil Texture Method is stored, and Edit My Data shows the stored class and method.

These were the steps. A release that changes the database follows the same order.

The database comes first. The new code on the old database fails to save a type 5 to 8 source that has an access date, and it cannot store the Soil Texture Method. The old code works on the new database.

1. Back up, and check that the new file in `db/backups/` ends with `SET FOREIGN_KEY_CHECKS=1;`.

   ```bash
   node --env-file=.env.production scripts/backup-database.js
   ```

2. Run the two migrations, in this order.

   ```bash
   node --env-file=.env.production scripts/update-database.js db/20261117_relax_date_accessed_for_unpublished.sql
   ```

   ```bash
   node --env-file=.env.production scripts/update-database.js db/20261219_add_soil_texture_method.sql
   ```

   Each command must end with "Migration completed successfully." The second one rebuilds one small table, and saves wait for less than a second while it runs, so pick a quiet moment. If a command reports a failure, run it again; both files are safe to repeat.

3. In phpMyAdmin, select the production database and check both changes. First the access-date rule:

   ```sql
   SELECT CHECK_CLAUSE FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'chk_date_accessed';
   ```

   Expected:

   ```text
   `source_type_id` = 4 and `date_accessed` is not null or `source_type_id` in (5,6,7,8) or `source_type_id` in (1,2,3) and `date_accessed` is null
   ```

   Then the new column:

   ```sql
   SHOW COLUMNS FROM SampleDetails LIKE 'Method_SoilTexture_Num';
   ```

   Expected: one row, with Type `int(11)` and Null `YES`.

   And its foreign key:

   ```sql
   SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'SampleDetails' AND CONSTRAINT_NAME = 'FK_Sample_SoilTextureMethod' AND CONSTRAINT_TYPE = 'FOREIGN KEY';
   ```

   Expected: one row. If there is none, run the second migration again.

4. Copy the changed files to the server and into the container, as in manual §9.2. In this release: `routes/api.js`, `public/js/publication-form-utils.js`, `public/js/form-handler.js` and `views/data_forms/formpage2.ejs`, plus `package.json` (only its test list had changed; it was copied so that the container stays identical to the repository).
5. Check `https://entry.sweet-lab.org/api/health`. Then reload the entry form without the browser cache and check both changes. Nothing has to be saved for this.
   - Step 2: choose the source type "Research or Laboratory Data" and check that "Date Accessed" is shown without the (*) mark.
   - Step 3: choose "In Terrestrial Soil". Step 4: answer Yes, and check that "Soil Texture Classification" and "Soil Texture Method" list their options before you click Continue.

   After the next real soil or sediment sample is saved, this query shows its class and method:

   ```sql
   SELECT SampleUniqueID, SoilTexture, Method_SoilTexture_Num FROM SampleDetails ORDER BY SampleUniqueID DESC LIMIT 5;
   ```

6. To undo, put the previous files back. For this release they are the versions of commit `cd47d6a` (`git show cd47d6a:<path>`), and the copies taken from the container are on the server in `~/deploy-backup-20261220`. The database changes can stay.
7. Record the release in manual §9.6 and update this page.

### Before the first release

- Compare the environment of the container with manual §9.5, including `NODE_ENV`. Report differences to the person. Do not fix them in the same step as a release.
- Open one SSH connection at a time. The firewall blocks an address that opens more than five within five minutes.
- Do not run older files from `db/` or `scripts/purge-data-entered-before.js` on production. The purge script deletes samples.

### Giving someone the data to read

`node --env-file=.env.production scripts/export-database.js` writes the sample data to an Excel workbook in `exports/`. It only reads, it leaves the account tables out, and it replaces user IDs with codes (manual §10.4). Send the file directly to the person who asked. Never commit it: the repository is public.

---

## Part D. Unfinished work

1. **Releases.** Nothing is pending (Part C).
2. **Bulk upload.** The File Upload page accepts a file and reports success, but nothing is read or saved (`POST /api/upload-file-data`). The template from July 2026 is older than the current form. Before anyone fills it in, these points need a decision:
   - the data source is optional in the template and uses the six old categories; the application requires one of eight types and more fields;
   - the template has the 20 old polymer codes; the application has 25, and `PETE` became `PET`;
   - the template has one date cell; the application stores year, month and day separately;
   - conductivity is in µS/cm in the template and in S/m in the application;
   - whole packages are counted separately in the template and together with the fragments in the application;
   - the template allows percentage totals from 99 to 101; the application allows 100 ± 0.1;
   - the template's own sample ID, counting method and sampler names have no field of their own in the application.
3. **ArcGIS link.** The project lead asked for a link to the ArcGIS analysis on the website. The address has not been provided.
4. **Known issues**: manual §12.
