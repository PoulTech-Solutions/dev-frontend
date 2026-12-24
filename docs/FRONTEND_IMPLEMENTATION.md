# Farm Mitra / PoulTech — Frontend Implementation Guide

**Scope:** Expo app in `dev-frontend` wired to FastAPI (`EXPO_PUBLIC_API_URL` → `/api/v1`).  
**Date basis:** Current tree after Mitra + market + platform-billing wire-up.  
**Related:**
- Feature inventory (by user + module + demo vs live): [`FRONTEND_FEATURES_BY_USER_AND_MODULE.md`](./FRONTEND_FEATURES_BY_USER_AND_MODULE.md)
- Auth/market env notes: [`BACKEND_API_MAPPING.md`](./BACKEND_API_MAPPING.md)

This document describes **what each user type can do**, **which screen/modal owns the action**, and the **exact HTTP APIs** used.

---

## 1. Roles and how the UI maps them

| Backend `role` (from `GET /me`) | UI role (`AuthUser.role`) | Who |
|---|---|---|
| `user`, `farm_owner`, `farm_member`, `farmer` | `poultry_owner` | Farm owners / Mitra users |
| `staff`, `admin`, `super_admin` | `admin` | Internal accounts |
| anything else / incomplete customer path | `customer` | Marketplace shopper |

**Also from `GET /me` (stored on `AuthUser`):**

| Field | Meaning for FE |
|---|---|
| `permissions[]` | e.g. `mitra:read`, `mitra:write` — used when present |
| `mitra_purchased` | Plan entitlement; `false` blocks owner Mitra write/create |

**Gate helpers** (`utils/permissions.ts`):

| Helper | Typical roles | Used for |
|---|---|---|
| `canReadMitra` / `canWriteMitra` / `canDeleteMitra` | owner roles + plan + perms | My Farm create / trash / purge |
| `canPurchaseSubscription` | owner roles | Profile plan purchase |
| `canManageMarketRates` | staff, admin, super_admin | Poultry rate admin panel |
| `canReadAdminMitraDashboard` | admin, super_admin | Admin farm reports (`GET /admin/dashboard`) |
| `canListDirectory` / `canManageStaff` / `canManageAdmins` | staff→super_admin ladder | Internal users panel |
| `canManageBillingPlans` / `Coupons` / `Refunds` / `Settings` | admin, super_admin | Platform billing admin tabs |
| `canReadBillingSubscribers` / `canReadBillingLeads` | staff+ | Payments / subscribers / leads |

Live API mode: `EXPO_PUBLIC_USE_MOCK_AUTH=false` and signed-in. Demo/local paths still exist for offline/mock.

---

## 2. Shared shell (all signed-in users)

| Screen / UI | Functionality | APIs |
|---|---|---|
| App session hydrate | Restore tokens, refresh if needed, load profile | `POST /auth/refresh`, `GET /me` |
| Logout | Clear session | `POST /auth/logout` |
| Language | Local + optional profile sync | `PATCH /me/profile` (`preferred_language`) |
| Geo helpers (profile location) | Pincode / state / district / tehsil | See §8 Geo |

---

## 3. Auth flows (pre-app / account)

| Screen | Functionality | Exact APIs |
|---|---|---|
| Login | Email/password challenge → OTP → tokens | `POST /auth/login` → `POST /auth/verify-otp` → `GET /me` |
| Login | Resend OTP | `POST /auth/resend-otp` |
| Login | Refresh | `POST /auth/refresh` |
| Register / signup | Create + verify email | `POST /auth/signup` → `POST /auth/verify-email` |
| Google | ID token login | `POST /auth/google` → `GET /me` |
| Forgot password | Reset flow | `POST /auth/forgot-password` → `POST /auth/reset-password` (+ OTP via verify path) |
| Restore deleted account | Restore challenge / confirm | `POST /auth/restore` → `POST /auth/restore/confirm` |

---

## 4. Poultry owner (`poultry_owner`) — Farm Mitra

Requires live API + owner role. Write paths also need `mitra_purchased !== false` and `mitra:write` when permissions are returned.

### 4.1 Home dashboard — `app/(tabs)/dashboard.tsx`

