# Farm Mitra / PoulTech Solutions  
## Product status report (for client review)

**Date:** 1 December 2026  
**Purpose:** Clear picture of what is **ready for real use**, what is only a **preview (demo)**, and what is **still to build** — by user type and by screen / popup.  
**Audience:** Business / operations stakeholders (non-technical).  
**Screen map (all pages & popups):** [`CLIENT_SCREEN_MAP.md`](./CLIENT_SCREEN_MAP.md)

---

## 1. How to read this document

| Status | What it means for you |
|---|---|
| **Ready (live)** | Works with the real server. Data is saved. Multiple users see the same truth. Suitable for real testing and day-to-day use. |
| **Preview (demo)** | Screens look and feel real, but data stays on the phone / browser only. Not shared with other users. Not for real money or real orders yet. |
| **Not ready** | Not built end-to-end yet, or only partly built. |

**Local integrated stack (for real testing):** frontend at `http://localhost:8088` (Docker dev) or `http://localhost:8081` (Expo web) with backend `http://localhost:8000/api/v1` (Docker Compose). Login, farms, rates, and Farm Mitra billing use this local API when mock auth is off.

---

## 2. Who uses the app (roles)

| Role (plain language) | Who they are | What they mainly do |
|---|---|---|
| **Farm owner** | Poultry farmer / Farm Mitra subscriber | See market rates, buy a plan, manage farm units, daily records, farm invoices & expenses |
| **Customer** | Shopper / non-farm account | Browse market rates; marketplace / services / wallet are still preview |
| **Staff** | Internal team | Publish poultry hub rates; view people directory; view subscription payments & leads |
| **Admin** | Operations manager | Everything staff can do, plus farm reports, create staff/admins, manage plans, coupons, refunds |
| **Super admin** | Highest internal access | Same as admin, including managing other admins |

> **Note:** In the app, staff / admin / super admin share one “admin” home. What each person can do is controlled by their role and permissions.

---

## 3. One-page summary

### Ready for real use (connected to server)

- Sign up, login with OTP, Google sign-in, password reset, profile, location, language  
- Farm Mitra **subscription plans** (purchase path working in **test/mock payment** mode — see §6)  
- Live **egg, culls, broiler** market rates + hub preference + rate detail (history / trends)  
- Staff **publish** culls & broiler rates by hub  
- Farm **units**, trash / restore / delete forever, daily records, hatchery batches  
- Farm **billing**: sales, expenses, profit, GST settings, GST slabs, CSV export, PDF invoice on device  
- Admin: people directory, invite staff, farm overview reports, platform plans / payments / coupons / refunds / leads  

### Preview only (looks ready, not connected for real commerce)

- Marketplace shop, cart, payment sheet, My Orders, sell listing  
- Services booking (vaccination, medicine, etc.)  
- Wallet balance & referral (mock-login demo only — real accounts use live `/wallet`)  
- Feed rate card and raw-material strip on home  

### Still to complete

- **Real Razorpay** bank / UPI checkout for Mitra plans (today: test/mock payment success)  
- Full **marketplace** backend (catalogue, inventory, real payments, seller orders)  
- Full **services booking** backend (assign team, status, notifications)  
- **Wallet** bank top-up / payout ledger (referral credits + pay-at-checkout with wallet balance are live on server)  
- **Feed / raw material** live market rates  
- Multiple **sheds under one farm unit** in live mode (today: one unit = one record book)  

---

## 4. Status by role

### 4.1 Farm owner

| Area | Status | What works today |
|---|---|---|
| Account & profile | **Ready** | Register, OTP login, Google, edit profile, pincode → state/district, language, sessions, change password/email, logout |
| Mitra plan / subscription | **Ready*** | See plans, apply coupon, pay via in-app payment sheet, plan unlocks farm creation. *Payment is **test/mock** until live Razorpay is switched on |
| Home – egg / culls / broilers | **Ready** | Live rates from server; open detail popup for trends & history; choose preferred hub |
| Home – feed & raw materials | **Preview** | Sample layout only |
| Home – marketplace tiles | **Preview** | Opens demo marketplace |
| My Farm | **Ready** | Add farm unit (after plan), list, trash, restore, permanent delete |
| Record book (daily) | **Ready** | Flock setup, add/edit/delete daily records, hatchery batches |
| Farm billing software | **Ready** | Create invoice PDF, sales, expenses, profit, GST, export CSV |
| Marketplace tab | **Preview** | Cart → pay sheet → My Orders on this device only |
| Services | **Preview** | Book a slot in demo; not sent to a real operations queue |
| Wallet | **Preview** | Shows balance UI; no real money movement |

