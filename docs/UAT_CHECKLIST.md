# Farm Mitra / PoulTech — Full application UAT

**Purpose:** One reusable checklist for the whole app. Copy a run log every time you test (**local Docker / Expo only**). Do not rely on memory.

**Companion docs**
- Feature inventory (live vs demo): [`FRONTEND_FEATURES_BY_USER_AND_MODULE.md`](./FRONTEND_FEATURES_BY_USER_AND_MODULE.md)
- Screen → API map: [`FRONTEND_IMPLEMENTATION.md`](./FRONTEND_IMPLEMENTATION.md)
- Auth / env notes: [`BACKEND_API_MAPPING.md`](./BACKEND_API_MAPPING.md)

---

## How to use (every run)

1. Copy **Run log** (bottom) into notes or a new file: `docs/uat-runs/UAT-YYYY-MM-DD.md`
2. Fill env + roles used
3. Choose pack:
   - **Smoke (~15 min)** — section **R** only
   - **Full UAT** — sections **0 → 9**
   - **Release** — section **R** + any **Fail** from last run
4. Mark each case **Pass / Fail / Blocked / N/A**
5. On Fail: expected vs actual + screenshot name

**Legend**

| Tag | Meaning |
|---|---|
| **LIVE** | Needs real login + API |
| **DEMO** | Local / demo data OK even with real login |
| **ADMIN** | Staff or admin account |
| **OWNER** | Poultry owner account |

---

## Environments (local only)

| Target | Frontend | API |
|---|---|---|
| **Docker UI** | `http://localhost:8088` | `http://localhost:8000/api/v1` (or nginx same-origin `/api/v1`) |
| **Expo web** | `http://localhost:8081` | `http://localhost:8000/api/v1` |

**Config gates (fail early if wrong)**

