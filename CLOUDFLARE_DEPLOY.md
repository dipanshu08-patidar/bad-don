# Badmosh 👻 vs Don 😎 — Final Cloudflare Hosting Guide (100% Free!)

Is zip me tumhari **FINAL production website** + **8 original MP3 gaane** + **Cloudflare Live 2-Phone Sync API (`/api/sync`)** sab ready hai! Zero Firebase needed!

## Folder Structure
- `public/index.html` — Poori website (mobile-first, separate Badmosh & Don profiles, auto monthly reset, clean `🔊/🔇` audio)
- `public/audio/` — Saare 8 gaane automatically linked
- `functions/api/sync.js` — Cloudflare Pages Function (real-time 2-phone sync ke liye)
- `wrangler.toml` — Cloudflare Pages config

## Step 1: Cloudflare Pages Pe Upload Karo (2 Minutes)
1. **Cloudflare Dashboard** (`https://dash.cloudflare.com`) pe jao → login karo.
2. Left menu me **Workers & Pages** → **Create** → **Pages** → **Upload assets** (ya GitHub repo se connect karo — best hai GitHub se connect karna taaki `functions/api/sync.js` automatically deploy ho!).
   - **Recommended (Best for Live Sync):**
     - GitHub pe ek private repo banao → is zip ke andar ki saari files (`public/`, `functions/`, `wrangler.toml`) upload karo.
     - Cloudflare Pages me **Connect to Git** choose karo.
     - Build output directory: **`public`**
     - Build command: *(khali chhod do)*
     - **Save and Deploy!**
   - **Ya CLI se (1 command):**
     ```bash
     npx wrangler pages deploy public
     ```

## Step 2: Live 2-Phone Sync Enable Karo (Cloudflare KV — Free!)
1. Cloudflare Dashboard → **Storage & Databases → KV** → **Create a namespace**.
2. Naam rakho: **`bestie_kv`**
3. Apne Pages project me jao → **Settings → Functions → KV namespace bindings** → **Add binding**:
   - Variable name: **`BESTIE_KV`** *(exact yahi naam!)*
   - KV namespace: **`bestie_kv`**
4. Ek baar **Retry deployment / Redeploy** daba do!
5. Bas! Website khud-ba-khud `/api/sync` detect karke **🟢 Live Sync Active** dikha degi — koi URL paste nahi karna padega!

## Step 3: Apne-Apne Phone Ke Direct Links
- **Badmosh 👻** ka link: `https://tumhara-site.pages.dev/?user=badmosh`
  - Default PIN: `0804` | Answer: `Badmosh & Don`
- **Don 😎** ka link: `https://tumhara-site.pages.dev/?user=don`
  - Default PIN: `1401` | Answer: `1512`

*(Login ke baad **Settings ⚙️** me jaake apna PIN, Question aur Answer change kar sakte ho — change karte hi default hint hide ho jayega!)*

## Live Sync vs Solo Bot Mode
- Header me **🟢 Live** mode ON rakho toh games (**Roast Arena, Ludo, Tic-Tac-Toe, Memory Match, Who's More Likely**) **real 2nd phone** ka wait karenge — koi fake bot Don ki taraf se move nahi karega!
- Akela practice karna ho toh bas toggle karke **🤖 Solo Bot** mode kar lena!