**Plan gate:** Without an active Mitra purchase, the owner cannot create farm units. The app clearly asks them to buy a plan first.

---

### 4.2 Customer

| Area | Status | What works today |
|---|---|---|
| Account & profile | **Ready** | Same login / profile security as other users (where allowed) |
| Market rates | **Ready** | Can view live rates when signed in |
| My Farm / farm billing / record book | **Not for this role** | Shown as farm-owner features |
| Marketplace / Services / Wallet | **Preview** | Same demo experience as above |

---

### 4.3 Staff

| Area | Status | What works today |
|---|---|---|
| Admin home | **Ready** | Internal dashboard shell |
| Publish poultry rates | **Ready** | Pick district/hub → set yesterday / today / tomorrow → save (optional: all hubs) |
| People directory | **Ready** | View farmer / user contacts (cannot create staff) |
| Platform billing (read) | **Ready** | View subscribers, payments, leads |
| Farm owner tools | **N/A** | Staff do not run My Farm as an owner |

---

### 4.4 Admin / Super admin

| Area | Status | What works today |
|---|---|---|
| Everything staff has | **Ready** | Rates, directory, billing reads |
| Farm reports | **Ready** | Platform-wide Mitra farm / sales overview |
| Manage people | **Ready** | Invite staff/admin with OTP, activate/deactivate, delete |
| Manage Mitra plans | **Ready** | Create / edit plans (owners see them in Profile) |
| Coupons & discounts | **Ready** | Create coupons; assign user discounts |
| Payments & refunds | **Ready** | See payments; request / reject / execute refunds |
| Leads | **Ready** | See checkout funnel events (e.g. started checkout) |
| Billing settings | **Ready** | Save platform settings |
| Super admin only | **Ready** | Can manage other admins |

---

## 5. Screens & popups — detailed status

Below, **popup / form** means the overlay windows users open inside a screen (add farm, pay, edit sale, etc.).

### 5.1 Login & account (all roles)

| Screen / popup | Status | Notes |
|---|---|---|
| Sign up + email OTP | **Ready** | Creates real account |
| Login + OTP | **Ready** | OTP via email when mail is configured |
| Google sign-in | **Ready** | Connected; web client must match server setting |
| Forgot / reset password | **Ready** | |
| Restore deleted account | **Ready** | |
| Profile edit | **Ready** | Name, phone, farm name (owners), location |
| Location helpers (pincode search) | **Ready** | Fills state / district |
| Language (Hindi / Marathi / English) | **Ready** | |
| Change password / email | **Ready** | |
| Device sessions (list / revoke) | **Ready** | |
| Delete account | **Ready** | |

---

### 5.2 Market rates (owners, customers, staff tools)

| Screen / popup | Status | Notes |
|---|---|---|
| Home rate cards (eggs, culls, broilers) | **Ready** | Live from server |
| **Rate detail popup** (trends, history, hub change) | **Ready** | Full history / coverage / preferred hub |
| Market updates page | **Ready** | Same live sources |
| Feed rate card | **Preview** | No live feed feed yet |
| Raw material strip | **Preview** | Sample rows |
| Staff **Manage rates manually** popup | **Ready** | District → hub, Y/T/T, apply all hubs |

---

### 5.3 Farm Mitra — My Farm & record book (farm owner)

| Screen / popup | Status | Notes |
|---|---|---|
| Farm unit list | **Ready** | |
| **Add farm unit** popup | **Ready** | Needs active plan |
| Plan-required message | **Ready** | Blocks create until purchase |
| Move to trash / restore / delete forever | **Ready** | With confirmations |
| Record book screen | **Ready** | |
| **Flock setup** popup | **Ready** | |
| **Add / edit daily record** popup | **Ready** | Saved on server |
| **Hatchery batch** popup | **Ready** | For hatchery-type units |
| **Add shed** (nested under one unit) | **Preview / limited** | Live mode uses one unit = one book; nested sheds only in old offline demo |

---

### 5.4 Farm billing software (farm owner)

| Screen / popup | Status | Notes |
|---|---|---|
| Unit picker & profit summary | **Ready** | |
| Create invoice + share PDF | **Ready** | PDF made on the device; sales lines saved on server |
| Export CSV | **Ready** | |
| **Recent sales** popup | **Ready** | Browse / edit / delete |
| **Edit sale** popup | **Ready** | |
| **Expenses** popup | **Ready** | List + add/edit/delete |
| **Add / edit expense** popup | **Ready** | |
| **Saved invoices** popup | **Ready** | View / share |
| **Billing settings** popup (GSTIN, default GST) | **Ready** | |
| **GST slab** add/edit | **Ready** | |
| Customer role opening billing | **Ready (empty state)** | Explains it is for farm owners |

