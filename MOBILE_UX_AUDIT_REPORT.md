# PoulTech Mobile UX Audit Report

| | |
|---|---|
| **App** | PoulTech (Expo / React Native, iOS + Android + web from one codebase) |
| **Code audited** | `dev-frontend`, working tree of `feature/mobile-setup` (based on `feature/mitra-billing-sellable-stock`). This includes the uncommitted phone-header changes (`AppScreenHeader`, hamburger on the left). |
| **Date** | 20 December 2026 |
| **Audit type** | **Source-based audit, with partial visual testing on Android.** No code was changed for this audit. |
| **Scope** | Every route under `app/` and the shared components under `components/` |
| **Status** | The four P0 issues have since been fixed (see the checklist in section 11); the findings below describe the app as audited. |

---

## How to read this report

**Evidence labels.** Each issue is tagged with how it was confirmed.

| Label | Meaning |
|---|---|
| **[Device]** | Seen on the Android emulator (details below). |
| **[Source]** | Confirmed by reading the code. The behaviour follows directly from it, but it was not observed on a device. |
| **[Needs visual test]** | Likely from the code, but not yet observed. Confirm on a device before fixing. |

**Priorities**

| Priority | Meaning |
|---|---|
| **P0 – Critical** | Blocks a task or core navigation on phones, or hides content or actions behind system UI. Fix before release. |
| **P1 – High** | Significant friction, an accessibility gap, a platform-convention problem or a store-readiness risk. Fix in the first improvement cycle. |
| **P2 – Improvement** | Polish, consistency and maintainability. |

**What was and wasn't tested**

| Tested | Not tested (findings for these are marked **[Needs visual test]**) |
|---|---|
| Android emulator: Pixel 6, 1080×2400 px (~411×914 dp), gesture navigation, Expo Go 58, light theme | iOS (simulator or device) |
| Signed in as a test farmer on the local backend: Home, drawer, My Farm, Record book (including "Add daily record"), Bill Book, Marketplace (search, cart, cash-on-delivery order), Services, Wallet, Settings | Narrow phones (320–360 dp), iPhone SE height (667 pt), tablets, web/desktop |
| Login, sign-up and "Continue as Guest" | Android 3-button navigation, large system font sizes, dark mode on every screen, TalkBack/VoiceOver, low-end devices |

**IDs:** each issue has an ID (P0-1, P1-4 …). The same IDs are used in the checklist (§11) and the summary table (§16).

---

## 1. Executive Summary

**Overall mobile readiness: partially ready, about 5/10.**

PoulTech already runs well as a native app on Android:

- Sign-in works.
- The core farm flows work: farms, sheds, daily records with auto-calculation, bills, and Marketplace orders with cash on delivery.
- Headers respect the top safe area, and every screen except Home now shows a title and a back button.
- There is a theme system with light and dark palettes, three languages (English, Hindi, Marathi), and one shared layout hook (`useAppLayout`) for breakpoints.

However, the app is still structured like a responsive website that has been squeezed onto a phone:

1. **Phones have no persistent navigation.** `AppTabBar` returns `null` below 768 dp. Switching sections means going back to Home and opening the ☰ drawer.
2. **Many controls and labels are below platform minimums:**
   - 74 controls are 32–40 dp tall.
   - About 270 text styles are 8–11 pt.
   - None of the 251 `Pressable`s give visual press feedback on native.
3. **Phone-hostile patterns are used for heavy tasks:**
   - Long forms sit in small centred dialogs (`FormModal`).
   - Bill Book is a single long form with Save at the very end.
   - Record book and Bill Book transactions are wide tables that scroll sideways.
4. **The bottom edge and the keyboard are not handled:**
   - The Home rate ticker sits under the gesture bar.
   - The cart button ignores the bottom inset.
   - Modal forms have no keyboard avoidance.
5. **Placeholders and broken paths are exposed:**
   - "Continue as Guest" bounces back to the login screen.
   - Services and Wallet are previews with no backend.
   - 6 of the 8 Farm Mitra tiles are "Coming soon".
   - The bell icon opens Services.

**Issue count: 33 issues. P0: 4 · P1: 17 · P2: 12.**

**Five most important improvements**

