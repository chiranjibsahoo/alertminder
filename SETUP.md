# AlertMinder — Complete Setup, Supabase, SMTP, Mobile APK & Vercel Guide

**Developed by E-Creation IT Solution**

---

## 1. Local Quick Start (Works Immediately Out-of-the-Box)

```bash
npm install
npm run dev
```

Open:
- **User Panel & Synced PWA Login:** `http://localhost:3000/login`
  - Default Synced User (Local Mode): `rajesh@alertminder.in` / `User@12345`
- **Separate Admin Control Center Login:** `http://localhost:3000/admin/login`
  - Default Admin (Local Mode): `admin@alertminder.in` / `Admin@12345`

> When `.env.local` is not yet configured with Supabase keys, AlertMinder automatically uses an encrypted-ready persistent local store (`data/alertminder-store.json`) so every module—Admin registration, email verification links, SMTP settings, device access blocking (`Desktop` vs `Mobile APK`), reports, error logs, and all 7 daily tools—works immediately.

---

## 2. Production Supabase Setup (`supabase/schema.sql`)

1. Create a free project on [Supabase](https://supabase.com/).
2. Open **SQL Editor -> New Query**, paste the entire contents of `supabase/schema.sql`, and click **Run**.
3. Copy `.env.local.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `APP_ENCRYPTION_SECRET` (32+ random characters)
   - `CRON_SECRET` (random secret token for Cron triggers)
4. **Create & Promote Your First Admin User in Supabase:**
   - In Supabase Dashboard -> **Authentication -> Users -> Add User**, create your admin account (e.g. `admin@yourdomain.com`) with **Auto Confirm User** checked.
   - Run this SQL in Supabase SQL Editor to promote your account to Admin:
     ```sql
     insert into public.profiles (
       id, full_name, email, role, is_active, email_verified, allow_desktop, allow_mobile, plan_status
     )
     select id, 'Super Admin', email, 'admin', true, true, true, true, 'pro'
     from auth.users
     where email = 'admin@yourdomain.com'
     on conflict (id) do update
     set role = 'admin', is_active = true, email_verified = true;
     ```

---

## 3. Configure Custom SMTP / Email Settings in Admin Panel

1. Sign in at `/admin/login`.
2. Open **System Settings -> Email & SMTP Settings** (`/admin/settings/email`).
3. Choose **Custom SMTP Server** (enter `smtp.gmail.com` + Port `587` + Gmail App Password, or your cPanel/Hostinger/Zoho/Brevo SMTP) OR **Brevo HTTP API**.
4. Click **Save Email Settings**, then enter your email in **Verify Connection — Send Live Test Email** and click **Send Test Email**.
5. Now whenever you register a user in `/admin/users`:
   - Step 1: User receives a **Verification Email**.
   - Step 2: Once the user clicks **Verify My Email Address**, the system automatically activates their account and sends them their **Synced Login ID, Password & Mobile APK Download Link**!

---

## 4. Mobile APK + PWA Files (`/admin/settings/app-downloads`)

- **Signed Android APK:** Available at `public/downloads/AlertMinder.apk` (served at `/downloads/AlertMinder.apk` with scannable QR code in `/admin/settings/app-downloads`).
- **Rebuild Android APK Anytime:**
  - Edit `android-app/res/values/strings.xml` (`default_server_url`) to your deployed Vercel domain (e.g. `https://alertminder.vercel.app`), or change the Server URL directly inside the APK's built-in **Set Cloud / Server URL** dialog.
  - Run:
    ```powershell
    powershell -ExecutionPolicy Bypass -File .\android-app\build-apk.ps1
    ```
- **PWA Package:** Available at `/downloads/AlertMinder-PWA-Package.zip` + live browser install via `/manifest.webmanifest` & `/sw.js`.

---

## 5. Deploy on Vercel + Free Exact-Time Alerts (`cron-job.org`)

1. Push this repository to GitHub and import into **Vercel**.
2. Add all environment variables from `.env.local.example` in **Vercel Project Settings -> Environment Variables**.
3. **Daily Bill Reminders (8:00 AM IST):** Automatically configured in `vercel.json` (`30 2 * * *` -> `/api/cron/daily-reminders`).
4. **Exact-Minute Custom Alerts (100% Free):**
   - Create a free account at [cron-job.org](https://cron-job.org/).
   - Add a Cronjob pointing to `https://your-vercel-domain.vercel.app/api/cron/custom-alerts` every **5 minutes** with Header:
     `Authorization: Bearer YOUR_CRON_SECRET`