| Feature | UI | APIs |
|---|---|---|
| Live egg / cull / broiler cards + ticker | Rate cards on home | `GET /market/dashboard` |
| Owner Mitra summary (recent sales capped) | `OwnerMitraDashboardPanel` | `GET /mitra/dashboard?recent_limit=3` |
| Open rate history | **Rate Detail Modal** | See §4.1.1 |

#### 4.1.1 Modal: Rate Detail (`components/market/RateDetailModal.tsx`)

Opened from dashboard rate cards (eggs / culls / broilers).

| Functionality | Exact APIs |
|---|---|
| List hubs / zones | `GET /market/zones` |
| Dashboard for selected zone | `GET /market/dashboard?zone=` |
| Save preferred zone | `PATCH /market/zone-preference` `{ zone }` |
| Egg coverage filters | `GET /market/eggs/coverage?zone=` |
| Poultry coverage | `GET /market/poultry/coverage?product=&zone=` |
| Trend chart (days/month/year) | Eggs: `GET /market/eggs/trend` · Poultry: `GET /market/poultry/trend` |
| Month sheet (history) | Eggs: `GET /market/eggs/sheet` · Poultry: `GET /market/poultry/sheet` |
| IST Y/T/T triplet (live sheet, staleTime 0) | Same sheet endpoints for current IST year/month with FE “triplet” refetch |

---

### 4.2 My Farm — `app/(tabs)/(farm)/records.tsx`

| Feature | UI | APIs / notes |
|---|---|---|
| List farm units | Cards | `GET /mitra/units` (via `loadMitraFarms`) |
| Farm type catalog + unit cap | Type chips in create modal | `GET /mitra/farm-types` |
| Plan gate banner | Shown if `mitra_purchased === false` | Entitlement from `GET /me` |
| Open record book | Navigates to shed-book | — |
| Billing shortcut | Module option → billing | — |
| Trash list | Restore / bill history / purge | `GET /mitra/units/trash` |
| Bill history (trashed shed) | Read-only modal | `GET /mitra/units/{unitId}/billing` |
| Move to trash | Trash icon (after confirm) | `DELETE /mitra/units/{unitId}` |
| Restore | Trash row | `POST /mitra/units/{unitId}/restore` |
| Purge forever | Blocked if bills exist | `DELETE /mitra/units/{unitId}/purge` → **409** `mitra_unit_billing_blocks_purge` |

#### 4.2.1 Modal: Add farm unit

| Field / action | API |
|---|---|
| Create unit (name, type, phone, state, district, place, birds placed) | `POST /mitra/units` |
| Type picker | `FarmUnitTypeSelect` + `GET /mitra/farm-types` (fallback local enum) |
| Errors | Maps `mitra_not_purchased`, `mitra_unit_cap`, `permission_required`, etc. |

#### 4.2.2 Modal: Add shed

**Local / offline only** when live API is off. On live Mitra, pressing add-shed redirects to **Add farm unit** (backend units are flat — no nested sheds API).

---

### 4.3 Record book — `app/(tabs)/(farm)/shed-book.tsx`

| Feature | Modal / UI | Exact APIs |
|---|---|---|
| Load unit + daily history | Screen | `GET /mitra/units/{unitId}`, `GET /mitra/units/{unitId}/daily-records` (paged via adapter) |
| Flock setup (hatch date, birds, proprietor) | **Flock setup** modal | `PATCH /mitra/units/{unitId}` then reload daily |
| Add / edit daily record | **Add/Edit daily record** modal | Create/upsert: `PUT /mitra/units/{unitId}/daily-records` · Edit by id: `PATCH /mitra/units/{unitId}/daily-records/{recordId}` |
| Delete daily record | Row action | `DELETE /mitra/units/{unitId}/daily-records/{recordId}` |
| Hatchery batches list / save | **Hatchery batch** modal | `GET/POST /mitra/units/{unitId}/hatchery-batches`, `PATCH .../hatchery-batches/{batchId}` |
| Delete hatchery batch | Row action | `DELETE /mitra/units/{unitId}/hatchery-batches/{batchId}` |

Daily payload shape is type-aware (`mitraDailyProfiles` → `data` JSON on the record).

---

### 4.4 Billing software — `app/(tabs)/(farm)/billing.tsx`