| Check | Expected |
|---|---|
| FE `EXPO_PUBLIC_API_URL` | `http://localhost:8000/api/v1` (8081) or `/api/v1` (8088 via nginx) |
| FE `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Same string as backend `GOOGLE_CLIENT_ID` in `backend/.env` |
| Google Console → JS origins | Includes `localhost:8081`, `127.0.0.1:8088`, etc. |
| Backend `CORS_ORIGINS` / `CORS_ORIGINS_DOCKER` | Includes your FE origin |
| `RAZORPAY_MODE` | `mock` for plan-purchase UAT (live PG UI not wired) |
| OTP email | Mailpit or Brevo in `backend/.env` + Celery worker (or `EMAIL_BACKEND=console` in dev) |

---

## Accounts to keep ready

| Role | Use for |
|---|---|
| Owner **without** Mitra plan | Plan gate (F1), purchase (R1–R5) |
| Owner **with** Mitra plan | Farms, records, billing |
| Staff | Rates publish, read-only admin tabs |
| Admin | People, plans, coupons, refunds |
| Customer (optional) | Owner-only empty states |

Prefer real email (OTP). Avoid “Use demo” for **LIVE** cases.

---

## 0. Environment gate

| # | Check | Pass? |
|---|---|---|
| 0.1 | FE loads (live or local) | ☐ |
| 0.2 | API health OK (`/health/live`) | ☐ |
| 0.3 | Login as **OWNER** (not `mock-*`) | ☐ |
| 0.4 | Login as **ADMIN** / staff (for admin cases) | ☐ |
| 0.5 | `/me` has permissions + `mitra_purchased` | ☐ |
| 0.6 | Billing plans exist (Profile shows plans, or seed) | ☐ |
| 0.7 | Google client IDs match FE ↔ backend `.env` (if testing Google) | ☐ |

**Seed plans (if Profile shows “No plans from the server”):**

```bash
# from dev-poultech-management/backend
PYTHONPATH=. python scripts/_seed_billing_plans.py
```

---

## 1. Auth & account (**LIVE**)

| # | Flow | Steps | Expected | Pass? |
|---|---|---|---|---|
| A1 | Signup + OTP | Register → OTP from email → app | Account created | ☐ |
| A2 | Login + OTP | Email/password → OTP → home | Session OK | ☐ |
| A3 | Remember / reopen | Close tab/app → reopen | Still signed in or correct re-auth | ☐ |
| A4 | Google sign-in | Continue with Google | Profile loads (no `invalid_google_token`) | ☐ |
| A5 | Forgot password | Reset → new password → login | Works | ☐ |
| A6 | Profile edit | Name / phone / farm | Saved after refresh | ☐ |
| A7 | Location | Pincode → state / district | Cascade fills; no crash if empty | ☐ |
| A8 | Language | Switch hi / mr / en | Strings update | ☐ |
| A9 | Appearance | Light / dark if available | Persists | ☐ |
| A10 | Change password | Profile → password | Success; re-login works | ☐ |
| A11 | Change email | Security panel | OTP / success per API | ☐ |
| A12 | Sessions | List + revoke one | Session gone | ☐ |
| A13 | Delete / restore | Delete then restore path | As designed | ☐ |
| A14 | Logout | Log out | Auth screen; protected routes blocked | ☐ |

---

## 2. Mitra plan purchase / Razorpay mock (**LIVE** · **OWNER**)

| Item | Status |
|---|---|
| Checkout + verify APIs | Yes |
| Mock `pay_mock_*` when `RAZORPAY_MODE=mock` | Yes |
| In-app Razorpay-style sheet (UPI/Card/Netbanking sim) | Yes (mock/test path) |
| Live Razorpay Checkout.js / real PG | **Not wired** — do not expect real bank UI |

| # | Steps | Expected | Pass? |
|---|---|---|---|
| S1 | Profile → Subscription (never purchased) | **No plan** (not a false Basic/Monthly) | ☐ |
| S2 | Update → plan picker | Plans load; coupon optional | ☐ |
| S3 | Select plan (e.g. Basic ₹999) | Overlay portal (not trapped in page scroll). Price + **GST 18%** + total (e.g. ₹1,178.82) | ☐ |
| S4 | Pay → success | Status updates on Profile | ☐ |
| S5 | Create farm gate | `mitra_purchased` true; can create unit | ☐ |
| S6 | **ADMIN** → Platform billing → Payments | Row with `pay_mock_…` | ☐ |
| S7 | **ADMIN** → Subscribers | Owner + plan match | ☐ |
| S8 | **ADMIN** → Leads | Checkout-related events | ☐ |
| S9 | Invalid coupon | Clear error; no false success | ☐ |
| S10 | Demo login → choose plan | Local only; **no** API payment | ☐ |
| S11 | Refund path (after S6) | Request → approve/reject/execute | ☐ |

---

## 3. Market rates (**LIVE**)

| # | Flow | Steps | Expected | Pass? |
|---|---|---|---|---|
| M1 | Home rates | Open home | Eggs / culls / broilers show (not blank forever) | ☐ |
| M2 | Hub preference | Change hub | Rates refresh | ☐ |
| M3 | Rate detail | Open a rate card | Trend / sheet / coverage sensible | ☐ |
| M4 | Market page | Open Market updates | Same live sources | ☐ |
| M5 | Feed card | Home feed | **DEMO** shell OK | ☐ |
| M6 | Raw materials | Home strip | **DEMO** OK | ☐ |
| M7 | Staff publish | **ADMIN**/staff → poultry rates | Y/T/T save; owner sees update | ☐ |
| M8 | District → hubs | Admin rate tools | Hubs load | ☐ |
| M9 | Dashboard location | Owner home | No old multi-step location cascade; hub note / profile location only | ☐ |

---

## 4. Farm Mitra — units & records (**LIVE** · **OWNER**)

| # | Flow | Steps | Expected | Pass? |
|---|---|---|---|---|
| F1 | Plan gate | Owner **without** plan → create farm | Blocked + buy-plan message | ☐ |
| F2 | Create unit | After purchase: add unit (type) | Appears in list | ☐ |
| F3 | List / open | My Farm | Units listed | ☐ |
| F4 | Update unit | Edit allowed fields | Persists | ☐ |
| F5 | Trash | Soft-delete + confirm | In trash; not active | ☐ |
| F6 | Restore | From trash | Back active | ☐ |
| F7 | Purge | Shed **never billed** → gone; shed **with invoices** → **409**, stays in trash | Matches API | ☐ |
| F8 | Record book | Open shed-book | Flock + daily records | ☐ |
| F9 | Daily CRUD | Add / edit / delete day | Persists on reload | ☐ |
| F10 | Hatchery | If type supports | Create / list OK | ☐ |
| F11 | Demo farms | Demo login My Farm | **Local** only | ☐ |

---

## 5. Farm Mitra — billing software (`/billing`) (**LIVE** · **OWNER**)

| # | Flow | Steps | Expected | Pass? |
|---|---|---|---|---|
| B1 | Header layout | Phone + desktop sidebar | Back not glued to title; actions readable | ☐ |
| B2 | Unit picker | Multiple units | Switch refreshes data | ☐ |
| B3 | Profit summary | Unit with sales | Income / expenses / profit | ☐ |
| B4 | Export CSV | Export | Download / share works | ☐ |
| B5 | Create bill | Customer + lines → PDF | Watermarked PDF; share works | ☐ |
| B6 | Invoice lines | Add / remove items | Totals update | ☐ |
| B7 | Sales CRUD | Recent sales | Create / edit / delete | ☐ |
| B8 | Expenses CRUD | Expenses modal | Create / edit / delete | ☐ |
| B9 | GST settings | Settings | GSTIN / rate persist | ☐ |
| B10 | GST slabs | Settings slabs | Create / edit / delete | ☐ |
| B11 | Saved invoices | Ledger | List / open / share | ☐ |
| B12 | Customer role | Customer → billing | Owner-only empty state | ☐ |

---

## 6. Platform billing admin (**ADMIN**)

| # | Flow | Expected | Pass? |
|---|---|---|---|
| P1 | Open Platform billing | Tabs load | ☐ |
| P2 | Subscribers | Rows or empty state | ☐ |
| P3 | Payments | After mock purchase: rows + copy id | ☐ |
| P4 | Leads | Events after checkout attempt | ☐ |
| P5 | Plans create | Appears in owner Profile picker | ☐ |
| P6 | Plans edit | Owner sees update | ☐ |
| P7 | Coupons | Owner can apply at checkout | ☐ |
| P8 | User discount | Checkout pricing reflects | ☐ |
| P9 | Refunds | Request → approve/reject/execute | ☐ |
| P10 | Settings JSON | Save + reload keeps | ☐ |
| P11 | Staff vs admin | Staff: reads OK; manage gated by permissions | ☐ |

---

## 7. Admin people & Mitra reports (**ADMIN**)

| # | Flow | Expected | Pass? |
|---|---|---|---|
| AD1 | Farm reports / Mitra cards | Totals load | ☐ |
| AD2 | People directory | Users listed | ☐ |
| AD3 | Create internal user + OTP | User can log in | ☐ |
| AD4 | Activate / deactivate | Inactive cannot login | ☐ |
| AD5 | Delete user | Cannot login | ☐ |

---

## 8. DEMO modules (smoke — no backend commerce)

| # | Module | Steps | Expected | Pass? |
|---|---|---|---|---|
| D1 | Marketplace shop | Add → Cart → Proceed to pay → gateway sheet → success | Order saved; cart empty | ☐ |
| D2 | Orders next to Cart | Header Orders + Cart | Opens My orders / cart | ☐ |
| D3 | Search + Shop / Sell | Search beside Shop \| Sell | Filters / tabs work; no layout push | ☐ |
| D4 | My orders | Market → Orders | Paid orders + GST total + payment id | ☐ |
| D5 | Sell listing | Sell tab | Local listing OK | ☐ |
| D6 | No duplicate banner | Market feed | No extra “recent orders” banner under tags | ☐ |
| D7 | Services booking | Book service / slot | Appears in demo list | ☐ |
| D8 | Wallet | Open wallet | Balance / referral UI; no real money | ☐ |
| D9 | Home marketplace tiles | Tap previews | Navigate to demo marketplace | ☐ |

---

## 9. Cross-cutting UI / responsive

| # | Check | Where | Expected | Pass? |
|---|---|---|---|---|
| U1 | Phone ~360–440 | Billing, Profile, My Farm, Admin, Market | No glued controls; primary actions visible | ☐ |
| U2 | Desktop + sidebar | Billing header | Back / title / settings spaced | ☐ |
| U3 | Overlay selects | Profile / farm type / hub menus | Modal overlay; does **not** push layout | ☐ |
| U4 | Confirms | Trash / purge / destructive | Cancel safe; confirm works | ☐ |
| U5 | API errors | Bad input / API down | Human message; no silent hang | ☐ |
| U6 | i18n sample | Switch language mid-flow | Critical screens usable | ☐ |
| U7 | Payment overlays | Plan + marketplace pay sheets | Fixed portal overlay; not trapped in scroll | ☐ |

---

## R. Regression pack (run every time before ship)

Minimum set — aim for **~15–25 minutes**:

1. ☐ **0.1–0.6** environment gate  
2. ☐ **A2, A4, A14** login / Google / logout  
3. ☐ **S1–S6** mock plan purchase + admin payment row  
4. ☐ **M1, M3, M7** market read + staff publish  
5. ☐ **F1, F2, F5, F9** plan gate + unit + trash + daily record  
6. ☐ **B1, B5, B7, B9** billing header + PDF + sales + GST  
7. ☐ **P5, P7, P9** plan + coupon + refund  
8. ☐ **D1, D2, D4** marketplace cart → pay → orders  
9. ☐ **U1, U3, U7** phone layout + overlays  

**Full UAT:** all of sections **0–9**.  
**Release:** pack **R** + retest every open **Fail**.

---

## Run log (copy per test)

```text
UAT run — YYYY-MM-DD
Tester:
Target: Local Docker :8088 / Expo :8081
FE URL:
API URL:
Branch / commit:
Roles used: Owner / Admin / Staff / Customer

