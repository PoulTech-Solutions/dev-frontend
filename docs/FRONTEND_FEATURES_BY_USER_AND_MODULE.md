# Frontend features — what we have today

**Purpose:** Clear inventory of what the Expo frontend implements **as of today**, by **user type** and by **module**, plus where **demo / local data** is used because there is **no backend** (or mock mode is on).

**Companion docs**
- **Client-ready status (non-technical):** [`CLIENT_PRODUCT_STATUS.md`](./CLIENT_PRODUCT_STATUS.md)
- Exact screen → modal → API map: [`FRONTEND_IMPLEMENTATION.md`](./FRONTEND_IMPLEMENTATION.md)
- Auth / market env notes: [`BACKEND_API_MAPPING.md`](./BACKEND_API_MAPPING.md)
- Reusable UAT (Razorpay mock + every flow): [`UAT_CHECKLIST.md`](./UAT_CHECKLIST.md)

**How “live” vs “demo” is decided**
| Condition | Behaviour |
|---|---|
| Real login + access token + user id **not** `mock-*` | Live API calls enabled |
| Mock auth / “Use demo” / user id starts with `mock-` | Demo / local stores; market sample rates |
| Feature has **no backend module** | Always local/demo UI even after real login |

---

## Part A — By user type

### 1. Poultry owner (Farm Mitra user)

UI role: `poultry_owner` · Backend roles: `user` / `farm_owner` / `farm_member` / …

| Module | Implemented today | Live backend? |
|---|---|---|
| **Auth & profile** | Signup, login OTP, Google, profile edit, location (pincode/state/district), language, sessions, change email/password, delete account | **Yes** |
| **Subscription / Mitra plan** | View plans, optional coupon, mock checkout purchase, subscription status; `mitra_purchased` gates farm create | **Yes** (Razorpay UI still mock-path) |
| **Home dashboard** | Live egg / culls / broilers cards + hub picker; owner Mitra summary (profit / recent sales) | **Yes** for eggs/culls/broilers + Mitra; **feed card & marketplace previews = demo** |
| **Market updates** | Live rates for resolved/preferred hub | **Yes** |
| **My Farm** | List units, add unit (typed), trash / restore / purge (with confirms), open record book, link to billing | **Yes** |
| **Record book (shed-book)** | Flock setup, daily records CRUD (type-aware), hatchery batches | **Yes** |
| **Billing software** | Create invoice PDF, sales CRUD, expenses CRUD, profit summary, GST settings, GST slabs, CSV export | **Yes** (PDF generation is client-side) |
| **Marketplace** | Browse demo catalogue, cart → simulated Razorpay checkout → **My orders** history; local “sell” listings | **No backend** — local/demo only (payment simulated) |
| **Services booking** | Pick service, date/slot, list demo requests | **No backend** |
| **Wallet** | Balance / referral UI, apply code, checkout `use_wallet` | **Yes** (`/wallet`, billing checkout); mock-auth session uses `DEMO_WALLET` only |

**Owner plan gate:** Without `mitra_purchased`, create-farm is blocked; message points to purchase a plan.

---

### 2. Customer

UI role: `customer`

| Module | Implemented today | Live backend? |
|---|---|---|
| Auth & profile | Same account flows as above (where allowed) | **Yes** |
| My Farm / Billing / Record book | Shown as “for farm owners” / not the Mitra workflow | Mitra APIs not used for this role |
| Market rates | Can see live rates if signed in | **Yes** (auth required) |
| Marketplace / Services / Wallet | Same local/demo UX | **No backend** |

---

### 3. Staff

Backend role: `staff` · UI: `admin` shell

| Module | Implemented today | Live backend? |
|---|---|---|
| Admin home | Admin dashboard shell | — |
| Market rates publish | District → hub picker, Y/T/T culls & broilers, apply-all-zones | **Yes** |
| People directory | Read farmer contacts (no create staff) | **Yes** (`GET /admin/users`) |
| Platform billing | Subscribers / payments / leads (read) | **Yes** |
| Farm Mitra owner tools | Not used as farm owner; no owner Mitra write | Staff use admin surfaces |

---