1. **Add a bottom tab bar on phones** (reuse `AppTabBar`'s item list), and nest detail screens in stacks so back and swipe-back follow the user's path (P0-1, P1-1).
2. **Handle the bottom safe area and the keyboard properly** (P0-3, P0-4):
   - Inset the ticker and the cart button.
   - Make `FormModal` full-screen on phones, with keyboard avoidance and a sticky action footer.
3. **Set minimums in the design system** (P1-2 – P1-5):
   - 44 pt / 48 dp touch targets.
   - At least 12 pt for meta text and 14–16 pt for body text.
   - Press feedback on every tappable element.
   - A font-scaling policy.
4. **Redesign the three heaviest phone tasks:**
   - Home: put actions first (P1-6).
   - Bill Book: split into sections or steps with a sticky total and Save (P1-7).
   - Record book: show day/week cards instead of a wide table, with list virtualisation (P1-8, P1-15).
5. **Fix or remove guest mode, and stop presenting placeholders as working features:** Services, Wallet, "Coming soon" tiles and the bell (P0-2, P1-12, P1-13).

---

## 2. Existing Application Architecture Overview

### 2.1 Stack

| Area | Technology |
|---|---|
| Framework | Expo SDK 58, React Native 0.88.2, React 19.3, TypeScript 6.0 |
| Routing | Expo Router 58 (file-based). Root `Stack`; `(auth)` and `(tabs)` groups; `company` stack |
| Styling | NativeWind/Tailwind (`tailwind.config.js`) mixed with inline `style` objects. Theme palettes in `store/useThemeStore` (`themeColors(appearance)`) |
| Fonts | Poppins 400/500/600/700 (`@expo-google-fonts/poppins`) |
| State / data | Zustand stores, TanStack Query, axios (`EXPO_PUBLIC_API_URL`) |
| Animation | Reanimated 4.7, RN `Animated` (rate ticker) |
| i18n | `utils/i18n.tsx`: English, Hindi, Marathi (2,760 lines) |
| Other | `expo-haptics` (used only on login), `react-native-safe-area-context`, `expo-status-bar` |
| App config | `app.json`: `orientation: "portrait"`, `userInterfaceStyle: "light"`, `ios.supportsTablet: true`, `android.softwareKeyboardLayoutMode: "resize"` |

Codebase size: about 40,700 lines of TS/TSX. Several screens are very large single files (see §14).

### 2.2 Project structure

```
app/
  _layout.tsx             Root Stack, fonts, theme, StatusBar
  index.tsx               Splash → /(tabs)/dashboard or /(auth)/login
  (auth)/login.tsx        Sign-in, guest entry, settings gear (1,729 lines)
  (auth)/register.tsx     Sign-up + email OTP (602 lines)
  (tabs)/_layout.tsx      Tabs navigator, custom tab bar, phone headers, auth guard
  (tabs)/dashboard.tsx    Home (farmer) / AdminDashboard (admin) (902 lines)
  (tabs)/(farm)/records.tsx    My Farm: farms → farm detail → sheds (1,128)
  (tabs)/(farm)/shed-book.tsx  Record book (1,805)
  (tabs)/(farm)/billing.tsx    Bill Book (2,732)
  (tabs)/(marketplace)/feed.tsx  Marketplace: Shop / Sell / cart / orders (1,590)
  (tabs)/(services)/booking.tsx  Services booking preview (402)
  (tabs)/(wallet)/index.tsx      Wallet preview (209)
  (tabs)/profile.tsx             Settings (1,273)
  (tabs)/market-updates.tsx      Poultry info & updates (246)
  company/                        contact, office, privacy (CompanyScreen)
components/
  ui/          Button, Input, FormModal, ModuleHeader, EmptyState, DateField,
               LanguagePicker, RateChart, RateSparkline, RateTicker, SectionTitle
  navigation/  AppTabBar (sidebar + AppMobileHeader + drawer + AppScreenHeader), ProfileMenu
  marketplace/ CartSheet, MarketProductCard
  market/      RateDetailModal, MarketLocationPrompt, MarketLocationOnboardingModal, MarketHubPicker
  mitra/       FarmMitraModulesGrid, BillBookOverlaySelect, OwnerMitraDashboardPanel
  payments/    PaymentGatewaySheet          subscription/ RazorpayCheckoutModal, PlanPicker
  profile/     LocationCascade, PincodeField, AccountSecurityPanel
  admin/       AdminDashboard, PlatformBillingAdminPanel, PoultryRateAdminPanel, …
utils/         i18n.tsx, dateInput.ts, devLogFilters.ts, …
hooks/         useAppLayout (breakpoints)
```

### 2.3 Screens and phone headers

| Screen | Route / file | Phone header today |
|---|---|---|
| Splash | `app/index.tsx` | None (full-screen, safe-area top + bottom) |
| Login / Sign-up | `app/(auth)/login.tsx`, `register.tsx` | None (in-page hero) |
| Home | `app/(tabs)/dashboard.tsx` | `AppMobileHeader`: ☰, logo, bell, gear |
| My Farm | `(farm)/records.tsx` | `AppScreenHeader` "My Farm" ← Home |
| Record book | `(farm)/shed-book.tsx` (hidden tab) | `AppScreenHeader` "Record book" ← My Farm |
| Bill Book | `(farm)/billing.tsx` (hidden tab) | `AppScreenHeader` "Bill Book" ← Home |
| Marketplace | `(marketplace)/feed.tsx` | `AppScreenHeader` "Marketplace" ← Home |
| Services | `(services)/booking.tsx` | `AppScreenHeader` ← Home |
| Wallet | `(wallet)/index.tsx` | `AppScreenHeader` ← Home |
| Settings | `profile.tsx` (hidden tab) | `AppScreenHeader` "Settings" ← Home |
| Poultry info & updates | `market-updates.tsx` (hidden tab) | `AppScreenHeader` ← Home |
| Company pages | `app/company/*` via `CompanyScreen` | In-page "← Back" (`router.back()`) |
| Admin home | `components/admin/AdminDashboard.tsx` (rendered by `dashboard.tsx:264`) | `AppMobileHeader` |

### 2.4 Navigation model

**Navigator:**

- A single `Tabs` navigator wraps every signed-in screen.
- It has a custom `tabBar` (`AppTabBar`) and uses `backBehavior="initialRoute"` with `anchor: "dashboard"`.
- Detail screens (Settings, Bill Book, Record book, Poultry info) are hidden tabs (`href: null`), not stack screens.

**On wide screens (≥ 768 dp):**

- `AppTabBar` renders a 176 dp left sidebar: Home, My Farm, Market, Services, Wallet.
- `useAppLayout().sidebarVisible` is `width >= 768 && sidebarOpen`.

**On phones (< 768 dp):**

- `AppTabBar` returns `null`, so there is no tab bar.
- Home has a ☰ drawer: a `Modal` that fades in and holds the panel on the left. It lists the five sections plus Settings, Contact Us and Report Issue.
- Every other screen shows a back arrow that goes to a fixed target (`BACK_TO` map, default `/(tabs)/dashboard`).
- Android hardware back follows `initialRoute`, i.e. it goes to Home. `shed-book.tsx` has its own `BackHandler` that goes to My Farm.

**Auth guard:** `(tabs)/_layout.tsx` redirects unauthenticated users to `/(auth)/login`.

### 2.5 Responsive system

| Breakpoint | Where | Effect |
|---|---|---|
| 768 dp | `useAppLayout` (`SIDEBAR_BREAKPOINT`) | Sidebar vs. phone headers |
| 900 dp | `login.tsx` (`isDesktop`) | Split hero + form layout |
| 980 dp | `dashboard.tsx` | Rate cards go from 1 column to 2 columns |
| 760 dp | `market-updates.tsx:146` | Rate cards 1 → 2 columns |
| 600 dp | `market-updates.tsx:193` | Rate stats row vs. column |
| 720 dp | `feed.tsx:996` | Sell listings 1 → 2 columns |
| tablet / wide | `feed.tsx:108` | Product grid 2 → 3 → 4 columns |

Page gutter is 18 dp (`PAGE_GUTTER`). There is no shared "compact" breakpoint for screens under 360 dp.

### 2.6 Theming and styling

- `tailwind.config.js` defines brand colours: cream `#FAF7F0`, primary `#0B2A5B`, accent `#16A34A`, ink, muted, line.
- `themeColors()` provides light and dark palettes (page, card, primary, accent, headerBg, line, overlay, muted …).
- **Drift:** there are 891 hard-coded hex colours (106 distinct). The heaviest files are `billing.tsx` (87), `feed.tsx` (68), `PaymentGatewaySheet.tsx` (60), `RazorpayCheckoutModal.tsx` (58), `SectionTitle.tsx` (42) and `login.tsx` (41). These colours don't change with the theme.

### 2.7 Shared UI components

| Component | Notes relevant to mobile |
|---|---|
| `Button` | Min height 52, radius 14. Good size. No pressed state. |
| `Input` | Min height 52, but the inner `TextInput` is a fixed `height: 50` and font 14. Forces `autoComplete="off"` on Android. |
| `FormModal` | Centred dialog (max width 460/760). Body max height `min(h×0.7, 420)` or `min(h×0.85, 720)`. Close button 36×36. Has `keyboardShouldPersistTaps="handled"` and `onRequestClose`. **No `KeyboardAvoidingView`.** Used by 10 modals. |
| `ModuleHeader` | Large brush-stroke uppercase page title. On phones it now duplicates the header title. |
| `EmptyState` | Icon + title + text + optional action. Used across screens. |
| `RateTicker` | Full-width bar animated in a loop at the bottom of Home. No reduce-motion handling, no bottom inset. |
| `SectionTitle` | Coloured section headings (`CARD_TONES`, 42 hex values). |
| `LanguagePicker`, `DateField`, `RateChart`, `RateSparkline` | Pickers and charts. |
| `AppScreenHeader` / `AppMobileHeader` | Phone headers. Both use `insets.top`. Icon buttons are 40×40. |

### 2.8 Forms, modals and feedback states

- **Keyboard:**
  - `KeyboardAvoidingView` is used only in `login.tsx` and `register.tsx` (iOS `padding`).
  - `keyboardShouldPersistTaps="handled"` is set on 17 ScrollViews in 14 files.
  - The inner ScrollView of `CartSheet` (`maxHeight: 520`, line 216) doesn't set it.
- **Modals:**
  - There are 13 `<Modal>` instances.
  - Two lack `onRequestClose` (Android back does nothing): `PaymentGatewaySheet.tsx:51` and `RazorpayCheckoutModal.tsx:87`.
- **Loading:** `ActivityIndicator` in 16 files. No skeletons.
- **Refresh:** `RefreshControl` (pull to refresh) only on Home and Poultry info. Bill Book refetches on focus.
- **Errors and confirmations:** inline messages, a toast in the tabs layout, 8 `Alert.alert` calls, and `confirmDestructive` with trash/restore in My Farm.
- **Lists:** no `FlatList`, `SectionList` or FlashList anywhere. All lists are `ScrollView` + `map`.

### 2.9 Auth flow

1. The splash (`app/index.tsx`) checks the stored token and replaces the route with Home or Login.
2. Login supports email/password; the OTP banner depends on `isOtpEnabled()`.
3. Sign-up (`register.tsx`) uses correct `keyboardType` and `autoComplete` hints and an OTP step.
4. Google sign-in is commented out for now.
5. "Continue as Guest" is offered but blocked by the tabs auth guard (P0-2).

---

## 3. Overall Mobile Readiness Assessment

### 3.1 Scores by area

Scores are a judgement call, to help prioritise. They are not a measurement.

| Area | Score | Why |
|---|---|---|
| Layout & responsiveness | 6/10 | Breakpoints and a single layout hook exist; cards stack on phones. Wide tables, fixed column widths, and no compact breakpoint under 360 dp. |
| Navigation | 3/10 | No persistent navigation on phones. Detail screens are tabs, so there is no stack history or iOS swipe-back. Bell goes to Services. |
| Touch & interaction | 4/10 | 74 controls 32–40 dp tall, 14 icon buttons 24–36 dp, `hitSlop` in only 7 files, no press feedback on native. |
| Typography & readability | 4/10 | ~100 text styles at 8–10 pt and 168 at 11 pt. No font-scaling policy. Brush-stroke display titles. |
| Forms & keyboard | 5/10 | Auth screens are good (keyboard avoidance, keyboard types). Modal forms lack avoidance; long forms have no sticky actions. |
| Platform conventions | 5/10 | Top safe area handled. Bottom inset missing; two modals ignore Android back; no ripple; portrait-only. |
| Feedback states | 6/10 | Empty states, spinners, toasts, destructive confirmation + restore. No skeletons; pull-to-refresh on only 2 screens. |
| Visual consistency & theming | 6/10 | Clear brand palette and dark mode exist. 891 hard-coded colours undermine both. |
| Accessibility | 5/10 | Good start (195 `accessibilityLabel`, 145 `accessibilityRole`, `accessibilityState` on disabled tiles). Tiny text, small targets, endless animation. |
| Performance | 5/10 | No list virtualisation, 5.5 MB of images, continuous ticker animation. |
| **Overall** | **≈ 5/10** | Works on Android today; needs a navigation and design-system pass before it feels native. |

### 3.2 Behaviour at each width

| Width | Typical devices | What the code produces | Main risks |
|---|---|---|---|
| **320–360 dp** | Small/old Android phones, iPhone SE (1st gen) 320 pt | Phone layout; 18 dp gutters leave 284–324 dp of content | **[Needs visual test]**: header row (☰ + logo + bell + gear) crowding; Services calendar cells ≈ 36–40 dp wide with 10–11 pt numbers; Marketplace 2-column cards ≈ 136–150 dp; Record book toolbar wraps to 2–3 rows; login's 320×320 decorative circle as wide as the screen; Hindi/Marathi labels in chips truncating. |
| **375–390 dp** | iPhone SE 2/3 (375×667), iPhone 13–16 | Phone layout | **[Needs visual test]**: on 667 pt tall screens, a `FormModal` body (max 420) plus the keyboard (~260–300 pt) leaves little visible form; Bill Book Save is several screens down. |
| **400–430 dp** | Pixel 6/7/8, Galaxy S, iPhone Plus/Pro Max | Phone layout | **[Device]** at 411 dp: ticker under the gesture bar, crowded Record book toolbar, sideways tables, duplicate titles, primary Home actions 2–3 screens down. |
| **768–1024 dp** | iPad, Android tablets (portrait only, per `app.json`) | Sidebar (176 dp) + content; login split at ≥ 900; Marketplace 3 columns | **[Needs visual test]**: 768–834 dp leaves ~590–660 dp of content beside the sidebar; Home rate cards stay 1 column until 980 dp; no landscape on tablets. |
| **1280+ dp** | Web/desktop only (native apps are portrait) | Sidebar, Marketplace 4 columns, admin panels designed here | Not tested. Admin and tables are best here. Keep this layout when changing phones (§14). |

---

## 4. Screen-by-Screen UI/UX Audit

Each subsection covers: current layout, issues, what works, recommendations, suggested phone layout, expected improvement and priority.

### 4.1 Splash — `app/index.tsx`

- **Current layout:** full-screen brand splash with `SafeAreaView edges={["top","bottom"]}`. Replaces the route with Home or Login based on the stored token.
- **Issues:**
  - The splash and adaptive icon reuse large PNGs: `splash-icon` is 337 KB and `logo.png` 398 KB (P2-5) **[Source]**.
- **What works:** correct safe-area edges; `replace` (not `push`), so back can't return to the splash.
- **Recommendations:** keep the splash minimal and compress assets. Avoid a second in-app splash after the native splash if one is shown. **[Needs visual test]**
- **Expected improvement:** faster first paint and a smaller bundle.
- **Priority:** P2.

### 4.2 Login — `app/(auth)/login.tsx`

- **Current layout:**
  - Phone: hero area with the brand, a decorative 320×320 absolute circle and a settings gear, then a form card (email, password, show/hide, forgot password, Sign in), "Create account" and "Continue as Guest".
  - At ≥ 900 dp: a split layout.
  - Uses `KeyboardAvoidingView` and a ScrollView with `keyboardShouldPersistTaps="handled"`.
- **Issues:**
  - **P0-2:** "Continue as Guest" calls `router.push("/(tabs)/(marketplace)/feed")`, but the `(tabs)` auth guard redirects straight back to login, so the button appears to do nothing **[Device]**.
  - **P1-14:** `Input` forces `autoComplete="off"` on Android, so Google Password Manager and other autofill services can't offer saved credentials **[Source]**.
  - **P2-11:** the decorative circle (320 dp) and the gear on the hero may crowd or clip on 320–360 dp screens. A settings gear on a sign-in screen is unusual; language is the only setting a signed-out user needs **[Needs visual test]**.
  - 7 text styles at 8–10 pt (P1-4) **[Source]**.
- **What works:** keyboard avoidance; show/hide password; haptic feedback on result (the only haptics in the app); split layout for wide screens.
- **Recommendations:**
  - Fix guest mode (let guests into a read-only Marketplace and rates) or remove the button.
  - Allow `autoComplete="email"` / `"current-password"` on Android.
  - Replace the gear with a compact language selector.
  - Keep Sign in as the first full-width primary button, visible with the keyboard open.
- **Suggested phone layout:**

```
+----------------------------------+
|            [ logo ]              |
|  Welcome back                    |
|  Sign in to manage your farm     |
|                                  |
|  Email                           |
|  [______________________________]|
|  Password                  [show]|
|  [______________________________]|
|                  Forgot password?|
|  [          Sign in            ] |
|                                  |
|  New here?  Create account       |
|  Browse as guest   (if kept)     |
|                                  |
|  Language: English  v            |
+----------------------------------+
```

- **Expected improvement:** a working guest path, faster sign-in through autofill, less clutter on small phones.
- **Priority:** P0 (guest), P1 (autofill), P2 (layout).

### 4.3 Sign-up and OTP — `app/(auth)/register.tsx`

- **Current layout:**
  - A single scrolling form inside `KeyboardAvoidingView`: first and last name, email, phone, password, confirm password, Continue.
  - Then a verification-code step, and a profile step (name, email, phone, farm name) with "Save profile & continue".
- **Issues:**
  - Six fields on one screen with the primary button at the end. On 667 pt screens with the keyboard open, Continue is off-screen until the user scrolls **[Needs visual test]**.
  - The OTP field uses `autoComplete="off"`. `one-time-code` (iOS) / `sms-otp` (Android) would let the code autofill **[Source]**.
- **What works:** correct `keyboardType` (email, phone) and `autoComplete` hints (`name`, `email`, `tel`, `new-password`); keyboard avoidance.
- **Recommendations:**
  - Use `returnKeyType="next"` and focus the next field on submit.
  - Use OTP autofill hints.
  - Optionally split into 2 short steps (account, then contact), with a step indicator.
- **Expected improvement:** fewer taps, fewer abandoned sign-ups.
- **Priority:** P2.

### 4.4 Home (farmer) — `app/(tabs)/dashboard.tsx`

- **Current layout (phone)**, from top to bottom:
  1. `AppMobileHeader`: ☰, logo, bell, gear.
  2. Hero image (`login-hero.jpg`, min height 220) with a 3-line tagline.
  3. "Poultry info and updates": egg and culls rate cards in one column below 980 dp.
  4. Farm Mitra grid: 8 tiles, 6 of them "Coming soon".
  5. Services.
  6. Raw material rates (a long list).
  7. Marketplace.
  8. A full-width animated `RateTicker` pinned to the bottom.
- **Issues:**
  - **P1-6:** the most frequent farm tasks (add daily record, open Record book, make a bill) are 2–3 screens down, below the hero and the rate cards. The culls card showed "N/A N/A N/A" **[Device]**.
  - **P0-3:** the `RateTicker` (`dashboard.tsx:879`) has no bottom inset and sits under the gesture bar. With 3-button navigation it may be fully covered **[Device]** (3-button: **[Needs visual test]**).
  - **P1-16:** the ticker animates in an endless loop with no reduce-motion handling. It also keeps the UI from going idle, which made Android UI Automator hang during testing. Maestro and Espresso tests will hit the same problem **[Device]**.
  - **P1-13:** 6 of the 8 Farm Mitra tiles are disabled "Coming soon" tiles at 48% opacity. They take two thirds of the grid **[Device]**.
  - **P1-12:** the bell icon opens Services (`/(tabs)/(services)/booking`), not notifications **[Source]**.
  - Pull to refresh is present (good). There's no skeleton while rates load (P2-6) **[Source]**.
- **What works:**
  - Clear brand presence.
  - Rate cards are tappable and open `RateDetailModal`.
  - `accessibilityState={{disabled}}` on Coming-soon tiles.
  - Pull to refresh.
- **Recommendations:**
  - Lead with a short greeting, a farm selector and 2–4 primary action tiles.
  - Show rates as a compact horizontal strip with "See all".
  - Collapse "Coming soon" modules into one row ("More tools coming soon").
  - Shrink the hero to a slim banner or move it below the tools.
  - Inset the ticker (or drop it on phones in favour of the rate strip).
  - Respect reduce-motion; pause the animation when the screen is unfocused.
- **Suggested phone layout:**

```
+----------------------------------+
| [=]  PoulTech       (bell) (gear)|
+----------------------------------+
| Hello, <name>        Sai Unit  v |
| +--------------+ +--------------+|
| | + Daily      | | + New bill   ||
| |   record     | |              ||
| +--------------+ +--------------+|
| +--------------+ +--------------+|
| | Record book  | | My orders    ||
| +--------------+ +--------------+|
| Today's rates             See all|
| [Egg 5.60 +0.10] [Culls --] ...->|
| Farm Mitra                       |
| [Record books]  [Bill Book]      |
| More tools coming soon        (i)|
| From the Marketplace      See all|
| [card] [card] [card] ->          |
+----------------------------------+
| Home | Farm | Market | Rates |More|
+----------------------------------+
```

- **Expected improvement:** the main daily task drops from 2–3 scrolls plus a tap to a single tap; less motion and battery use; testable UI.
- **Priority:** P1 (P0 for the ticker inset).

### 4.5 Phone headers and drawer — `components/navigation/AppTabBar.tsx`

- **Current layout:**
  - Home: `AppMobileHeader` with ☰ (left), logo, bell and gear (40×40).
  - The drawer is a fading `Modal`: the left panel lists Home, My Farm, Market, Services and Wallet, plus Settings, Contact Us and Report Issue.
  - Other screens: `AppScreenHeader` (back arrow + title, 62 dp + top inset).
- **Issues:**
  - **P0-1:** phones have no persistent navigation. To go from Marketplace to My Farm takes back → Home → ☰ → My Farm (3 taps plus a context switch). Users on other screens can't see where else they can go **[Device]**.
  - **P1-12:** the bell goes to Services **[Source]**.
  - **P2-2:** "Contact Us" and "Report Issue" open the same screen (`/company/contact`). Settings is reachable three ways (gear, drawer, profile card) **[Source]**.
  - **P2-8:** the drawer fades instead of sliding in from the left, and a white gap appears above the logo in the drawer **[Device]**.
  - 5 text styles at 9–10 pt (plan badge, subtitles) (P1-4) **[Source]**.
- **What works:**
  - Top safe area is respected.
  - The drawer has `onRequestClose` (Android back closes it) and an accessible backdrop label.
  - Header titles are now consistent.
  - The ☰ placement on the left matches Material and common Android apps.
- **Recommendations:**
  - Add a bottom tab bar under 768 dp with 4–5 destinations. Turn the drawer into a "More" tab or a sheet holding Settings, Wallet, Services, Company and Log out.
  - Point the bell at a notifications list (or hide it until there is one).
  - Give "Report Issue" its own form or a pre-filled subject.
  - Slide the drawer in (if kept) and remove the gap.
- **Suggested phone shell:**

```
+----------------------------------+
| (<-)  Screen title      [action] |  AppScreenHeader (Home: logo + bell)
+----------------------------------+
|                                  |
|            content               |
|                                  |
+----------------------------------+
| Home  |  Farm  | Market | Rates |More|  48-56 dp + bottom inset
+----------------------------------+
```

- **Expected improvement:** one tap between any two sections; a predictable mental model; consistency with Material navigation bar and HIG tab bar.
- **Priority:** P0.

### 4.6 My Farm — `app/(tabs)/(farm)/records.tsx`

- **Current layout:**
  - A list of farms. Tapping one opens the farm detail in the same screen (in-page "Back to farms"), with sheds and actions.
  - Add farm opens a large `FormModal`.
  - The trash icon sits next to the row chevron.
- **Issues:**
  - **P1-1:** the farm detail is in-page state, not a route. Android back and the header back both leave My Farm entirely rather than returning to the farm list **[Source]**.
  - **P1-9:** Add farm is a long form in a centred dialog (see §4.17) **[Device]**.
  - **P1-2:** the trash icon next to the chevron is a small target beside a navigation target. Accidental taps are mitigated by confirmation, but the layout invites them **[Device]**.
- **What works:** `confirmDestructive` plus trash/restore; clear farm list; `EmptyState`.
- **Recommendations:**
  - Make the farm detail a stack route (`(farm)/farm/[id]`).
  - Move delete into an overflow menu (⋯) or the detail screen.
  - Show key stats on each farm row.
  - Open Add farm as a full-screen form on phones.
- **Suggested phone layout:**

```
+----------------------------------+
| (<-)  My Farm               [ + ]|
+----------------------------------+
| [ Search farms               ]   |
| +------------------------------+ |
| | Sai Unit                   > | |
| | Layer . 1 shed . 2,000 birds | |
| +------------------------------+ |
| +------------------------------+ |
| | ...                        > | |
| +------------------------------+ |
+----------------------------------+
```

- **Expected improvement:** back behaves as expected; fewer accidental delete prompts.
- **Priority:** P1.

### 4.7 Record book — `app/(tabs)/(farm)/shed-book.tsx`

- **Current layout:**
  - Farm/shed context at the top, then a control row: By week, By month, Close all, Open all, Open PDF, Add record.
  - Below that, a wide data table inside a horizontal `ScrollView` (around line 1149), grouped by week or month.
  - "Add daily record" opens a `FormModal` with auto-calculation. Records can be shared to WhatsApp.
- **Issues:**
  - **P1-8:** the table needs sideways scrolling at every phone width, and column headers scroll away from the row context. The control row is crowded at 411 dp and will wrap at 320–360 dp **[Device]** (narrow widths: **[Needs visual test]**).
  - **P1-15:** every row is rendered with `ScrollView` + `map`. A long-running flock can produce hundreds of rows (seen: 714 days / 102 weeks), with no virtualisation **[Source]**. Slow on low-end devices: **[Needs visual test]**.
  - 9 text styles at 8–10 pt (P1-4) **[Source]**.
  - The Android `BackHandler` goes to My Farm; iOS has no swipe-back (P1-1) **[Source]**.
- **What works:** auto-calculation in the daily record form; WhatsApp share; PDF export; grouping; the in-page back link now shows only with the sidebar.
- **Recommendations:**
  - On phones, render each day as a card with the 4–6 key metrics and an Edit action, and each week/month as a collapsible section header.
  - Keep the full table for tablet and web or as "Table view".
  - Use `SectionList` (built in).
  - Move PDF, Open all and Close all into an overflow menu.
  - Make "Add record" a primary floating or sticky button.
- **Suggested phone layout:**

```
+----------------------------------+
| (<-)  Record book       [PDF][...]|
+----------------------------------+
| Sai Unit > Shed 1             v  |
| [  Day  |  Week  |  Month  ]     |
| Week 51 . 14-20 Dec           v  |
|  +----------------------------+  |
|  | Sat 20 Dec           Edit  |  |
|  | Eggs 1,820    HD% 91.0     |  |
|  | Feed 220 kg   Mortality 1  |  |
|  +----------------------------+  |
|  +----------------------------+  |
|  | Fri 19 Dec           Edit  |  |
|  +----------------------------+  |
|                      [+ Record]  |
+----------------------------------+
```

- **Expected improvement:** readable records without sideways scrolling; a smooth scroll for long flocks; the main action always visible.
- **Priority:** P1.

### 4.8 Bill Book — `app/(tabs)/(farm)/billing.tsx`

- **Current layout:**
  - A single long form: farm, shed, sellable stock (Gunny bags / Eggs / Culls chips), date, customer, address, contact, email, a payment-details warning, rate per bag/kg, quantity bags/kg, hamali, transport, payment-status chips, GST toggle, total, Save.
  - Below it, a transactions table in a horizontal ScrollView (columns 100/115/115/115 dp, 11 pt).
  - "Invoices" view mode.
- **Issues:**
  - **P1-7:** about 17 inputs in one scroll, with the total and Save at the very end. The user can't see the total while editing quantities and rates **[Device]**.
  - Eggs and Culls chips are greyed out with no inline reason (e.g. "No sellable stock yet") **[Device]**.
  - **P1-8:** the transactions table scrolls sideways with 11 pt text **[Device]**.
  - **P2-1:** 87 hard-coded colours, the most of any file **[Source]**.
  - The in-page payment modal (line 1435) is fine. It has `onRequestClose`.
- **What works:** refetch on focus keeps stock current; the payment-details warning; the GST toggle; Invoices view.
- **Recommendations:**
  - Split into 3 short sections or steps: (1) farm and stock, (2) customer, (3) quantities and charges.
  - Add a **sticky footer** that shows the running total and the next or Save button, above the bottom inset and keyboard.
  - Show the reason under disabled chips.
  - Render transactions as cards (date, customer, amount, status badge) with a "Table view" option on tablets.
  - Use numeric keyboards (`decimal-pad`) for rates and quantities.
- **Suggested phone layout:**

```
+----------------------------------+
| (<-)  Bill Book       Invoices > |
+----------------------------------+
| (1) Stock - (2) Customer - (3) Amt |
|  Farm   [ Sai Unit           v ] |
|  Shed   [ Shed 1             v ] |
|  Sell  (Gunny bags) (Eggs) (Culls)|
|         Eggs, Culls: no sellable |
|         stock recorded yet       |
|  Date   [ 20 Dec 2026        v ] |
+----------------------------------+
|  Total  Rs 4,250      [  Next  ] |  sticky, above inset/keyboard
+----------------------------------+
```

- **Expected improvement:** fewer errors, the total always visible, faster billing; less sideways scrolling.
- **Priority:** P1.

### 4.9 Marketplace (Shop/Sell) — `app/(tabs)/(marketplace)/feed.tsx` and `MarketProductCard`

- **Current layout:**
  - Shop/Sell segmented control, search, horizontal category chips, a 2-column product grid (3 on tablet, 4 on wide).
  - A floating 58×58 cart button at `right: 20, bottom: 20` (around `feed.tsx:1060`).
  - Sell listings switch from 1 to 2 columns at 720 dp.
  - Orders list.
- **Issues:**
  - **P0-3:** the cart button ignores the bottom inset (`bottom: 20` on native). It can sit on the gesture area or behind 3-button navigation **[Source]** (3-button: **[Needs visual test]**).
  - At 320–360 dp the 2-column cards are about 136–150 dp wide; long names, prices and Add buttons may wrap or clip **[Needs visual test]**.
  - **P2-3:** orders show US date format; see also the cart copy in §4.10 **[Device]**.
  - Scroll content bottom padding is 16 dp, so the last row can sit under the cart button **[Needs visual test]**.
  - **P2-1:** 68 hard-coded colours **[Source]**.
- **What works:** familiar Shop/Sell pattern; search plus chips; `keyboardShouldPersistTaps` on the main ScrollView; accessible cart button label.
- **Recommendations:**
  - Replace the floating cart button with a sticky "cart bar" (items, total, View cart) above the bottom inset once the cart is non-empty, or put a cart icon with a badge in the header.
  - Add bottom padding equal to the bar height plus the inset.
  - Use local date formats (`toLocaleDateString` with the app language).
- **Suggested phone layout:**

```
+----------------------------------+
| (<-)  Marketplace       [cart 2] |
+----------------------------------+
| [   Shop   |   Sell   ]          |
| [ Search products...          ]  |
| (All) (Feed) (Medicine) (Equip) ->|
| +-------------+ +-------------+  |
| |   image     | |   image     |  |
| | Layer feed  | | Gunny bag   |  |
| | Rs 450      | | Rs 1,200    |  |
| | [  Add  ]   | | [ - 1 + ]   |  |
| +-------------+ +-------------+  |
+----------------------------------+
| 2 items . Rs 1,650  [View cart]  |  sticky, + bottom inset
+----------------------------------+
```

- **Expected improvement:** the cart is always reachable and never covered; content is never hidden behind a floating button.
- **Priority:** P0 (inset), P2 (formats).

### 4.10 Cart and checkout — `components/marketplace/CartSheet.tsx`, `PaymentGatewaySheet`, `RazorpayCheckoutModal`

- **Current layout:**
  - The cart opens in a centred `FormModal` with a nested ScrollView (`maxHeight: 520`, line 216).
  - Quantity steppers are 32×32. Address and payment sections follow, then "Continue to place order" (around line 425).
  - Online payments use `PaymentGatewaySheet` / `RazorpayCheckoutModal`, which are fading modals with up to 90% height.
- **Issues:**
  - **P0-4:** with the keyboard open (address field), the first tap on "Continue to place order" only dismissed the keyboard; a second tap was needed **[Device]**. Likely cause: the inner ScrollView lacks `keyboardShouldPersistTaps="handled"` **[Source]**.
  - **P0-4:** no keyboard avoidance in the modal. On iOS the keyboard can cover the address fields and the CTA **[Needs visual test]**.
  - **P1-11:** `PaymentGatewaySheet` and `RazorpayCheckoutModal` have no `onRequestClose`, so the Android back button does nothing while they are open **[Source]**.
  - **P1-2:** 32×32 quantity steppers **[Source]**.
  - **P2-3:** after a cash-on-delivery order, the confirmation says "Payment done", which is wrong because nothing was paid **[Device]**.
  - **P2-1:** 60 + 58 hard-coded colours in the two payment components **[Source]**.
- **What works:** a clear COD flow; the order is created and listed; payment sheets size themselves to the screen.
- **Recommendations:**
  - On phones, present the cart as a full-height sheet or screen. Pin the total and CTA to the bottom, above the keyboard and inset.
  - Add `keyboardShouldPersistTaps="handled"` to every nested ScrollView.
  - Add `onRequestClose` to both payment modals.
  - Use 44 dp steppers.
  - Fix the COD copy ("Order placed. Pay on delivery").
- **Suggested phone layout:**

```
+----------------------------------+
| (x)  Your cart (2)               |
+----------------------------------+
| Layer feed 50 kg    [ - 1 + ]    |
|                       Rs 450     |
| Gunny bag x10       [ - 1 + ]    |
|                       Rs 1,200   |
| Deliver to                       |
| [ Address line               ]   |
| Payment: Cash on delivery        |
+----------------------------------+
| Total Rs 1,650   [ Place order ] |  pinned above keyboard + inset
+----------------------------------+
```

- **Expected improvement:** a single-tap checkout and predictable back behaviour; fewer abandoned carts.
- **Priority:** P0 (keyboard), P1 (back), P2 (copy).

### 4.11 Services — `app/(tabs)/(services)/booking.tsx`

- **Current layout:**
  - A service picker ("Choose a service" empty state), a month calendar (7 columns at `width: "14.2857%"`, header height 32, day cells 42, 10–11 pt), time slots (min height 38) and a confirm area.
  - The copy says: "Booking isn't connected yet. Your selected date and time are only a preview."
- **Issues:**
  - **P1-13:** this is a placeholder in the main navigation (and behind the bell) **[Device]**.
  - **P1-2 / P1-4:** day cells shrink to about 36–40 dp wide at 320–360 dp with 10–11 pt numbers. Time slots are 38 dp tall **[Source]** (narrow widths: **[Needs visual test]**).
- **What works:** honest copy about the preview state; a clear empty state.
- **Recommendations:**
  - Until the backend exists, either hide Services from the main navigation or show a single "Coming soon – get notified" screen.
  - When built, use a horizontal day strip (48 dp chips) instead of a full month grid on phones, and 44 dp time slots.
- **Expected improvement:** no dead ends; a calendar that's easy to tap.
- **Priority:** P1.

### 4.12 Wallet — `app/(tabs)/(wallet)/index.tsx`

- **Current layout:** a balance card ("—"), "Referral sharing unavailable" and "No wallet activity yet".
- **Issues:** **P1-13:** a placeholder that occupies one of the five main destinations **[Device]**.
- **What works:** empty states instead of fake data.
- **Recommendations:** move it to "More" with a "Coming soon" badge until the backend exists.
- **Priority:** P1.

### 4.13 Settings — `app/(tabs)/profile.tsx`

- **Current layout:**
  - One long page: "My settings" `ModuleHeader` (with Log out), then Profile, Payment details, Password, Language, Appearance, Account security (sessions, change email, deactivate), Subscription and Company.
- **Issues:**
  - **P2-2:** a long single scroll that mixes everyday options (language) with rare and destructive ones (deactivate). Log out is only at the top. Settings has three entry points **[Source]**.
  - **P1-10:** the "My settings" page title duplicates the "Settings" header title **[Device]**.
  - **P2-4:** the header names are inconsistent: "Farm Record Books" vs "Record book", "Farm Mitra" vs "My Farm" **[Source]**. (Corrected: "Settings" is translated in Hindi and Marathi; the earlier version of this report said it was not.)
- **What works:** the in-page "← Dashboard" link is hidden on phones now; the location cascade modals handle Android back; `keyboardShouldPersistTaps` is set.
- **Recommendations:**
  - Use a grouped list that drills into sub-screens (Profile, Payment details, Security, Language, Appearance, Subscription, Support).
  - Put Log out at the end, and Deactivate/Delete last in red.
- **Suggested phone layout:**

```
+----------------------------------+
| (<-)  Settings                   |
+----------------------------------+
| [avatar] Farmer name             |
|          farmer email . Free   > |
| ACCOUNT                          |
|   Profile & farm details       > |
|   Payment details              > |
|   Password & security          > |
| PREFERENCES                      |
|   Language            English  > |
|   Appearance            Light  > |
| PLAN                             |
|   Subscription & billing       > |
| SUPPORT                          |
|   Contact us                   > |
|   Report an issue              > |
|   Privacy policy               > |
| [          Log out             ] |
|   Delete account (red)           |
+----------------------------------+
```

- **Expected improvement:** faster access to common settings; safer placement of destructive actions; matches the Android and iOS Settings mental model.
- **Priority:** P2 (P1 for the duplicate title).

### 4.14 Poultry info & updates — `app/(tabs)/market-updates.tsx` and `RateDetailModal`

- **Current layout:**
  - Rate cards (1 column below 760 dp) with pull to refresh.
  - A selected-rate panel (latest, previous, this month) as a column below 600 dp.
  - `RateDetailModal` (a `FormModal`) shows the chart and details.
- **Issues:**
  - **P1-4:** 6 text styles at 10 pt (units, labels) **[Source]**.
  - **P1-9:** the chart detail lives in a centred dialog with limited height **[Source]**.
- **What works:** pull to refresh; `EmptyState` when there is no data; responsive columns.
- **Recommendations:**
  - Make rate detail a full screen on phones, with a range switch (7D/1M/3M).
  - Use at least 12 pt for units and labels.
  - Show a stale-data timestamp ("Updated 9:30").
- **Priority:** P2 (P1 for type size).

### 4.15 Company pages — `app/company/*` via `components/company/CompanyScreen.tsx`

- **Current layout:** a stack with `headerShown: false`, an in-page "← Back" (`router.back()`, line 44) and a footer.
- **Issues:** **P2-10:** if a company page is opened from a deep link or a cold start with no history, `router.back()` has nowhere to go **[Needs visual test]**. The page also doesn't use the same `AppScreenHeader` as the rest of the app **[Source]**.
- **Recommendations:**
  - Use the shared header.
  - Fall back to `router.replace("/(tabs)/dashboard")` (or login) when `router.canGoBack()` is false.
- **Priority:** P2.

### 4.16 Admin dashboard — `components/admin/*`

- **Current layout:**
  - Dense, desktop-first panels: platform billing, poultry rate admin, raw material rates, internal users, staff tasks.
  - 30 text styles at 8–10 pt in `AdminDashboard` alone.
- **Issues:** **P2-12:** hard to use on phones (tiny text, dense rows, custom dropdown modals) **[Source]**.
- **Recommendations:**
  - Decide whether admins need phone support.
  - If yes, provide KPI cards plus list → detail screens, and raise text to at least 12 pt.
  - If no, show a "Best on a larger screen" hint on phones.
- **Priority:** P2.

### 4.17 Modal forms (cross-screen) — `components/ui/FormModal.tsx`

- **Used by:** Add farm, Add daily record, Cart, Rate detail, Location onboarding and others (10 modals).
- **Issues:**
  - **P1-9:** a centred dialog with 18 dp outer padding. The body is capped at `min(h×0.7, 420)`, so long forms scroll inside a small window. On a 667 pt phone with the keyboard open, very little of the form is visible **[Device]** (small phones: **[Needs visual test]**).
  - **P0-4:** no `KeyboardAvoidingView` **[Source]**.
  - The close button is 36×36 (P1-2) **[Source]**.
- **What works:** `onRequestClose`, `keyboardShouldPersistTaps`, two sizes, a theme overlay colour.
- **Recommendation:** under 768 dp, make `FormModal` a full-screen sheet:
  - Header with close and title.
  - A scrolling body.
  - A sticky footer with the primary action.
  - Wrap it in `KeyboardAvoidingView` (iOS `padding`, Android `height` on edge-to-edge, or none if resize works).
  - Keep the centred dialog for tablet and web.
- **Suggested phone layout:**

```
+----------------------------------+
| (x)  Add daily record            |
+----------------------------------+
| Date      [ 20 Dec 2026       ]  |
| Eggs      [ 1820              ]  |
| Feed (kg) [ 220               ]  |
| Mortality [ 1                 ]  |
| ...  (scrolls)                   |
+----------------------------------+
| [ Cancel ]        [   Save    ]  |  sticky, above keyboard + inset
+----------------------------------+
```

- **Priority:** P0 (keyboard), P1 (layout).

---

## 5. Responsive Design Issues

| # | Issue | Where | Evidence |
|---|---|---|---|
| R1 | No compact breakpoint under 360 dp. Gutters (18) and paddings stay the same on 320 dp screens. | `hooks/useAppLayout`, all screens | [Source] |
| R2 | Wide tables in horizontal ScrollViews at every phone width. | `shed-book.tsx` (~1149), `billing.tsx` transactions | [Device] |
| R3 | Fixed-width columns (100/115/115/115) and fixed-height inputs (`height: 50`) don't adapt to text size or language. | `billing.tsx`, `Input.tsx` | [Source] |
| R4 | Toolbars with 5–6 controls in one row. | Record book controls | [Device] at 411; wraps at 320–360 [Needs visual test] |
| R5 | Calendar cells at 1/7 width become about 36–40 dp on 320–360 dp screens. | `booking.tsx` | [Needs visual test] |
| R6 | 2-column product grid becomes about 136–150 dp per card at 320–360. | `feed.tsx:108` | [Needs visual test] |
| R7 | Decorative 320×320 circle on login as wide as small screens. | `login.tsx` | [Needs visual test] |
| R8 | Home rate cards stay 1 column up to 980 dp. Tablets in portrait (768–834) get a long single column beside the sidebar. | `dashboard.tsx` | [Needs visual test] |
| R9 | Dialog body heights capped at 420 dp regardless of screen height or keyboard. | `FormModal.tsx` | [Source] |
| R10 | Portrait-only on tablets (`app.json` orientation), while `supportsTablet: true`. | `app.json:10,32` | [Source] |
| R11 | Floating and bottom-pinned elements ignore the bottom inset. Scroll content padding (28 dp, or 16 on Marketplace) doesn't add the inset. | `RateTicker`, `feed.tsx`, screen ScrollViews | [Device] ticker; others [Source] |

---

## 6. Navigation & Interaction Issues

| # | Issue | Where | Evidence |
|---|---|---|---|
| N1 (P0-1) | No tab bar or persistent navigation on phones; the drawer is only on Home. | `AppTabBar` returns `null` under 768 dp | [Device] |
| N2 (P1-1) | Detail screens are hidden tabs, so there is no stack history. Back always goes to a fixed target (`BACK_TO`) and Android back goes to Home (`backBehavior="initialRoute"`). iOS has no edge-swipe back on these screens. | `(tabs)/_layout.tsx` | [Source] |
| N3 | In-page states (farm detail in My Farm, Bill Book invoices view) are not routes, so back skips them. | `records.tsx`, `billing.tsx` | [Source] |
| N4 (P0-2) | Guest entry redirects back to login. | `login.tsx`, `(tabs)/_layout.tsx` | [Device] |
| N5 (P1-12) | The bell opens Services. | `AppMobileHeader` | [Source] |
| N6 (P1-11) | Payment modals ignore Android back. | `PaymentGatewaySheet.tsx:51`, `RazorpayCheckoutModal.tsx:87` | [Source] |
| N7 (P1-3) | No press feedback: 251 `Pressable`s, 0 `pressed` styles, 0 `android_ripple`; only 12 `TouchableOpacity`. `hover:` classes work only on web. | App-wide | [Source] |
| N8 (P1-2) | Touch targets below 44 pt / 48 dp: min heights of 32 (×7), 34 (×10), 36 (×26), 38 (×5) and 40 (×26); 14 square icon buttons of 24–36 dp; `hitSlop` in only 7 files. | App-wide (cart steppers 32, `FormModal` close 36, header icons 40) | [Source] |
| N9 (P0-4) | A tap with the keyboard open is swallowed in nested ScrollViews (cart). | `CartSheet.tsx:216` | [Device] |
| N10 | Pull to refresh only on Home and Poultry info. My Farm, Record book, Marketplace and Settings have no manual refresh. | App-wide | [Source] |
| N11 (P2-2) | Duplicate destinations: three ways into Settings; Contact Us = Report Issue. | `AppTabBar` | [Source] |
| N12 (P2-10) | `router.back()` with no history on Company pages. | `CompanyScreen.tsx:44` | [Needs visual test] |

---

## 7. Typography & Visual Design Issues

| # | Issue | Where | Evidence |
|---|---|---|---|
| T1 (P1-4) | About 100 text styles at 8–10 pt and 168 at 11 pt. Platform guidance: body text 14–16 sp (Material) / 17 pt (iOS body); captions not below 11–12. | `AdminDashboard` (30), `shed-book` (9), `booking` (7), `login` (7), `market-updates` (6), `AppTabBar` (5), `billing` (5)… | [Source] |
| T2 (P1-5) | No font-scaling policy: no `maxFontSizeMultiplier` anywhere. With large system text (common for older users), fixed-height inputs (`height: 50`), 32–40 dp chips and single-line headers will clip or overflow. | `Input.tsx`, chips, headers | [Needs visual test] |
| T3 (P1-10) | Duplicate titles on phones: `AppScreenHeader` title plus a large brush-stroke `ModuleHeader` title. | All screens except Home | [Device] |
| T4 | Uppercase brush-stroke display titles are hard to read in Hindi/Marathi and at small sizes. | `ModuleHeader` | [Needs visual test] |
| T5 (P2-1) | 891 hard-coded hex colours (106 distinct) bypass `themeColors`, so dark mode is inconsistent and contrast isn't controlled. | `billing`, `feed`, payments, `SectionTitle`, `login` | [Source] |
| T6 | Low-contrast greys (`#64748B` on white for 11 pt "Coming soon" text, 48% opacity tiles) are below WCAG AA for small text. | `FarmMitraModulesGrid` | [Source] |
| T7 (P2-3) | Copy and format: "Payment done" after a COD order; US date format in orders. | Marketplace | [Device] |
| T8 (P2-4) | "Record book" had no Hindi or Marathi translation (now added). "Settings", "Back" and "Marketplace" are translated in both; an earlier version of this report said they were not. Naming varies: "Farm Record Books" vs "Record book", "Farm Mitra" vs "My Farm". | `(tabs)/_layout.tsx`, `utils/i18n.tsx` | [Source] |
| T9 (P2-5) | 30 images totalling 5.5 MB; `logo.png` 398 KB, `symbols/shop.jpg` 381 KB, `splash-icon` 337 KB. | `assets/images` | [Source] |

---

## 8. Android-Specific Recommendations

1. **Bottom navigation bar** (Material navigation bar): 3–5 destinations, 80 dp tall with labels, plus the gesture inset (P0-1).
2. **Edge-to-edge insets.** SDK 58 apps draw edge-to-edge, so add `useSafeAreaInsets().bottom` to:
   - pinned bars (ticker, sticky footers),
   - floating buttons (cart),
   - the last scroll padding.

   Test with gesture and 3-button navigation (P0-3).
3. **Keyboard.** `softwareKeyboardLayoutMode: "resize"` is set, but under edge-to-edge the window may not resize. Test every modal form on Android 15+. If fields hide, use `KeyboardAvoidingView` with `behavior="height"` in the shared sheet. A dedicated keyboard library would be a new dependency and needs approval (P0-4).
4. **Hardware back:**
   - Add `onRequestClose` to `PaymentGatewaySheet` and `RazorpayCheckoutModal` (P1-11).
   - After moving to stacks, remove the custom `BackHandler` in `shed-book.tsx` and let the stack handle back.
   - Check behaviour with predictive back on Android 14+.
5. **Ripple feedback:** add `android_ripple={{ color: … }}` (or a pressed style) to the shared `Button`, `IconButton` and list rows (P1-3).
6. **48 dp minimum targets** for every icon button, chip and stepper; use `hitSlop` where the visual must stay small (P1-2).
7. **Autofill:** stop forcing `autoComplete="off"` in `Input` on Android. Pass through `email`, `password`, `tel`, `sms-otp` (P1-14).
8. **Font scale:** Android allows up to 200% font scale. Cap dense UI (`maxFontSizeMultiplier` ≈ 1.3–1.5 on chips and tables) and let inputs grow (`minHeight` instead of `height`) (P1-5).
9. **Performance on low-end devices:**
   - Virtualise long lists (`FlatList`/`SectionList`, built in) (P1-15).
   - Compress images (P2-5).
   - Pause the ticker when off-screen or under reduce-motion (P1-16).
10. **Testing:** the endless ticker animation blocks UI Automator idle. Pause it during tests or with reduce-motion so Maestro or Espresso flows can run (P1-16).

## 9. iOS-Specific Recommendations

1. **Tab bar** (HIG): bottom tab bar on iPhone with 4–5 items, plus the home-indicator inset (P0-1).
2. **Swipe back:** put detail screens in `Stack` navigators (e.g. a `(farm)/_layout.tsx` Stack: records → farm detail → record book / bill book) so the edge-swipe works. Hidden tabs can't swipe back (P1-1).
3. **Keyboard:** iOS never resizes the window. `FormModal`, `CartSheet` and the Bill Book need `KeyboardAvoidingView` (`padding`) or a full-screen sheet with a sticky footer (P0-4). **[Needs visual test on iOS]**
4. **Home indicator:** the ticker and cart button need `insets.bottom` (≈ 34 pt on Face ID iPhones) (P0-3).
5. **Dynamic Type:** iOS accessibility sizes go much larger than Android's. Set a per-component `maxFontSizeMultiplier` and test at the largest "Larger Text" setting (P1-5).
6. **Sheets:** prefer native-feeling sheets for cart, rate detail and filters. `Modal` with `presentationStyle="pageSheet"` gives the iOS card sheet with swipe-to-dismiss without new dependencies.
7. **44×44 pt targets** for every tappable element (P1-2).
8. **Appearance:** `app.json` sets `userInterfaceStyle: "light"`, so in the app's dark theme the keyboard, date pickers and alerts stay light. Consider `"automatic"` and wiring the in-app appearance to it (P2-9).
9. **iPad:** `supportsTablet: true` with portrait-only orientation. Confirm App Store requirements for iPad multitasking (all orientations or `UIRequiresFullScreen`) before submission (§14).
10. **Sign-in:** if Google sign-in is re-enabled on iOS, App Store Guideline 4.8 requires also offering Sign in with Apple, or another login option that meets its privacy criteria.
11. **Haptics:** `expo-haptics` is already installed. Add light impact on primary actions (save record, place order) and selection feedback on chips (P2-7).

---

## 10. Recommended Mobile Layouts

### 10.1 App shell (phones, < 768 dp)

```
+----------------------------------+
| status bar (top inset)           |
| [<- or =]  Title        [action] |  56-64 dp header
+----------------------------------+
|                                  |
|   content (ScrollView / List)    |
|   paddingBottom = tabBar + inset |
|                                  |
+----------------------------------+
| Home | Farm | Market | Rates |More|  tab bar + bottom inset
+----------------------------------+
```

Suggested tabs, based on what works today:

| Tab | Contents |
|---|---|
| **Home** | Dashboard |
| **Farm** | My Farm → farm → Record book / Bill Book |
| **Market** | Shop / Sell / Orders |
| **Rates** | Poultry info & updates |
| **More** | Settings, Wallet, Services, Company pages, Log out |

`AppTabBar` already holds the destination list and icons, so the phone bar can reuse it. Keep the 176 dp sidebar at ≥ 768 dp.

### 10.2 Header variants

| Variant | Used on | Contents |
|---|---|---|
| Home | Dashboard | Logo, farm switcher, bell (only when notifications exist), profile |
| Section root | Tab roots (Farm, Market, Rates) | Title + 1–2 actions, no back |
| Detail | Stack children | Back + title + 1 action / overflow ⋯ |

Drop `ModuleHeader` on phones, or turn it into a small subtitle.

### 10.3 Long form (phones)

A full-screen sheet with a sticky footer. Sections or steps for anything over about 8 fields. Numeric keyboards for numbers, `returnKeyType="next"` chaining, and inline errors under fields.

### 10.4 Table → cards

| Breakpoint | Layout |
|---|---|
| < 768 dp | Each row becomes a card with a title line (date or customer), 2–4 key metrics in a 2-column grid, and a status badge and action. |
| ≥ 768 dp | Keep the table. Optional "Table view" toggle on phones for power users. |

### 10.5 Bottom sheet / dialog

| Breakpoint | Presentation |
|---|---|
| < 768 dp | Bottom or page sheet: drag handle (iOS), close button, scroll body, sticky actions. |
| ≥ 768 dp | Centred dialog (current `FormModal`). |

### 10.6 States

| State | Pattern |
|---|---|
| Loading | Skeletons that match the card layout, not full-screen spinners. |
| Empty | Existing `EmptyState`, with a primary action. |
| Error | Inline banner with Retry. |
| Placeholder | One consistent "Coming soon" banner and badge. |

---

## 11. Priority-Wise Improvement Checklist

### P0 – Critical (4)

- [x] **P0-1** Add a bottom tab bar on phones (< 768 dp) by reusing `AppTabBar` items; move the drawer extras to "More". *(AppTabBar, `(tabs)/_layout.tsx`)*
- [x] **P0-2** Fix "Continue as Guest": allow guests into a read-only Marketplace and rates (adjust the auth guard), or remove the button. *(`login.tsx`, `(tabs)/_layout.tsx`)*
- [x] **P0-3** Apply the bottom safe-area inset to `RateTicker`, the Marketplace cart button and the last scroll padding on every screen; test gesture and 3-button navigation. *(`RateTicker`, `feed.tsx`, tab screens)*
- [x] **P0-4** Keyboard: add keyboard avoidance to `FormModal`/`CartSheet`, set `keyboardShouldPersistTaps="handled"` on nested ScrollViews, and pin primary actions above the keyboard. *(`FormModal.tsx`, `CartSheet.tsx`)*

### P1 – High (17)

- [ ] **P1-1** Move detail screens into stacks (Farm: records → farm detail → record book / bill book; Settings sub-pages) for real back history and iOS swipe-back.
- [ ] **P1-2** 44 pt / 48 dp minimum targets: header icons, cart steppers, `FormModal` close, chips, calendar cells, time slots; `hitSlop` on small visuals.
- [ ] **P1-3** Press feedback: ripple on Android and an opacity/scale pressed style on iOS in shared components.
- [ ] **P1-4** Type scale minimums: nothing below 11; meta and captions 12; body 14–16; remove the 8–10 pt styles.
- [ ] **P1-5** Font-scaling policy: `minHeight` instead of fixed `height` in `Input`; `maxFontSizeMultiplier` on dense UI; test at 200% (Android) and AX sizes (iOS).
- [ ] **P1-6** Reorder Home: actions first, compact rates strip, smaller hero; fix the "N/A N/A N/A" culls card.
- [ ] **P1-7** Bill Book: sections or steps, sticky total + Save, reasons under disabled chips, numeric keyboards.
- [ ] **P1-8** Record book and Bill Book transactions: cards on phones; tables on tablet/web; overflow menu for the Record book toolbar.
- [ ] **P1-9** `FormModal`: full-screen sheet on phones with a sticky footer; dialog on tablet/web.
- [ ] **P1-10** Remove the duplicate `ModuleHeader` titles on phones.
- [ ] **P1-11** Add `onRequestClose` to `PaymentGatewaySheet` and `RazorpayCheckoutModal`.
- [ ] **P1-12** Point the bell at notifications, or hide it.
- [ ] **P1-13** Hide or clearly mark placeholders (Services, Wallet, 6 "Coming soon" Farm Mitra tiles) and move them out of the main navigation.
- [ ] **P1-14** Re-enable Android autofill in `Input`; add OTP autofill hints.
- [ ] **P1-15** Virtualise long lists (`SectionList`/`FlatList`) in Record book, Marketplace and transactions.
- [ ] **P1-16** `RateTicker`: respect reduce-motion, pause when unfocused or under test, add the bottom inset.
- [ ] **P1-17** Replace `assets/images/icon.png` (1024×572) with a square 1024×1024 icon (no transparency for iOS); recheck the adaptive icon.

### P2 – Improvements (12)

- [ ] **P2-1** Migrate hard-coded colours to theme tokens (start with `billing`, `feed`, payments, `SectionTitle`, `login`); check dark mode.
- [ ] **P2-2** Settings as a grouped list with sub-screens; one entry point; separate "Report an issue".
- [ ] **P2-3** Fix copy ("Payment done" for COD) and use locale date formats.
- [ ] **P2-4** Unify naming ("Record book" translation added; Settings, Back and Marketplace were already translated).
- [ ] **P2-5** Compress and resize images (WebP or optimised PNG; target < 100 KB for most).
- [ ] **P2-6** Skeleton loaders for Home, My Farm, Marketplace; pull to refresh on all data screens.
- [ ] **P2-7** Haptics on key confirmations and chip selection.
- [ ] **P2-8** Drawer: slide-in animation, remove the top gap (or retire it with P0-1).
- [ ] **P2-9** `userInterfaceStyle: "automatic"` and wire system UI to the in-app theme.
- [ ] **P2-10** `CompanyScreen`: shared header, plus a fallback when `router.canGoBack()` is false.
- [ ] **P2-11** Login: compact language selector instead of the gear; check the decorative circle at 320 dp.
- [ ] **P2-12** Admin on phones: KPI cards + list/detail, or a "use a larger screen" hint.

---

## 12. Suggested Design System Improvements

**Tokens** (one `theme/tokens.ts` consumed by both NativeWind and inline styles)

| Token group | Proposal |
|---|---|
| Type scale | `caption 12/16`, `label 13/18`, `body 15/22`, `bodyLg 16/24`, `title 17/22` (semi-bold), `h2 20/26`, `h1 24/30`. Minimum 12 for any visible text; 11 only for badges, with a `maxFontSizeMultiplier`. |
| Spacing | 4-pt base: 4, 8, 12, 16, 20, 24, 32. Page gutter 16 on < 360 dp, 18–20 otherwise. |
| Touch | `touchMin = 48` (Android) / `44` (iOS), as a single `hitTarget` constant. |
| Radius | 8 (chips), 12 (inputs, cards), 16 (sheets). Today's 14 on buttons is fine but could align with 12 or 16. |
| Colour | Semantic tokens: `surface`, `surfaceAlt`, `onSurface`, `onPrimary`, `success`, `warning`, `danger`, `info`, `chipSelected`, `chipDisabled`, `overlay`. Remove raw hex from screens and add a lint rule to block new ones. |
| Elevation | 0 / 1 (cards) / 2 (sticky bars) / 3 (sheets), mapped to `elevation` on Android and shadow on iOS. |
| Motion | `duration.short 150`, `duration.medium 250`; every looping animation gated by reduce-motion. |

**Components to add or refactor** (no new dependencies required)

| Component | Purpose |
|---|---|
| `ScreenScaffold` | Header + safe areas (top and bottom) + optional sticky footer + keyboard avoidance. Every screen uses it. |
| `BottomTabBar` | Phone variant of `AppTabBar`, same items. |
| `IconButton` | 44/48 target, ripple or pressed state, required `accessibilityLabel`. |
| `Button` | Add pressed, loading and disabled-with-reason states. |
| `ResponsiveSheet` | Full-screen/bottom sheet on phones, centred dialog on ≥ 768 (replaces `FormModal` internals). |
| `StickyFooter` | Total + primary action, aware of keyboard and inset. |
| `ListRow` | Title, subtitle, trailing value or chevron, 56–72 dp; used for Settings, farms, More. |
| `DataCard` | A table row rendered as a card for phones. |
| `SegmentedControl`, `Chip` | 40 dp visual with a 48 target; disabled reason. |
| `Skeleton`, `Banner` (info / coming soon / error with Retry) | Consistent states. |
| `Input` | `minHeight` instead of fixed `height`; pass-through `autoComplete`; error and helper text slots. |

**Accessibility baseline:** every tappable element has a `role` and `label`; text contrast ≥ 4.5:1; font-scaling test at 200%; TalkBack and VoiceOver passes on the main flows.

---

## 13. Recommended Implementation Roadmap

Effort is a rough relative size, not a commitment.

| Phase | Scope | Issues | Size |
|---|---|---|---|
| **0. Quick fixes** | Guest-mode decision; bottom insets (ticker, cart button, scroll padding); `onRequestClose` on payment modals; `keyboardShouldPersistTaps` on nested ScrollViews; bell target; COD copy and date formats; translations; square icon; `Input` autofill | P0-2, P0-3, P1-11, P1-12, P1-14, P1-17, P2-3, P2-4, part of P0-4 | S (1–3 days) |
| **1. Navigation** | Phone bottom tab bar from `AppTabBar`; "More" screen; stacks for Farm and Settings; remove duplicate `ModuleHeader` titles; retire the drawer or keep it as a secondary entry | P0-1, P1-1, P1-10, P1-13, P2-8 | M (≈ 1 week) |
| **2. Design system** | Tokens (type, spacing, touch, colour); `ScreenScaffold`, `IconButton`, `ResponsiveSheet`, `StickyFooter`, `ListRow`; press feedback; font-scaling policy; migrate `FormModal` | P0-4, P1-2 – P1-5, P1-9, P1-16 | M–L (1–2 weeks) |
| **3. Screen redesigns** | Home (actions first); Bill Book (sections + sticky footer); Record book (cards + `SectionList`); Marketplace cart bar + cart sheet; Settings grouped list | P1-6 – P1-8, P1-15, P2-2 | L (2–3 weeks) |
| **4. Polish & QA** | Colour migration and dark mode; skeletons and pull to refresh; haptics; images; Company pages; admin on phones; device matrix (320/375/411/430 dp, iPhone SE, tablet), font scale, TalkBack/VoiceOver, Maestro flows | P2-1, P2-5 – P2-7, P2-9 – P2-12 | M (1–2 weeks) |

Order matters:

- Phase 1 changes navigation, which every later screen relies on.
- Phase 2 gives Phase 3 its building blocks.
- Run the Phase 4 device matrix after Phase 0 and after Phase 3 as well.

---

## 14. Potential Technical Risks

1. **Very large screen files.** `billing.tsx` (2,732 lines), `shed-book.tsx` (1,805), `login.tsx` (1,729), `feed.tsx` (1,590), `profile.tsx` (1,273). Redesigns inside these files risk regressions. Extract sections into components first, with no behaviour change.
2. **Navigation restructure.** Moving hidden tabs into stacks touches:
   - `router.navigate/push` calls and deep links,
   - the `BACK_TO` map and `backBehavior`/`anchor` settings (the anchor warning toast already blocked taps once),
   - `shed-book`'s `BackHandler`,
   - the ≥ 768 dp sidebar used on tablets and web.

   Test both layouts.
3. **Web shares the code.** The app also runs on web (hover classes, `Platform.OS === "web"` branches). Phone changes must keep the ≥ 768 dp layouts intact.
4. **Edge-to-edge and keyboard on Android 15+.** Behaviour of `softwareKeyboardLayoutMode: "resize"` under edge-to-edge must be verified per form. A keyboard or bottom-sheet library could help, but adding one is a new dependency and needs approval.
5. **Theming drift.** 891 hard-coded colours: a partial migration can make dark mode look worse before it looks better. Migrate per screen and check both themes.
6. **Pre-existing TypeScript errors** (10× TS1117 duplicate keys in `utils/i18n.tsx`, 1× TS2554 in `shed-book.tsx:729`). Duplicate translation keys silently override earlier values, and the existing errors can hide new ones. Fix them before large refactors.
7. **Store-readiness:**
   - Non-square app icon (P1-17).
   - iPad portrait-only with `supportsTablet: true`.
   - Account deletion: Apple and Google Play require apps with account creation to offer account deletion. Confirm that "Deactivate" meets this, or add "Delete account".
   - Sign in with Apple if Google sign-in returns on iOS.
8. **Expo Go vs. dev builds.** Google sign-in is commented out because Expo Go can't load its native module. Release testing must use development or production builds, not Expo Go.
9. **UI test automation.** The endless ticker animation blocks UI Automator idle, so it must be pausable before automated phone tests can run.
10. **Placeholder features.** Services and Wallet have no backend. Hiding them changes navigation and marketing expectations, so align with product before Phase 1.

---

## 15. Final Recommendations

1. **Treat phones as the primary layout, not the fallback.** Build the phone shell first: bottom tabs, stacks, safe areas, keyboard. Keep the sidebar layout for ≥ 768 dp.
2. **Fix the four P0s before any visual polish.** They block navigation, the guest path and form completion, and they hide content behind system UI.
3. **Put the design system in place before redesigning screens.** Minimum type, touch targets, press feedback and a responsive sheet will fix many P1 issues across all screens at once.
4. **Redesign the three daily-use farm tasks** (Home, Bill Book, Record book) around one-handed use: primary action reachable, totals always visible, no sideways scrolling.
5. **Be honest about unfinished features.** Hide or clearly badge Services, Wallet and the "Coming soon" modules so the main navigation contains only working destinations.
6. **Close the testing gaps** this audit couldn't cover: iOS, 320–375 dp phones, iPhone SE height, tablets, 3-button navigation, large text, dark mode, TalkBack/VoiceOver. Re-label any **[Needs visual test]** item as verified or dismissed.

---

## 16. Issue Summary Table

| ID | Screen / Component | Issue | Recommended Change | Priority | Expected Impact |
|---|---|---|---|---|---|
| P0-1 | `AppTabBar`, `(tabs)/_layout.tsx` | No persistent navigation on phones; ☰ only on Home **[Device]** | Bottom tab bar under 768 dp with "More"; reuse `AppTabBar` items | P0 | One tap between sections; native feel |
| P0-2 | `login.tsx`, `(tabs)` guard | "Continue as Guest" bounces back to login **[Device]** | Allow a read-only guest scope or remove the button | P0 | Working first-run path |
| P0-3 | `RateTicker`, Marketplace cart button, tab screens | Bottom inset ignored; ticker under gesture bar **[Device]**; cart button `bottom: 20` **[Source]** | Add `insets.bottom` to pinned and floating elements and scroll padding | P0 | No content hidden by system UI |
| P0-4 | `FormModal`, `CartSheet` | No keyboard avoidance; first tap on cart CTA swallowed **[Device]** | Keyboard avoidance, `keyboardShouldPersistTaps` on nested ScrollViews, sticky actions above keyboard | P0 | Forms completable in one pass |
| P1-1 | `(tabs)/_layout.tsx`, `records.tsx` | Detail screens are tabs; no stack history or iOS swipe-back **[Source]** | Stacks for Farm and Settings | P1 | Predictable back on both platforms |
| P1-2 | App-wide (steppers, close, chips, calendar) | 74 controls 32–40 dp; 14 icon buttons 24–36 dp **[Source]** | 44 pt / 48 dp minimum, `hitSlop` | P1 | Fewer mis-taps; accessibility |
| P1-3 | All `Pressable`s | No press feedback on native (0 ripple / pressed styles) **[Source]** | Ripple (Android) and pressed style (iOS) in shared components | P1 | Taps feel responsive |
| P1-4 | App-wide (`AdminDashboard`, `shed-book`, `booking`, `login` …) | ~100 styles at 8–10 pt, 168 at 11 pt **[Source]** | Type scale with 12 pt minimum for meta text | P1 | Readability outdoors and for older users |
| P1-5 | `Input`, chips, headers | No font-scaling policy; fixed `height: 50` inputs **[Needs visual test]** | `minHeight`, `maxFontSizeMultiplier`, large-text testing | P1 | No clipped text at large sizes |
| P1-6 | Home `dashboard.tsx` | Primary tasks 2–3 screens down; culls "N/A N/A N/A" **[Device]** | Actions first, compact rates strip, smaller hero | P1 | Faster daily tasks |
| P1-7 | Bill Book `billing.tsx` | ~17 fields in one scroll; Save at end; disabled chips without reason **[Device]** | Sections or steps, sticky total + Save, inline reasons | P1 | Fewer errors, faster billing |
| P1-8 | Record book, Bill Book transactions | Wide tables scroll sideways; crowded toolbar **[Device]** | Cards on phones, tables on tablet/web, overflow menu | P1 | Readable data without sideways scrolling |
| P1-9 | `FormModal` (10 modals) | Long forms in small centred dialogs (body ≤ 420 dp) **[Device]** | Full-screen sheet on phones, dialog on tablet/web | P1 | More visible form, less nested scrolling |
| P1-10 | `ModuleHeader` + `AppScreenHeader` | Duplicate titles on phones **[Device]** | Hide or shrink `ModuleHeader` on phones | P1 | More content above the fold |
| P1-11 | `PaymentGatewaySheet`, `RazorpayCheckoutModal` | No `onRequestClose`; Android back ignored **[Source]** | Add `onRequestClose` | P1 | Expected back behaviour in checkout |
| P1-12 | `AppMobileHeader` bell | Bell opens Services **[Source]** | Notifications screen or hide the bell | P1 | Icons mean what they show |
| P1-13 | Services, Wallet, `FarmMitraModulesGrid` | Placeholders in main navigation; 6 of 8 tiles "Coming soon" **[Device]** | Move to "More" or a "Coming soon" banner; collapse tiles | P1 | No dead ends |
| P1-14 | `Input` | Android autofill forced off; no OTP autofill **[Source]** | Pass through `autoComplete` hints | P1 | Faster sign-in and sign-up |
| P1-15 | Record book, Marketplace, transactions | No list virtualisation (`ScrollView` + `map`) **[Source]** | `SectionList`/`FlatList` | P1 | Smooth scrolling on low-end Android |
| P1-16 | `RateTicker` | Endless animation, no reduce-motion; blocks UI test idle **[Device]** | Reduce-motion gate, pause when unfocused, inset | P1 | Accessibility, battery, testability |
| P1-17 | `assets/images/icon.png` | Icon is 1024×572, not square **[Source]** | Square 1024×1024 icon; check adaptive icon | P1 | Store-ready icons, no distortion |
| P2-1 | `billing`, `feed`, payments, `SectionTitle`, `login` | 891 hard-coded colours (106 distinct) **[Source]** | Semantic theme tokens + lint rule | P2 | Consistent dark mode and contrast |
| P2-2 | Settings `profile.tsx`, drawer | One long page; 3 entry points; Contact = Report Issue **[Source]** | Grouped list + sub-screens; separate report flow | P2 | Faster settings; safer destructive actions |
| P2-3 | Marketplace / cart | "Payment done" for COD; US dates **[Device]** | Correct copy; locale date format | P2 | Trust and clarity |
| P2-4 | `(tabs)/_layout.tsx`, `i18n.tsx` | "Record book" untranslated (now added); mixed naming **[Source]** | Unify names | P2 | Consistent localised UI |
| P2-5 | `assets/images` | 5.5 MB of images; several 330–400 KB files **[Source]** | Compress and resize | P2 | Smaller app, faster loads |
| P2-6 | Data screens | Spinners only; pull to refresh on 2 screens **[Source]** | Skeletons; pull to refresh everywhere | P2 | Perceived speed |
| P2-7 | Primary actions | Haptics only on login **[Source]** | Light haptics on confirmations | P2 | Tactile confirmation |
| P2-8 | Drawer | Fades instead of sliding; white gap at top **[Device]** | Slide-in, fix gap (or retire with P0-1) | P2 | Polish |
| P2-9 | `app.json` | `userInterfaceStyle: "light"` with in-app dark mode **[Source]** | `"automatic"` + sync | P2 | Dark keyboard and pickers in dark mode |
| P2-10 | `CompanyScreen` | `router.back()` with no history; different header **[Needs visual test]** | Shared header + `canGoBack()` fallback | P2 | No dead back buttons |
| P2-11 | Login hero | Gear on hero; 320 dp decorative circle **[Needs visual test]** | Language selector; check small widths | P2 | Cleaner sign-in on small phones |
| P2-12 | Admin panels | Desktop-first density; 30 tiny text styles **[Source]** | Phone KPI + list/detail, or "larger screen" hint | P2 | Usable admin on the go |

**Totals: P0 = 4 · P1 = 17 · P2 = 12 · overall 33.**