---

### 5.5 Mitra subscription & payment (farm owner + admin)

| Screen / popup | Status | Notes |
|---|---|---|
| Profile – current plan / “No plan” | **Ready** | |
| Plan picker (list from server) | **Ready** | Admin must create plans first |
| Coupon at checkout | **Ready** | |
| **Payment sheet** (UPI / Card / Netbanking style) | **Ready for test** | Completes purchase in **mock/test** mode; shows GST on total |
| Live bank / Razorpay money collection | **Not ready** | Needs live Razorpay keys + final gateway wiring |
| Admin – subscribers / payments / leads | **Ready** | |
| Admin – create plans / coupons | **Ready** | |
| Admin – refunds | **Ready** | |

---

### 5.6 Marketplace (preview for all shoppers)

| Screen / popup | Status | Notes |
|---|---|---|
| Product catalogue (Shop) | **Preview** | Sample products |
| Search + Shop / Sell tabs | **Preview** | UI ready; data local |
| Product detail popup | **Preview** | |
| Cart + **Cart sheet** | **Preview** | On this device only |
| **Payment sheet** for cart | **Preview** | Simulated pay → local order |
| My Orders | **Preview** | Stored on device |
| **Add product** (Sell) | **Preview** | Local listing only |
| Real inventory, sellers, settlements | **Not ready** | Needs full marketplace backend |

---

### 5.7 Services booking (preview)

| Screen / popup | Status | Notes |
|---|---|---|
| Service list (vaccination, medicine, etc.) | **Preview** | Fixed demo list |
| Date / time slot booking | **Preview** | Stays on device / session |
| Staff assignment, real schedule, SMS/email | **Not ready** | |

---

### 5.8 Wallet (preview)

| Screen / popup | Status | Notes |
|---|---|---|
| Balance & referral display | **Preview** | |
| Share referral code | **Preview** | Share sheet only |
| Top-up, payout, transaction history (real) | **Not ready** | |

---

### 5.9 Admin people & reports

| Screen / popup | Status | Notes |
|---|---|---|
| Farm Mitra overview cards | **Ready** | |
| People directory | **Ready** | |
| **Add staff / admin** popup (+ OTP verify) | **Ready** | |
| Activate / deactivate / delete user | **Ready** | |

---

## 6. Payments — important clarity for go-live

| Payment type | Today | For real money go-live |
|---|---|---|
| **Mitra plan** (subscription) | Test/mock path: user completes payment sheet → server records plan → admin sees payment | Turn on live Razorpay keys and finish live order creation |
| **Marketplace cart** | Demo only on the user’s device | Build marketplace server + real checkout |
| **Farm invoice PDF** | Real sales data on server; PDF shared from device | Already usable for farm billing records |

GST on Mitra plan checkout (e.g. plan ₹999 → total with 18% GST) is already calculated in the payment sheet.

---

## 7. What remains — priority view (plain language)

### High priority (core product / revenue)

1. **Live Razorpay for Mitra plans** — real UPI/card collection instead of test payment  
2. Stabilize email OTP delivery in production (already configured; keep monitoring)  
3. Ongoing UAT using the internal test checklist before each release  

### Medium priority (growth modules)

4. **Marketplace** connected to server — products, cart, orders, seller side, real pay  
5. **Services booking** connected to server — requests, assignment, status  
6. **Feed & raw material** live rates (if required for home screen)  

### Later / product decisions

7. **Wallet** external top-up / payout rails (referral + subscription wallet checkout already on server)  
8. **Multiple sheds under one farm unit** (needs product + server design)  
9. Any extra admin reports the business may request  

---

## 8. Suggested message you can share with stakeholders

> Farm Mitra’s **core product is live**: accounts, market rates (eggs / culls / broilers), staff rate publishing, Mitra subscription (test payments), farm units, daily records, and farm billing (sales, expenses, GST, PDF).  
>  
> **Marketplace, services booking, and feed rates** are largely **interactive previews** (not full server-backed commerce yet). **Wallet referral credits and subscription checkout with wallet balance** use the live API; mock-login wallet UI remains demo-only.  
>  
> Next major step for commercial go-live of subscriptions is **switching Mitra plan payments to live Razorpay**.

---

## 9. Document control

| Item | Detail |
|---|---|
| Prepared from | Current Farm Mitra web app + live server integration |
| Companion (internal, technical) | `FRONTEND_FEATURES_BY_USER_AND_MODULE.md`, `UAT_CHECKLIST.md` |
| Update when | After each major feature release or go-live milestone |

---

*End of client product status report.*