Pack: Smoke (R) / Full / Release
Result: Pass / Fail
Failed IDs:
Blocked IDs:
Notes:
Ship?: Yes / No
```

| Field | Value |
|---|---|
| Date | |
| Tester | |
| Target | Docker :8088 / Expo :8081 |
| FE URL | |
| API URL | |
| Branch / build | |
| Pack | Smoke / Full / Release |
| Regression pack | Pass / Fail |
| Known fails (IDs) | |
| Ship? | Yes / No |

---

## Quick answers

**Where is the checklist?**  
`dev-frontend/docs/UAT_CHECKLIST.md` — reuse this file every time.

**Local URLs?**  
FE: `http://localhost:8088` or `http://localhost:8081` · API: `http://localhost:8000/api/v1`

**How do I test payments today?**  
`RAZORPAY_MODE=mock` → real owner → Profile → plan → gateway sheet → Admin Payments shows `pay_mock_*`. Marketplace pay is **DEMO** (local orders only).

**Google token rejected?**  
Backend `GOOGLE_CLIENT_ID` must equal FE `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (web client). JS origin must include the FE URL.

**What is live vs demo?**  
See [`FRONTEND_FEATURES_BY_USER_AND_MODULE.md`](./FRONTEND_FEATURES_BY_USER_AND_MODULE.md) Part C / E.
