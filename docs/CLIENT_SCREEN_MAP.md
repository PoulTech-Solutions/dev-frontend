# Farm Mitra / PoulTech Solutions  
## Full screen map (Figma-style)

**Date:** 1 December 2026  
**Purpose:** Complete list of every **page (screen)** and **popup (overlay)** in the app — like a Figma page / frame inventory — so the client can see the full product surface.  
**Audience:** Non-technical stakeholders  
**Companion:** [`CLIENT_PRODUCT_STATUS.md`](./CLIENT_PRODUCT_STATUS.md) (what is live vs preview)

> **Note:** This is a **screen document**, not a `.fig` file. You can paste sections into Figma as frame names, or export this file to PDF/Word for review.

---

## How to read this map

| Term | Meaning |
|---|---|
| **Page** | Full screen the user navigates to (like a Figma page) |
| **Frame** | Main layout on that page |
| **Overlay / popup** | Modal, sheet, or dialog on top of a page |
| **Ready** | Connected to live server |
| **Preview** | UI exists; demo / device-only data |
| **Hidden tab** | Opened from another screen (not in bottom/side menu) |

**Bottom / side menu (5 tabs):** Home · My Farm · Market · Services · Wallet  

**Opened from elsewhere (not in menu):** Profile · Farm billing · Record book · Market updates · Company pages  

---

## App map (overview)

```mermaid
flowchart TB
  subgraph auth [Auth]
    Login[Login]
    Register[Register]
  end

  subgraph tabs [Main tabs]
    Home[Home / Dashboard]
    MyFarm[My Farm]
    MarketTab[Market / Marketplace]
    Services[Services]
    Wallet[Wallet]
  end

  subgraph nested [Opened from tabs]
    Profile[Profile]
    Billing[Farm billing]
    ShedBook[Record book]
    MarketUpdates[Market updates]
    AdminHome[Admin home on Home for staff]
  end

  subgraph company [Company]
    Privacy[Privacy]
    Contact[Contact]
    Office[Office]
  end

  Login --> Home
  Register --> Login
  Home --> Profile
  Home --> MarketUpdates
  Home --> AdminHome
  MyFarm --> ShedBook
  MyFarm --> Billing
  Profile --> Privacy
  Profile --> Contact
  Profile --> Office
```

---

## Page 1 — Auth

### Frame: Login  
**Route:** `/(auth)/login` · **Status:** Ready  

| Area on screen | What user sees |
|---|---|
| Brand / welcome | App welcome copy |
| Email + password | Sign-in form |
| OTP step | 6-digit code from email |
| Google | Continue with Google |
| Remember / restore | Session & reactivate account |
| Language | Hindi / Marathi / English |
| Status banner | Success / error messages |

**Overlays:** none (OTP is same page step)  

---

### Frame: Register  
**Route:** `/(auth)/register` · **Status:** Ready  

| Area | What user sees |
|---|---|
| Signup form | Email, password, verify OTP |
| Role / profile setup | After email verify |
| Link to login | Already have account |

---

## Page 2 — Home (Farm owner / Customer)

### Frame: Home dashboard  
**Route:** `/(tabs)/dashboard` · **Status:** Ready (rates + Mitra summary); feed / marketplace tiles Preview  

| Section | Status | Notes |
|---|---|---|
| Live rate cards (eggs, culls, broilers) | Ready | Tap opens rate detail |
| Hub / location note | Ready | Needs profile location for rates |
| Owner Mitra summary | Ready | Recent sales / profit snapshot |
| Feed rate card | Preview | |
| Raw materials strip | Preview | |
| Marketplace preview tiles | Preview | Opens Market tab |
| Services shortcuts | Preview | Opens Services |
| Billing shortcut | Ready | Opens farm billing |

### Overlay: Rate detail  
**Status:** Ready · Trends, history, hub change  

---

## Page 3 — Home (Staff / Admin)

### Frame: Admin dashboard  
**Same route as Home when role is staff/admin** · **Status:** Ready  

| Section / panel | Status | Popups |
|---|---|---|
| Farm Mitra reports | Ready | — |
| Market rates (live ticker) | Ready | **Manage rates manually** |
| People directory | Ready | **Add staff / admin** (+ OTP) |
| Platform billing | Ready | Plan / coupon / refund / settings forms inside panel |

---

## Page 4 — My Farm

### Frame: Farm units list  
**Route:** `/(tabs)/(farm)/records` · **Tab:** My Farm · **Status:** Ready  

| Area | Status |
|---|---|
| Unit cards | Ready |
| Plan required banner | Ready |
| Trash / restore / delete forever | Ready |
| Shortcut to billing | Ready |

| Overlay | Status |
|---|---|
| **Add farm unit** | Ready |
| **Add shed** | Preview / limited (live mode uses one unit = one book) |

---

### Frame: Record book (shed book)  
**Route:** `/(tabs)/(farm)/shed-book` · **Hidden tab** · **Status:** Ready  

| Area | Status |
|---|---|
| Flock setup summary | Ready |
| Daily record table / sheets | Ready |
| WhatsApp / PDF share | Ready |
| Hatchery batches (if type supports) | Ready |

| Overlay | Status |
|---|---|
| **Flock setup** | Ready |
| **Add / edit daily record** | Ready |
| **Hatchery batch** | Ready |

---

### Frame: Farm billing software  
**Route:** `/(tabs)/(farm)/billing` · **Hidden tab** · **Status:** Ready  

| Area | Status |
|---|---|
| Unit picker | Ready |
| Profit summary | Ready |
| Create invoice + PDF | Ready |
| Export CSV | Ready |

