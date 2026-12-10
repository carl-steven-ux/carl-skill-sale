# Carl Skill Sale — v2 (may receipt upload + automatic email + admin)

## Ano ang bago

| Feature | Status |
|---|---|
| **Upload ng resibo** ng customer (JPG/PNG/WEBP/PDF, max 8MB) | ✅ gumagana |
| **Admin dashboard** — approve/reject, makikita ang resibo | ✅ `/admin` |
| **AUTOMATIC email sa customer** pag na-approve | ✅ (automatic) |
| **Stickman 3D Premium — ₱359** | ✅ bagong produkto |
| Skill Package — ₱100 (dating ₱150) | ✅ |
| Cart (pwedeng piliin ang dalawa) | ✅ |
| Validation + duplicate GCash ref check | ✅ |
| **Auto-verify ng GCash** | ⚠️ kailangan ng PayMongo (tingnan sa ibaba) |

---

## 1) Paano patakbuhin

```bash
cd carlskill
npm install          # isang beses lang
cp .env.example .env # tapos i-edit ang .env
npm start
```

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin  (password: `ADMIN_TOKEN` sa .env — **palitan ito!**)

---

## 2) Paano gumagana ang daloy (manual mode)

```
Customer: pumili ng skill → magbayad sa GCash → i-upload ang resibo + reference no.
   ↓
Ikaw (admin): makikita mo ang order sa /admin, may preview ng resibo
   ↓
I-click ang "Approve & email"
   ↓
AUTOMATIC: nagpapadala ng email sa customer na may download links
```

Wala nang manual na "i-type ang email" — automatic lahat pag na-click ang Approve.

---

## 3) TOTOONG email (Gmail) — ito ang gagawin mo

Default ngayon ay `MAIL_MODE=log` — hindi pa totoong nagpapadala, isinusulat lang sa
`data/outbox/` para makita mo ang hitsura ng email.

Para maging **totoong email**:

1. Gumawa ng **Gmail App Password**:
   Google Account → Security → 2-Step Verification (i-ON) → App passwords → gumawa ng bagong app password.
2. Ilagay sa `.env`:
   ```
   MAIL_MODE=smtp
   SMTP_USER=clipscarl43@gmail.com
   SMTP_PASS=abcd efgh ijkl mnop      # ang 16-char app password
   BASE_URL=https://yourdomain.com    # para tama ang links sa email
   ```
3. I-restart: `npm start`

Sa `/admin`, dapat maging **`Mail: SMTP (live)`** ang chip. Iyon ang senyales na totoong nagpapadala na.

---

## 4) ⚠️ Tungkol sa "malaman kung bayad na talaga sa GCash"

**Hindi ito kayang gawin ng website** — at importante itong malaman bago ka mag-claim sa customers:

- ❌ Walang public API ang **GCash Send Money** para i-check ang transaction ng ibang tao.
  Kahit may GCash for Business account ka, hindi mo mababasa ang personal Send Money transactions.
- ✅ Ang tanging paraan para **AUTOMATIC talaga**: gumamit ng **payment gateway** na siyang
  tatanggap ng bayad at mag-we-webhook sa site mo.

### Option A — Manual (gumagana na ngayon)
Customer → upload resibo → **ikaw ang mag-a-approve** sa `/admin`.
Automatic pa rin ang **email** pag na-approve. Ito ang 100% accurate pero may 1 click ka.

### Option B — Automatic via PayMongo (GCash + Maya + cards)
1. Gumawa ng account sa https://dashboard.paymongo.com (kailangan ng valid ID at business info).
2. Kunin ang **Secret Key** (Developers → API Keys).
3. Gumawa ng **Webhook**: URL = `https://yourdomain.com/api/webhooks/paymongo`,
   events = `payment.paid`. Kunin ang **Webhook Secret**.
4. Ilagay sa `.env`:
   ```
   PAYMONGO_ENABLED=true
   PAYMONGO_SECRET_KEY=sk_live_xxx
   PAYMONGO_WEBHOOK_SECRET=whsec_xxx
   ```
5. I-restart. Lalabas ang chip na **`GCash auto: ON`** at ang button na
   **"💳 Bayad via GCash (automatic)"** sa store.

Daloy: customer → GCash checkout page → magbabayad → PayMongo webhook →
**AUTO-APPROVE + AUTO-EMAIL**. Wala kang gagawin.

Kasama na ang **signature verification** at **amount check** — hindi ma-a-approve
kung mali ang halaga o peke ang webhook (na-test ko na pareho).

---

## 5) Saan ilalagay ang mga file ng produkto

Ilagay sa `files/` folder:

| File | Produkto |
|---|---|
| `files/skill-package.zip` | Skill Package ₱100 |
| `files/stickman-3d.zip` | Stickman 3D Premium ₱359 |
| `files/stickman-3d-templates.zip` | Stickman 3D template pack |

Pag na-approve ang order, automatic na kasama ang mga link na ito sa email.

> Kung ayaw mong pampubliko ang link, palitan ang `SERVER.baseUrl` + gumawa ng
> expiring link, o ilagay ang file sa Google Drive at i-paste ang share link sa
> `deliveryLinks` (sa `server/index.js` → `defaultDeliveryLinks`).

---

## 6) Presyo at promo

Lahat ng presyo ay nasa `server/config.js` → `PRODUCTS`.

**Sale timer** (`SALE`):
- `alwaysOn: true` (default) → ₱100 lagi ang Skill Package, **walang countdown**.
  Ito ang inirerekomenda — walang fake na timer.
- `alwaysOn: false` → araw-araw na 10-oras na promo (8:00 AM–6:00 PM PH time),
  may totoong countdown. Pwede ring i-set sa `.env`:
  ```
  SALE_ALWAYS_ON=false
  SALE_OPEN_HOUR=8
  SALE_LENGTH_HOURS=10
  ```

---

## 7) Deploy

Kailangan ng server na may Node.js (hindi pwedeng static hosting lang, kasi may upload + email):

- **Railway / Render / Fly.io** — libreng tier, mag-upload lang ng folder
- **VPS** (DigitalOcean/Hetzner) + `pm2 start server/index.js`
- Environment variables: ilagay ang `.env` values sa dashboard ng host
- Dapat may **persistent disk** ang `data/` folder (para hindi mawala ang orders at receipts)
- `BASE_URL=https://yourdomain.com` para tama ang links sa email

---

## 8) Files

```
server/
  config.js    ← presyo, produkto, sale window, email, PayMongo
  index.js     ← API + approval logic
  mailer.js    ← email templates (customer + admin)
  gcash.js     ← PayMongo integration + webhook signature check
  store.js     ← JSON database (data/orders.json)
public/
  index.html   ← storefront (built from index.template.html + styles.css)
  app.js       ← cart, upload, submit, status polling
  admin/       ← admin dashboard
files/         ← ang mga ibinebentang zip
data/          ← orders.json, uploads/, outbox/
```

**Pag nag-edit ka ng `index.template.html` o `styles.css`**, i-rebuild ang `public/index.html`:
```bash
node build.js
```
