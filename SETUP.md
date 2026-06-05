# Paid Media Dashboard — Setup Guide

## Stack
- **Next.js 14** (App Router) + TypeScript
- **PostgreSQL** via Prisma ORM
- **NextAuth.js** for per-client login
- **Railway** for hosting
- **Google Ads API** + **Microsoft Ads API** auto-sync

---

## Local Development

### 1. Install dependencies
```bash
cd paid-media-dashboard
npm install
```

### 2. Set up environment
```bash
cp .env.example .env.local
# Edit .env.local — add your DATABASE_URL, NEXTAUTH_SECRET
```

### 3. Push database schema
```bash
npm run db:push
```

### 4. Create your admin user
```bash
ADMIN_EMAIL=you@agency.com ADMIN_PASSWORD=yourpassword npx tsx scripts/seed-admin.ts
```

### 5. Start dev server
```bash
npm run dev
# Open http://localhost:3000
```

---

## Deploy to Railway

### 1. Create Railway project
1. Go to [railway.app](https://railway.app) → New Project
2. Deploy from GitHub repo (push this folder to GitHub first)
3. Add a **PostgreSQL** service to the project

### 2. Set environment variables in Railway
| Variable | Value |
|---|---|
| `DATABASE_URL` | Auto-provided by Railway Postgres |
| `NEXTAUTH_SECRET` | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | `https://your-app.up.railway.app` |
| `CRON_SECRET` | Any random string |

### 3. Run migrations on deploy
Railway runs `npm run build` which calls `prisma generate && next build`.
After first deploy, open Railway shell and run:
```bash
npx prisma migrate deploy
npx tsx scripts/seed-admin.ts
```

### 4. Set up auto-sync cron (Railway Cron Service)
Create a **Cron** service in Railway:
- **Schedule**: `0 6 * * *` (daily at 6am UTC)  
- **Command**: 
```bash
curl -X POST https://your-app.up.railway.app/api/sync/run \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: $CRON_SECRET" \
  -d '{}'
```

---

## Adding Clients

1. Log in at `/login` as admin
2. Go to `/admin`
3. **Clients tab** → Create client (name, URL slug, logo letters)
4. **API Credentials** → Select client → paste Google Ads + Microsoft Ads credentials
5. **Users tab** → Create a login for the client (assign to their client)
6. Click **Sync Now** on the dashboard, or wait for the daily cron

---

## Getting API Credentials

### Google Ads
1. Apply for a [developer token](https://developers.google.com/google-ads/api/docs/get-started/dev-token)
2. Create OAuth credentials at [console.cloud.google.com](https://console.cloud.google.com) → APIs → Credentials → OAuth 2.0 Client IDs
3. Use [Google OAuth Playground](https://developers.google.com/oauthplayground/) to generate a refresh token (scope: `https://www.googleapis.com/auth/adwords`)
4. Your **Customer ID** is the 10-digit number in Google Ads (no dashes)

### Microsoft Ads
1. Register an app at [apps.dev.microsoft.com](https://apps.dev.microsoft.com) or Azure AD
2. Request a [developer token](https://advertising.microsoft.com/account?#/manage/developer-token) 
3. Get a refresh token via OAuth2 (scope: `https://ads.microsoft.com/msads.manage offline_access`)
4. Your **Customer ID** and **Account ID** are in the Microsoft Ads UI under Account Settings