| Feature | UI | Exact APIs |
|---|---|---|
| Unit selector | Header / picker | `GET /mitra/units` |
| Profit strip | Summary cards | `GET /mitra/units/{unitId}/profit-summary` |
| Create invoice + PDF | Main composer | `POST /mitra/units/{unitId}/billing` with customer id/code, farm prior; PDF client-side |
| Customers / prior card | Party + farm prior lines | `GET/POST /mitra/billing-customers`, `GET /mitra/farms/{farmId}/billing-customer-prior` |
| Cancel invoice | Void (restores rolled prior) | `POST /mitra/units/{unitId}/billing/void` |
| CSV export | Shortcut | `GET /mitra/units/{unitId}/export?format=csv&include_daily=true` |
| Recent sales list | **Recent sales** modal | `GET /mitra/units/{unitId}/billing` |
| Edit sale | **Edit sale** modal | `PATCH /mitra/units/{unitId}/billing/{saleId}` |
| Delete sale line | Not used (audit) | API returns **409** `mitra_billing_use_void` — use void |
| Expenses list | **Expenses** modal | `GET /mitra/units/{unitId}/expenses` |
| Add expense | **Add expense** modal | `POST /mitra/units/{unitId}/expenses` |
| Edit expense | **Edit expense** modal | `PATCH /mitra/units/{unitId}/expenses/{expenseId}` |
| Delete expense | Row action | `DELETE /mitra/units/{unitId}/expenses/{expenseId}` |
| Saved invoices | **Saved invoices** modal | Live: grouped from billing sales; offline: local invoice storage |
| Billing settings | **Billing settings** modal | See below |

#### 4.4.1 Modal: Billing settings

| Functionality | Exact APIs |
|---|---|
| Load unit GST settings | `GET /mitra/units/{unitId}/billing-settings` |
| Save GSTIN / state / default rate | `PUT /mitra/units/{unitId}/billing-settings` |
| List GST slabs | `GET /mitra/gst-rate-slabs` |
| Add slab | `POST /mitra/gst-rate-slabs` |
| Edit slab | Opens **Edit GST slab** → `PATCH /mitra/gst-rate-slabs/{slabId}` |
| Delete slab | `DELETE /mitra/gst-rate-slabs/{slabId}` |

#### 4.4.2 Billing modals summary

| Modal title | Purpose | APIs |
|---|---|---|
| Billing settings | Unit GST + HSN slabs | `GET/PUT .../billing-settings`, `GET/POST/PATCH/DELETE /mitra/gst-rate-slabs` |
| Saved invoices | View / share PDFs | Billing list + local PDF helpers |
| Recent sales | Browse / edit / void | `GET/PATCH .../billing`, `POST .../billing/void` |
| Expenses | List + open add/edit | `GET/POST/PATCH/DELETE .../expenses` |
| Edit sale | Update buyer/item/qty/rate/date | `PATCH .../billing/{saleId}` |
| Add / Edit expense | Create or update expense | `POST` or `PATCH .../expenses` |
| Edit GST slab | Update HSN/label/rate/active | `PATCH /mitra/gst-rate-slabs/{slabId}` |

---

### 4.5 Profile — plans & account (owner)

| Feature | UI | Exact APIs |
|---|---|---|
| Edit profile / location | Profile form + `LocationCascade` / `PincodeField` | `PATCH /me/profile`; geo endpoints §8 |
| View / buy Mitra plans | Inline **PlanPicker** | `GET /billing/plans`, `GET /billing/subscription`, purchase: `POST /billing/leads/event` → `POST /billing/checkout` → `POST /billing/checkout/verify` (mock path), then refresh `GET /me` |
| Account security | `AccountSecurityPanel` | See §4.5.1 |

#### 4.5.1 Account security panel

| Action | Exact APIs |
|---|---|
| List sessions | `GET /me/sessions` |
| Revoke session | `DELETE /me/sessions/{sessionId}` |
| Change email | `POST /me/email` → `POST /me/email/confirm` |
| Change password | `POST /auth/password/change` |
| Delete account | `DELETE /me` `{ password }` |

---

### 4.6 Market updates — `app/(tabs)/market-updates.tsx`

