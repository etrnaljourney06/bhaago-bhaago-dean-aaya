# 🚨 Namune Radar (नमूने रडार)

A playful **Manhunt-style 2D college campus zone-alert PWA** with a live **Top Spies Scoreboard**!

Ground mein chill karo, apne college ke group link se dosto ko add karo, aur jaise hi **Dean / HOD / Principal / Proctor** kisi zone mein dikhe — **sirf usi zone mein baithe dosto ko loud alert siren + vibration + notification** mil jayega! Aur **jo sabse zyada Dean alert bhejega, woh Scoreboard ke TOP pe rahega! 👑**

## ✨ Features
- **Manhunt-Style Cute 2D Game HUD**:
  - Top floating status card (`LOOKOUT` / `RUN NOW!`, live countdown timer, gold coin pill `🪙`, students & dean counters, shareable group code pill)
  - Attached bright lime/orange ping action banner (`PING · SQUAD SAFE` / `ZONE ALERT · MOVE OUT!`)
  - **Heartbeat 3-Bar Proximity Meter Card** (`SAFE ZONE` → `DEAN NEARBY` → `VERY CLOSE` with soft red edge-glow vignette!)
  - Right-side floating circular controls (Navy Flag quick-spot, Notifications, 2D/GPS toggle, Auto GPS, `HI/EN`, Sound, Demo Patrol)
  - Bottom colorful circular action dock
- **Bright Pastel 2D Park Map & GPS Radar**:
  - Concentric blue radar ripple rings around student avatar stickers (`#1`, `#2` rank badges!)
  - Crimson glowing hunter radar cone when Dean is spotted in a zone
  - Cute bonus crates (`☕ 🥟 ⚡`), circular campus safe/danger ring, and direction arrows
  - Real Geolocation GPS Radar mode with `"Set Campus Here (GPS)"` calibration
- **🏆 Top Dean Spotters Scoreboard**:
  - Ranked strictly by **alerts sent** (with **Top 3 Crown Podium** + full leaderboard + desktop sidebar preview)
  - `+25 coins` per Dean alert, `+10 coins` per confirm / all-clear, `+5 bonus` when someone verifies your alert!
- **Group Link Sharing**: `/join/NAMUNE26` or `/?group=CODE`, WhatsApp Share, Web Share API, and create/switch squads.
- **Hinglish & हिंदी Toggle** + **Zone-Targeted Siren Notifications** (OS notification + sound + phone vibration + quick escape chips).

## 🚀 Run It (Same College WiFi / Hotspot)

```bash
cd namune-radar
node server.js
```

Share the printed `WiFi: http://<your-ip>:3000/?group=NAMUNE26` URL with your college squad on the same hotspot/WiFi!

## ☁️ Deploy Free (4G/5G anywhere on campus)
Deploy `namune-radar/` to **Render**, **Railway**, or **Fly.io** with start command `node server.js`.
