# 🚀 Live Deploy Guide — Bhaago Bhaago Dean Aaya (500+ Students, 4G/5G Ready!)

Ye app **zero external npm dependencies** ke saath bana hai aur **500+ students** ke liye real-time SSE delta sync + rate limiting + protected `/admin` login ke saath ready hai!

## Step 1: GitHub pe Upload karo (2 min)
1. [github.com](https://github.com) pe ek **new repository** banao (e.g., `bhaago-bhaago-dean-aaya`).
2. `namune-radar/` folder ke saare files upload karo (`server.js`, `package.json`, `render.yaml`, `Procfile`, `public/`).

## Step 2: Render pe Free HTTPS Live Link Banao (2 min)
1. [render.com](https://render.com) pe jao → **Sign in with GitHub**.
2. **New +** → **Web Service** → apna repo select karo.
3. Render `render.yaml` khud read kar lega! Agar manual fill karna pade:
   - **Runtime:** `Node`
   - **Build Command:** `echo ready`
   - **Start Command:** `node server.js`
4. **Environment Variables** mein set karo:
   - `ADMIN_PASSWORD` = apna secret strong password (e.g. `MyCollege@2026`)
   - `SESSION_SECRET` = koi bhi random 32+ character string
5. **Deploy Web Service** dabao!

2 minute mein tumhe ek **HTTPS Live Link** mil jayega:
- **Students (WhatsApp pe share karo):** `https://bhaago-bhaago-dean-aaya.onrender.com/?group=DEAN26`
- **Sirf Tumhara Admin Panel:** `https://bhaago-bhaago-dean-aaya.onrender.com/admin`

## Step 3: Apne College ke Zones Set karo (1 min)
1. Apne phone pe `/admin` kholo → apna `ADMIN_PASSWORD` daalo.
2. College ke andar khade hoke **"📍 Lock My College GPS Here"** dabao.
3. Zones Manager mein apne college ke asli zones add/edit karo (e.g. *Main Gate, Central Ground, Chai Canteen, CSE Block, Admin Block, Library, Parking, Hostel*).
4. **"💾 Save All Changes"** dabao — turant **saare 500 phones** pe live update ho jayega!

## 💡 Pro Tip (500 Students & Instant Notifications)
- Render ka **Free tier** 15 min idle hone pe sleep hota hai; college hours mein smooth rakhne ke liye [cron-job.org](https://cron-job.org) pe `/api/health` ko har 10 min ping karwa do (free!).
- Ya **Railway / Fly.io** pe deploy kar lo for zero cold starts.
- Mobile pe **"Add to Home Screen"** dabane se ye asli app ki tarah khulega!
