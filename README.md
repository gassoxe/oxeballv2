# ⬡ OXE BALL — Auth System

Complete authentication system for OXE BALL:
- Email registration with verification code
- Email login with password
- Google OAuth (real JWT)
- Referral system (+15 OXE per referral)
- JWT sessions
- Admin panel

---

## 📁 Folder Structure

```
oxeauth/
├── server.js            ← Main HTTP server (all routes)
├── package.json
├── Procfile             ← Railway/Render start command
├── .env.example         ← Copy to .env for local dev
├── .gitignore
│
├── lib/
│   ├── auth.js          ← JWT, password hashing, middleware
│   ├── db.js            ← Flat JSON file database
│   ├── email.js         ← Email sending (Resend or SMTP)
│   ├── google.js        ← Google token verification
│   └── referral.js      ← Referral codes and rewards
│
├── public/
│   ├── index.html       ← Auth UI (sign in / register)
│   ├── auth.js          ← Client-side auth logic
│   └── style.css        ← Styling
│
└── data/                ← Auto-created, stores all JSON data
    ├── users.json
    ├── refs.json
    ├── sessions.json
    ├── txlog.json
    └── config.json
```

---

## 🚀 Deploy to Railway

### Step 1 — Upload to GitHub
1. Create a new repository on github.com
2. Drag all files into the repo and commit

### Step 2 — Deploy on Railway
1. Go to railway.app → New Project → Deploy from GitHub
2. Select your repository
3. Railway detects Node.js and deploys automatically

### Step 3 — Set Environment Variables
In Railway → your project → Variables tab, add:

| Variable | Value | Required |
|----------|-------|----------|
| `JWT_SECRET` | 64-char random hex string | ✅ |
| `ADMIN_PASSWORD` | Your admin password | ✅ |
| `RESEND_API_KEY` | From resend.com | For real emails |
| `GOOGLE_CLIENT_ID` | From Google Cloud Console | For Google login |
| `APP_URL` | Your Railway URL | For referral links |
| `REFERRAL_REWARD_OXE` | `15` | Optional |

### Generate JWT_SECRET:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## 📧 Email Setup

### Option A — Resend (recommended, free 3000/month)
1. Sign up at resend.com
2. Create an API key
3. Set `RESEND_API_KEY` in Railway

### Option B — SMTP (Gmail)
1. Enable 2FA on your Gmail
2. Go to Google Account → Security → App Passwords
3. Generate a password for "Mail"
4. Set: `SMTP_USER`, `SMTP_PASS`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`

### Dev Mode (no email configured)
The 6-digit code appears in the server console AND is auto-filled in the UI.

---

## 🔑 Google OAuth Setup

1. Go to console.cloud.google.com
2. New Project → APIs & Services → Credentials
3. Create OAuth 2.0 Client ID → Web application
4. Add Authorized JavaScript Origins:
   - `https://your-railway-url.up.railway.app`
   - `http://localhost:3000`
5. Copy the Client ID → set as `GOOGLE_CLIENT_ID` in Railway

---

---

## 🧪 Local Development

```bash
# Install dependencies
npm install

# Copy env file
cp .env.example .env
# Edit .env with your values

# Start server
npm start
# → http://localhost:3000
```

---

## 🧪 Testing the API

```bash
# Register (send verification code)
curl -X POST http://localhost:3000/api/auth/send-code \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","username":"TestUser","password":"secret123"}'

# Verify code (get token)
curl -X POST http://localhost:3000/api/auth/verify-code \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","code":"123456"}'

# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"secret123"}'

# Get profile (replace TOKEN)
curl http://localhost:3000/api/me \
  -H "Authorization: Bearer TOKEN"

# Admin login
curl -X POST http://localhost:3000/api/admin/login \
  -H "Content-Type: application/json" \
  -d '{"password":"your_admin_password"}'
```

---

## 🔒 Security Notes

- Passwords are hashed with PBKDF2 (100,000 iterations, SHA-512)
- JWTs are signed with HS256 using your JWT_SECRET
- Google tokens are verified server-side (issuer, audience, expiry)
- Admin password never stored in code — only env vars
- All inputs validated before processing

---

## 🔮 Upgrade Path (MongoDB / PostgreSQL)

The `lib/db.js` module is the **only file to replace** for a database upgrade.
The interface is two functions: `read(name)` and `write(name, data)`.

MongoDB example replacement:
```js
// lib/db.js (MongoDB version)
const { MongoClient } = require('mongodb');
const client = new MongoClient(process.env.MONGODB_URI);
const dbo    = client.db('oxeball');

async function read(name) {
  const col = dbo.collection(name);
  const doc = await col.findOne({ _id: 'singleton' });
  return doc ? doc.data : null;
}
async function write(name, data) {
  const col = dbo.collection(name);
  await col.replaceOne({ _id: 'singleton' }, { _id: 'singleton', data }, { upsert: true });
}
module.exports = { read, write };
```

---

## 📋 All API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | — | Quick register (no email verify) |
| POST | `/api/auth/send-code` | — | Send verification code |
| POST | `/api/auth/verify-code` | — | Verify code + create account |
| POST | `/api/auth/resend-code` | — | Resend code |
| POST | `/api/auth/login` | — | Email login |
| POST | `/api/auth/google` | — | Google OAuth |
| GET  | `/api/me` | JWT | My profile |
| POST | `/api/me/balance` | JWT | Update balance |
| GET  | `/api/referral` | JWT | My referral data |
| POST | `/api/withdraw` | JWT | Request withdrawal |
| POST | `/api/deposit/verify` | JWT | Verify deposit |
| GET  | `/api/config` | — | Public game config |
| POST | `/api/admin/login` | — | Admin login |
| GET  | `/api/admin/users` | Admin | All users |
| POST | `/api/admin/users/ban` | Admin | Ban/unban user |
| DELETE | `/api/admin/users/:uid` | Admin | Delete user |
| GET  | `/api/admin/config` | Admin | Game config |
| POST | `/api/admin/config` | Admin | Save config |
| GET  | `/api/admin/withdrawals` | Admin | Withdrawal list |
| POST | `/api/admin/withdrawals/update` | Admin | Update withdrawal |
| GET  | `/api/admin/deposits` | Admin | Deposit list |
| GET  | `/api/admin/referrals` | Admin | Referral list |
| GET  | `/health` | — | Health check |