### 4. Admin / Super admin

| Module | Implemented today | Live backend? |
|---|---|---|
| Everything staff has | Rates, directory, billing reads | **Yes** |
| Farm reports | Platform-wide Mitra farm cards / totals | **Yes** (`GET /admin/dashboard`) |
| People | Create internal user (OTP), activate/deactivate, delete | **Yes** |
| Platform billing admin | Plans create/edit, coupons, per-user discounts, refunds request/approve/reject/execute, settings JSON; gates use `/me` billing permission codes | **Yes** |
| Demo admin rates/farms | Only when **demoMode** (mock login) | Local `useAdminDemoStore` — **not** saved to API |

---

## Part B — By module (what exists in the app)

### Module: Authentication & account

| Feature | Status |
|---|---|
| Email signup + verify OTP | Live |
| Login + OTP + remember me + device switch | Live |
| Google sign-in | Live |
| Forgot / reset password | Live |
| Restore deleted account | Live |
| Profile PATCH (name, phone, farm, location, language) | Live |
| Geo cascade (pincode → state/district/tehsil) | Live |
| Sessions list / revoke | Live |
| Change email / password / delete account | Live |

---

### Module: Market rates

| Feature | Status |
|---|---|
| Eggs / culls / broilers on home + market-updates | **Live** from `GET /market/dashboard` |
| Hub / zone preference | **Live** |
| Rate detail modal (trend, coverage, IST Y/T/T sheet) | **Live** |
| Staff manual poultry rates + district-hubs | **Live** |
| **Feed** rate card | **Demo only** — no feed market API; layout shell / demo store |
| Raw material strip on home | **Demo** (`DEMO_RAW_MATERIALS`) — no backend |
| Admin “edit demo rates” editors | **Demo mode only** (mock login) |

---

### Module: Farm Mitra — farms & records

| Feature | Status |
|---|---|
| Farm types + max units | Live |
| Create / list / update unit | Live |
| Soft-delete trash, restore, purge | Live |
| Confirm before trash / permanent delete | Live (FE) |
| Permissions + `mitra_purchased` gates | Live (from `/me`) |
| Daily records CRUD | Live |
| Hatchery batches | Live |
| Nested multi-shed under one unit (live) | **Not supported by API** — offline demo still has local sheds |
| Offline My Farm (mock / no token) | **Local** `localRecords` |

---

### Module: Farm Mitra — billing

| Feature | Status |
|---|---|
| Sales (create/list/edit/delete) | Live |
| Expenses (create/list/edit/delete) | Live |
| Profit summary | Live |
| Unit GST settings | Live |
| GST rate slabs (create/edit/delete) | Live |
| CSV unit export | Live |
| Invoice PDF generate / share | **Client-side** (not a PDF API) |
| Saved invoices when offline/mock | **Local** `invoiceStorage` |

---

### Module: Platform subscription (Mitra plan)

| Feature | Status |
|---|---|
| List public plans / my subscription | Live |
| Lead event + checkout + verify (+ optional coupon) | Live API; **app uses mock payment ids** when API `mock_mode` |
| Live Razorpay checkout UI in app | **Not implemented** |
| Local plan picker when mock auth | **Local** `useSubscriptionStore` / `SUBSCRIPTION_PLANS` |

---

### Module: Admin platform

| Feature | Status |
|---|---|
| Admin Mitra farm reports | Live |
| Internal users CRUD + OTP invite | Live |
| Poultry rate admin (district hubs) | Live |
| Billing: subscribers, payments, leads, plans create/edit, coupons, user discounts, refund approve workflow, settings | Live |
| Demo farm cards / demo rate editors | **Demo mode only** |

---

### Module: Marketplace

| Feature | Status |
|---|---|
| Product catalogue | **Demo** `DEMO_PRODUCTS` |
| Cart / orders | **Local** `useCartStore` (device storage) |
| Seller “add product” | **Local** `localRecords` products |
| Dealer call / WhatsApp from listing | Device links only |
| Checkout / payments / inventory API | **No backend** |

---

### Module: Services (booking)