| Overlay | Status |
|---|---|
| **Billing settings** (GST) | Ready |
| **Saved invoices** | Ready |
| **Recent sales** | Ready |
| **Edit sale** | Ready |
| **Expenses** | Ready |
| **Add / edit expense** | Ready |
| **Edit GST slab** | Ready |

---

## Page 5 — Market (Marketplace tab)

### Frame: Marketplace feed  
**Route:** `/(tabs)/(marketplace)/feed` · **Tab:** Market · **Status:** Preview  

| Area | Status |
|---|---|
| Shop / Sell tabs | Preview |
| Search | Preview |
| Product grid | Preview |
| Orders + Cart header | Preview |

| Overlay | Status |
|---|---|
| **Product detail** | Preview |
| **Cart sheet** | Preview |
| **Payment sheet** (cart checkout) | Preview |
| **Add product** (Sell) | Preview |
| **My Orders** (via Orders) | Preview |

---

### Frame: Market updates (rates page)  
**Route:** `/(tabs)/market-updates` · **Hidden tab** · **Status:** Ready  

Live egg / culls / broiler updates for preferred hub (same live sources as Home).

---

## Page 6 — Services

### Frame: Service booking  
**Route:** `/(tabs)/(services)/booking` · **Tab:** Services · **Status:** Preview  

| Area | Status |
|---|---|
| Service list (vaccination, medicine, etc.) | Preview |
| Date / time slots | Preview |
| Demo booking list | Preview |

**Overlays:** booking is on-page (no separate modal catalogue)

---

## Page 7 — Wallet

### Frame: Wallet  
**Route:** `/(tabs)/(wallet)/index` · **Tab:** Wallet · **Status:** Preview  

| Area | Status |
|---|---|
| Balance | Preview |
| Referral code + share | Preview |

---

## Page 8 — Profile & subscription

### Frame: Profile  
**Route:** `/(tabs)/profile` · **Hidden tab** · **Status:** Ready  

| Section | Status | Overlays |
|---|---|---|
| Photo / name / phone / farm / city | Ready | Edit mode on page |
| Location (pincode cascade) | Ready | Inline / prompt |
| Account security | Ready | Email change, sessions, delete on panel |
| **Change password** | Ready | **Password popup** |
| Language / appearance | Ready | Dropdown overlays |
| Subscription / plan card | Ready | Plan picker on page |
| Buy plan payment | Ready (test pay) | **Razorpay-style payment sheet** |
| Company links | Ready | Opens company pages |

---

## Page 9 — Company

| Frame | Route | Status |
|---|---|---|
| Privacy policy | `/company/privacy` | Ready (static) |
| Contact us | `/company/contact` | Ready (static) |
| Office address | `/company/office` | Ready (static) |

---

## Master popup / overlay index

| # | Overlay name | Opens from | Status |
|---|---|---|---|
| 1 | Rate detail | Home rate cards | Ready |
| 2 | Add farm unit | My Farm | Ready |
| 3 | Add shed | My Farm | Preview / limited |
| 4 | Flock setup | Record book | Ready |
| 5 | Add / edit daily record | Record book | Ready |
| 6 | Hatchery batch | Record book | Ready |
| 7 | Billing settings | Farm billing | Ready |
| 8 | Saved invoices | Farm billing | Ready |
| 9 | Recent sales | Farm billing | Ready |
| 10 | Edit sale | Farm billing | Ready |
| 11 | Expenses list | Farm billing | Ready |
| 12 | Add / edit expense | Farm billing | Ready |
| 13 | Edit GST slab | Farm billing | Ready |
| 14 | Change password | Profile | Ready |
| 15 | Plan payment sheet | Profile subscription | Ready (test) |
| 16 | Manage rates manually | Admin home | Ready |
| 17 | Add staff / admin | Admin people | Ready |
| 18 | Product detail | Marketplace | Preview |
| 19 | Cart sheet | Marketplace | Preview |
| 20 | Cart payment sheet | Marketplace | Preview |
| 21 | Add product (Sell) | Marketplace | Preview |
| 22 | Status banners (errors/success) | Many screens | Ready (shared UI) |

---

## Counts (quick)

| Type | Count |
|---|---|
| Main tab screens | 5 |
| Extra / nested screens | 7 (Profile, Billing, Shed book, Market updates, Privacy, Contact, Office) |
| Auth screens | 2 |
| Named overlays (above) | ~22 |
| **Ready** core product screens | Auth, Home rates, Admin, My Farm, Record book, Farm billing, Profile, Market updates |
| **Preview** commerce screens | Marketplace, Services, Wallet |

---

## Suggested Figma page names (if you rebuild in Figma)

Use these as **Figma page** titles so design and product stay aligned:

1. `01 Auth` — Login, Register  
2. `02 Home Owner` — Dashboard + Rate detail  
3. `03 Home Admin` — Admin panels + rate / people / billing overlays  
4. `04 My Farm` — Units + Add unit  
5. `05 Record book` — Sheets + flock / daily / hatchery overlays  
6. `06 Farm billing` — Invoice UI + all billing overlays  
7. `07 Marketplace` — Shop, cart, pay, sell (mark as Preview)  
8. `08 Services` — Booking (Preview)  
9. `09 Wallet` — Wallet (Preview)  
10. `10 Profile` — Profile, security, plan payment  
11. `11 Company` — Privacy, Contact, Office  

---

## Document control

| Item | Detail |
|---|---|
| Source | Current Expo app routes under `dev-frontend/app` |
| Local web | `http://localhost:8088` (Docker) or `http://localhost:8081` (Expo) |
| Update when | New screen or popup ships |

---

*End of screen map.*
