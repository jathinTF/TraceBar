# TraceBar Next.js

## Run app

```bash
npm run dev
```

## Run on another Windows laptop (no Node.js / PostgreSQL installed)

1. On your development PC (with internet), run once:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\prepare-portable-package.ps1
```

2. Copy the **entire project folder** to the other laptop (USB, zip, network share). The folder must include `runtime\` (Node + PostgreSQL) and a production build (`.next\`, especially `.next\standalone\` and `.next\standalone\.next\node_modules` after `npm run build`).

   Production builds use **`next build --webpack`** so packages like `pg` are included for login/API on the target PC.

3. On the target laptop, double-click **`Start-TraceBar.bat`**.

   - If the folder includes **`runtime\postgres`** (from `prepare-portable-package.ps1`), the batch file **starts bundled PostgreSQL automatically** on port **54329** (no system install needed).
   - To use your own PostgreSQL instead, set `USE_BUNDLED_POSTGRES=0` in `.env.local` and use port **5432** with your credentials.
   - First-time bundled DB login: **admin@tracebar.com** / **Admin@123**
   - Opens **http://localhost:3000** in the browser

4. To stop the bundled database only: **`Stop-TraceBar.bat`**

No system-wide install of Node.js is required on the target machine when using the portable folder.

## PostgreSQL user table setup

1. Copy `.env.example` to `.env.local` and update values if needed.
2. Create your database if it does not exist yet:

```bash
createdb -h localhost -p 5432 -U postgres tracebar_db
```

3. Run the schema script:

```bash
psql -h localhost -p 5432 -U postgres -d tracebar_db -f database/init.sql
```

4. If you use **Products** (masters), run once:

```bash
npm run db:products
```

This creates the `users` table with:
- UUID primary key
- unique email
- password hash field
- role and status fields
- created/updated timestamps with auto-update trigger
