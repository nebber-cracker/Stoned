# CHMSU HireMe — MySQL / MariaDB Setup Guide (Local & Hostinger)

The backend (`hireme-api/`) supports **MySQL 8.0+**, **MariaDB 10.6+**, **PostgreSQL** (`pdo_pgsql` is kept installed during the transition), and **SQLite `:memory:`** (for automated PHPUnit tests).

---

## 1. Local MySQL Setup

1. **Enable `pdo_mysql` in PHP 8.3**
   - Open your active `php.ini` (find it with `php --ini`).
   - Uncomment:
     ```ini
     extension=pdo_mysql
     ```
   - Verify with:
     ```powershell
     php -m | Select-String pdo_mysql
     ```
2. **Create a fresh MySQL / MariaDB database**
   - Use **MySQL 8.0.1+** or **MariaDB 10.6+** with `utf8mb4` / `utf8mb4_unicode_ci`:
     ```sql
     CREATE DATABASE hireme CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
     ```
3. **Update `hireme-api/.env`** (see `hireme-api/.env.example`):
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=hireme
   DB_USERNAME=root
   DB_PASSWORD=your_password
   DB_CHARSET=utf8mb4
   DB_COLLATION=utf8mb4_unicode_ci
   ```
   > Use `DB_CONNECTION=mariadb` if connecting specifically to MariaDB (both `mysql` and `mariadb` drivers are handled in all migrations).
4. **Run a fresh migration**
   ```powershell
   cd hireme-api
   php artisan migrate:fresh --force
   ```
   > Running the migrations on a fresh database creates all 42 active tables and automatically provisions the default admin account, CIER account, `skills_dictionary`, `peo_definitions`, default evaluation templates, and sample BSIT graduates with portraits. **Change the default seeded account passwords immediately after first login.**
5. **Verify database health**
   - Start Laravel (`php artisan serve --port=8000`) and open `http://127.0.0.1:8000/` (should report `Connected to MySQL successfully` or `Connected to MariaDB successfully`).
   - In `local` env, `http://127.0.0.1:8000/debug-db` lists the active driver and all tables.

---

## 2. Hostinger Deployment Notes

### Requirements
- **PHP**: 8.3 with `pdo_mysql`, `mbstring`, `openssl`, `gd`, `intl`, `zip`, `bcmath`, `fileinfo`
- **Database**: **MySQL 8.0+** or **MariaDB 10.6+** (required for `stored_files.path VARCHAR(500) UNIQUE` under `utf8mb4`, JSON queries such as `data->company_id`, and `SKIP LOCKED` if using the database queue driver)
- **`max_allowed_packet`**: Set/confirm **`>= 32M`** on MySQL/MariaDB. Uploads up to 15 MB are base64-encoded (~20 MB) inside `stored_files.contents_base64` (`LONGTEXT`).

### Shared Hosting (hPanel — Apache / LiteSpeed)
Hostinger shared hosting does **not** run Docker, Nginx, or Supervisor:
1. Create a MySQL database & user in **hPanel → Databases → Management**.
2. Upload `hireme-api/` outside `public_html/` (recommended) and expose `hireme-api/public/` as the API document root (or symlink/route `/api` and `/storage` to Laravel's `public/index.php`).
3. Set `.env` in `hireme-api/`:
   ```env
   APP_ENV=production
   APP_DEBUG=false
   APP_URL=https://your-domain.com
   APP_TIMEZONE=Asia/Manila

   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=uXXXXXXXX_hireme
   DB_USERNAME=uXXXXXXXX_user
   DB_PASSWORD=your_strong_password
   DB_CHARSET=utf8mb4
   DB_COLLATION=utf8mb4_unicode_ci

   # Shared hosting has no persistent Supervisor queue worker:
   QUEUE_CONNECTION=sync
   CACHE_STORE=file
   SESSION_DRIVER=cookie
   ```
4. Install dependencies and migrate (via SSH):
   ```bash
   cd hireme-api
   composer install --no-dev --optimize-autoloader
   php artisan key:generate --force
   php artisan storage:link
   php artisan migrate --force
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```
5. **Scheduled tasks / Cron**: Configure in **hPanel → Advanced → Cron Jobs**:
   - Every minute (if CLI cron is enabled):
     `cd /home/USER/hireme-api && php artisan schedule:run >> /dev/null 2>&1`
   - Or trigger the webhook every 15 minutes using `CRON_SECRET`:
     `GET https://your-domain.com/api/system/cron/absences?token=YOUR_CRON_SECRET`
6. **Frontend (`dist/`)**:
   - Run `npm install && npm run build` at the repository root.
   - Vite strips `http://localhost:8000` during build, so production calls relative `/api/*` and `/storage/*`.
   - Deploy `dist/` to the **same domain** (recommended — no CORS issues) with Apache `.htaccess` forwarding `/api/*` and `/storage/*` to Laravel. If hosting the frontend on a different domain/subdomain, add that origin to `hireme-api/config/cors.php` and update `SANCTUM_STATEFUL_DOMAINS` / `LOGIN_APP_URL`.
7. **OAuth & Mail**:
   - Set `MAIL_*` SMTP credentials and `GOOGLE_REDIRECT_URI` / `LINKEDIN_REDIRECT_URI` to the Hostinger domain.

### VPS Hosting (Docker)
- Both root `Dockerfile` and `hireme-api/Dockerfile` now install `pdo_mysql` **and** keep `pdo_pgsql` + `pgsql` installed for transition/rollback compatibility.
- Set `DB_CONNECTION=mysql` and `DB_PORT=3306` in container environment variables.

---

## 3. Keeping PostgreSQL During Transition
- `render.yaml` and your local `hireme-api/.env` were intentionally left on PostgreSQL so the existing deployment keeps working during transition.
- Both `pdo_mysql` and `pdo_pgsql` remain installed in the Dockerfiles.
- All modified migrations and controller queries work identically on **MySQL**, **MariaDB**, **PostgreSQL**, and **SQLite `:memory:`**.