| Feature | Status |
|---|---|
| Service catalogue UI | Hardcoded list in screen |
| Create booking request | **In-memory / demo** `DEMO_BOOKINGS` style — **no API** |
| Staff assignment / scheduling backend | **No backend** |

---

### Module: Wallet

| Feature | Status |
|---|---|
| Balance + referral display | **Live** `GET /wallet` (`walletService` / React Query); mock session uses `DEMO_WALLET` |
| Apply referral / share link | **Live** `POST /wallet/referral/apply`; register `?ref=` + pending apply after signup |
| Pay with wallet at subscription checkout | **Live** `use_wallet` on `POST /billing/checkout` |
| Admin Refer & Earn programme | **Live** `GET/PUT /wallet/admin/settings` (billing settings permission) |
| Admin wallet adjust / view user | **Live** `/wallet/admin/users/{id}` (billing permissions) |

---

### Module: Home extras (owner dashboard chrome)

| Feature | Status |
|---|---|
| Owner Mitra dashboard panel | Live (`GET /mitra/dashboard`) |
| Marketplace preview tiles | Demo products |
| Services shortcuts | Navigate to demo booking |
| Local farm chips when demoMode | `localRecords` |

---

## Part C — Demo / local map (no backend or mock-only)

Use this when asking “is this real data?”

| Where in the app | What you see | Source | Backend? |
|---|---|---|---|
| Mock / “Use demo” login | Sample market rates, sample admin farms | `useAdminDemoStore` | No |
| Home **Feed** rate card (even after real login) | Feed price shell / N/A or demo layout | Not in live market IDs (`eggs`/`culls`/`broilers` only) | No feed API |
| Home **Raw material rate** section | Feed/grain sample rows | `DEMO_RAW_MATERIALS` | No |
| Home **Marketplace** preview | First demo products | `DEMO_PRODUCTS` | No |
| **Marketplace** tab | Full catalogue + cart + sell | `DEMO_PRODUCTS` + cart/local products | No |
| **Services → Booking** | Vaccination etc. requests | Screen state + `DEMO_BOOKINGS` | No |
| **Wallet** | Balance / referral | `walletService` + hooks | **Yes** (mock-login → `DEMO_WALLET` only) |
| Billing offline / mock user | Invoices on device | `invoiceStorage` | No Mitra calls |
| My Farm offline / mock | Farms & sheds on device | `localRecords` | No |
| Admin demoMode rate editors | Editable sample prices | `useAdminDemoStore.updateRate` | Not saved to API |
| Plan purchase in mock auth | Local plan id | `useSubscriptionStore` | No |
| Plan purchase with live API + Razorpay mock | Order + fake `pay_mock_*` verify | Billing APIs in mock mode | API yes; real PG UI no |
| Theme / language preference on device | Appearance, language cache | Local storage / SecureStore | Language can also PATCH `/me` |

---

## Part D — One-page checklist

### Done against backend (real login)

- [x] Auth (email, Google, sessions, profile, geo)
- [x] Market eggs + culls + broilers (+ admin publish + district hubs + rate detail)
- [x] Mitra units, trash, daily records, hatchery
- [x] Mitra billing sales/expenses/profit/GST/export
- [x] Platform plans checkout (mock pay path) + admin billing ops
- [x] Admin users + admin Mitra reports

### UI exists but demo / local only

- [ ] Marketplace commerce
- [ ] Services booking pipeline
- [ ] Wallet money movement
- [ ] Feed & raw-material market rates
- [ ] Nested sheds in live Mitra mode
- [ ] In-app live Razorpay checkout UI

---

## Part E — Suggested mental model

```
Real login
├── Market (eggs/culls/broilers)     → LIVE
├── Farm Mitra (units/records/bill) → LIVE (+ plan gate)
├── Profile / geo / security        → LIVE
├── Admin (if staff+)               → LIVE
├── Feed / raw materials            → DEMO shell
├── Marketplace                     → DEMO / local
├── Services booking                → DEMO / local
└── Wallet                          → LOCAL / demo constants
```

If you need the **exact API for each modal**, open [`FRONTEND_IMPLEMENTATION.md`](./FRONTEND_IMPLEMENTATION.md).