| Feature | APIs |
|---|---|
| Live rates for preferred/resolved zone | `GET /market/dashboard` |
| (Compare helpers available in service) | `GET /market/eggs/cities-today`, `GET /market/eggs/compare?zones=` |

---

## 5. Customer (`customer`)

| Area | Behaviour | APIs |
|---|---|---|
| My Farm | Empty / “for farm owners” message | No Mitra writes |
| Billing / shed-book | Not the owner workflow | — |
| Marketplace feed / cart | **Local demo** product + cart sheet | **No backend commerce APIs yet** |
| Market rates | Can view if authenticated | `GET /market/dashboard` (auth required) |

---

## 6. Internal users (`staff` / `admin` / `super_admin`)

Home/dashboard routes to **Admin dashboard** (`components/admin/AdminDashboard.tsx`).

### 6.1 Admin farm reports

| Feature | Gate | API |
|---|---|---|
| Aggregated farms / sales / expenses | `canReadAdminMitraDashboard` | `GET /admin/dashboard?sales_limit=` |

### 6.2 Internal users panel — `InternalUsersPanel`

| Feature | Modal / UI | Exact APIs | Gate |
|---|---|---|---|
| List staff/admins | Table | `GET /admin/users` | `canListDirectory` |
| Create internal user | **Create user** modal (email OTP) | `POST /admin/users` → `POST /admin/users/verify` | `canManageStaff` (+ admin role rules) |
| Activate / deactivate | Row toggle | `PATCH /admin/users/{userId}` `{ is_active }` | manage staff |
| Delete user | Row action | `DELETE /admin/users/{userId}` | manage staff / admins |

### 6.3 Poultry rates panel — `PoultryRateAdminPanel`

| Feature | UI | Exact APIs | Gate |
|---|---|---|---|
| Live preview ticker | Panel | `GET /market/dashboard`, `GET /market/zones` | `canManageMarketRates` |
| District → hub picker | Searchable select (overlay Modal) | `GET /market/admin/district-hubs?q=&hub=&limit=` | same |
| Read current Y/T/T rates | Inside manage modal | `GET /market/admin/poultry-rates?product=&zone=` | same |
| Save rates (optional apply all hubs) | **Manage rates manually** FormModal | `PUT /market/admin/poultry-rates` body: `{ product, zone, today?, yesterday?, tomorrow?, apply_all_zones? }` | same |

#### 6.3.1 Modal: Manage rates manually

| Control | Behaviour | API |
|---|---|---|
| District search | Maps district → NECC hub | `GET /market/admin/district-hubs` |
| Product culls / broilers | Switches product | — |
| Yesterday / Today / Tomorrow fields | Respects `*_editable` / carried flags from GET | GET then PUT poultry-rates |
| Apply all zones | Sets `apply_all_zones: true` | PUT |

### 6.4 Platform billing admin — `PlatformBillingAdminPanel`

Tabs (role-gated):

| Tab | Functionality | Exact APIs |
|---|---|---|
| Subscribers | List subscriptions | `GET /billing/admin/subscribers` |
| Payments | List payments (copy payment id for refunds) | `GET /billing/admin/payments` |
| Plans | Create plan + list | `GET /billing/admin/plans`, `POST /billing/admin/plans` |
| Coupons | Create percent-off coupon | `POST /billing/admin/coupons` |
| Refunds | Request refund; reject; execute | `GET/POST /billing/admin/refund-requests`, `POST .../{id}/reject`, `POST .../{id}/execute` |
| Leads | Checkout funnel events | `GET /billing/admin/leads` |
| Settings | Read/patch JSON setting key `platform` | `GET /billing/admin/settings/{key}`, `PATCH /billing/admin/settings/{key}` `{ value }` |

Note: Approve refund (`POST .../approve`) is exposed in the service layer; the panel currently emphasizes request / reject / execute.

---

## 7. Modal catalogue (quick index)

| Modal / overlay | File | Primary user | Key APIs |
|---|---|---|---|
| Rate Detail | `components/market/RateDetailModal.tsx` | Owner / any authed | `/market/dashboard`, zones, trend, sheet, zone-preference |
| Add farm unit | `records.tsx` | Owner | `POST /mitra/units`, `GET /mitra/farm-types` |
| Add shed | `records.tsx` | Offline only | Local storage |
| Flock setup | `shed-book.tsx` | Owner | `PATCH /mitra/units/{id}` |
| Add/Edit daily record | `shed-book.tsx` | Owner | `PUT/PATCH/DELETE .../daily-records` |
| Hatchery batch | `shed-book.tsx` | Owner (hatchery) | `.../hatchery-batches` |
| Billing settings | `billing.tsx` | Owner | billing-settings + gst-rate-slabs |
| Saved invoices / Recent sales / Expenses | `billing.tsx` | Owner | unit billing + expenses |
| Edit sale | `billing.tsx` | Owner | `PATCH .../billing/{saleId}` |
| Add/Edit expense | `billing.tsx` | Owner | `POST/PATCH .../expenses` |
| Edit GST slab | `billing.tsx` | Owner | `PATCH /mitra/gst-rate-slabs/{id}` |
| Manage rates manually | `PoultryRateAdminPanel.tsx` | Staff+ | district-hubs + poultry-rates |
| District / product searchable menus | Overlay `Modal` in poultry admin | Staff+ | district-hubs |
| Create internal user | `InternalUsersPanel.tsx` | Admin+ | `/admin/users` + verify |
| Product detail / Add product / Cart sheet | Marketplace | Customer demo | **No API** |
| Profile language / plan picker | Profile (inline, not always FormModal) | Owner | `/billing/*`, `/me` |

Shared chrome: `components/ui/FormModal.tsx` (scrollable overlay, close outside card).

---

## 8. Full API inventory by service file

Base path: `{EXPO_PUBLIC_API_URL}` (includes `/api/v1`).

### 8.1 Auth & me — `services/authService.ts`

| Method | Path |
|---|---|
| POST | `/auth/signup` |
| POST | `/auth/verify-email` |
| POST | `/auth/resend-otp` |
| POST | `/auth/login` |
| POST | `/auth/verify-otp` |
| POST | `/auth/refresh` |
| POST | `/auth/logout` |
| POST | `/auth/google` |
| POST | `/auth/password/change` |
| POST | `/auth/forgot-password` |
| POST | `/auth/reset-password` |
| POST | `/auth/restore` |
| POST | `/auth/restore/confirm` |
| GET | `/me` |
| PATCH | `/me/profile` |
| POST | `/me/email` |
| POST | `/me/email/confirm` |
| GET | `/me/sessions` |
| DELETE | `/me/sessions/{sessionId}` |
| DELETE | `/me` |

### 8.2 Geo — `services/geoService.ts`

| Method | Path |
|---|---|
| GET | `/geo/pincodes/search` |
| GET | `/geo/pincodes/{pincode}` |
| GET | `/geo/pincodes` |
| GET | `/geo/states` |
| GET | `/geo/districts` |
| GET | `/geo/tehsils` |
| GET | `/geo/offices` |

### 8.3 Market — `services/marketService.ts`

| Method | Path |
|---|---|
| GET | `/market/dashboard` |
| GET | `/market/zones` |
| PATCH | `/market/zone-preference` |
| GET | `/market/eggs/trend` |
| GET | `/market/eggs/coverage` |
| GET | `/market/eggs/sheet` |
| GET | `/market/eggs/cities-today` |
| GET | `/market/eggs/compare` |
| GET | `/market/poultry/coverage` |
| GET | `/market/poultry/trend` |
| GET | `/market/poultry/sheet` |
| GET | `/market/admin/district-hubs` |
| GET | `/market/admin/poultry-rates` |
| PUT | `/market/admin/poultry-rates` |

### 8.4 Mitra — `services/mitraService.ts`

| Method | Path |
|---|---|
| GET | `/mitra/farm-types` |
| GET | `/mitra/dashboard` |
| GET | `/mitra/units` |
| GET | `/mitra/units/{unitId}` |
| POST | `/mitra/units` |
| PATCH | `/mitra/units/{unitId}` |
| DELETE | `/mitra/units/{unitId}` |
| GET | `/mitra/units/trash` |
| POST | `/mitra/units/{unitId}/restore` |
| DELETE | `/mitra/units/{unitId}/purge` |
| GET | `/mitra/units/{unitId}/daily-records` |
| PUT | `/mitra/units/{unitId}/daily-records` |
| PATCH | `/mitra/units/{unitId}/daily-records/{recordId}` |
| DELETE | `/mitra/units/{unitId}/daily-records/{recordId}` |
| GET/POST | `/mitra/units/{unitId}/hatchery-batches` |
| PATCH/DELETE | `/mitra/units/{unitId}/hatchery-batches/{batchId}` |
| GET/PUT | `/mitra/units/{unitId}/billing-settings` |
| GET/POST | `/mitra/gst-rate-slabs` |
| PATCH/DELETE | `/mitra/gst-rate-slabs/{slabId}` |
| GET/POST | `/mitra/units/{unitId}/billing` |
| PATCH/DELETE | `/mitra/units/{unitId}/billing/{saleId}` |
| GET/POST | `/mitra/units/{unitId}/expenses` |
| PATCH/DELETE | `/mitra/units/{unitId}/expenses/{expenseId}` |
| GET | `/mitra/units/{unitId}/profit-summary` |
| GET | `/mitra/units/{unitId}/export` |

### 8.5 Admin directory / Mitra admin — `services/adminService.ts`

| Method | Path |
|---|---|
| GET | `/admin/users` |
| POST | `/admin/users` |
| POST | `/admin/users/verify` |
| PATCH | `/admin/users/{userId}` |
| DELETE | `/admin/users/{userId}` |
| GET | `/admin/dashboard` |

### 8.6 Platform billing — `services/platformBillingService.ts`

| Method | Path |
|---|---|
| GET | `/billing/plans` |
| GET | `/billing/subscription` |
| POST | `/billing/leads/event` |
| POST | `/billing/checkout` |
| POST | `/billing/checkout/verify` |
| GET | `/billing/admin/plans` |
| POST | `/billing/admin/plans` |
| GET | `/billing/admin/subscribers` |
| GET | `/billing/admin/payments` |
| GET | `/billing/admin/leads` |
| POST | `/billing/admin/coupons` |
| GET/POST | `/billing/admin/refund-requests` |
| POST | `/billing/admin/refund-requests/{id}/approve` |
| POST | `/billing/admin/refund-requests/{id}/reject` |
| POST | `/billing/admin/refund-requests/{id}/execute` |
| GET/PATCH | `/billing/admin/settings/{key}` |

---

## 9. Not wired to backend (still local / demo)

| Area | Status |
|---|---|
| Marketplace products, cart, checkout | Local demo UI only |
| Wallet tab | Not Mitra platform billing |
| Services booking | Local / placeholder UX |
| Feed rate card on market | Demo store only (eggs/culls/broilers are live) |
| Nested sheds under one unit (live mode) | Not supported by Mitra API — one unit = one record book |
| Live Razorpay UI | Mock checkout/verify path when API `mock_mode` |

---

## 10. Key source files

| Concern | Path |
|---|---|
| Auth mapping (`permissions`, `mitra_purchased`) | `services/authMapper.ts`, `store/useAuthStore.ts` |
| Permission gates | `utils/permissions.ts` |
| Mitra API client | `services/mitraService.ts`, `hooks/useMitra.ts` |
| Farm ↔ UI adapter | `services/mitraFarmAdapter.ts` |
| Market API + IST helpers | `services/marketService.ts`, `hooks/useMarketDashboard.ts` |
| Platform billing | `services/platformBillingService.ts`, `hooks/usePlatformBilling.ts` |
| Confirm deletes | `utils/confirmDialog.ts` |
| Mitra user-facing errors | `utils/apiErrors.ts` → `formatMitraUserMessage` |

---

## 11. Typical owner happy path (API sequence)

1. `POST /auth/login` → `POST /auth/verify-otp` → `GET /me` (`mitra_purchased`, `permissions`)
2. If no plan: Profile → `GET /billing/plans` → checkout/verify → `GET /me` again  
3. My Farm → `GET /mitra/farm-types` → `POST /mitra/units`  
4. Shed book → `PUT /mitra/units/{id}/daily-records`  
5. Billing → `POST /mitra/units/{id}/billing` / expenses; settings via `PUT .../billing-settings`  
6. Home → `GET /mitra/dashboard` + `GET /market/dashboard`
