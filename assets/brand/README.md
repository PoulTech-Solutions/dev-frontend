# Poultech logo files

**Approved app logo (2026-12-23):** the client's green-border tile, `logo-app-tile-*.png` (transparent outside the tile) and `logo-app-tile-white-bg-1024.png`. It is used for the app icon, Android/iOS icon sets, favicon, install icons, native splash and the loading screen. The nav bar, login and invoice still use the horizontal logo + name (`logo-wordmark.png`) and the invoice banner. The `logo-full-*` / `logo-mark-*` files below are the earlier plain versions, kept for print.

Two versions of the logo:
- **Full logo**: rooster + "POULTECH SOLUTION". Use it where it shows large (splash, login, invoices, store listings, marketing).
- **Mark**: rooster + chart, no text. Use it for anything small (app icons, favicon, sidebar). The text can't be read below about 120 px.

The rooster's body is white, so always put the logo on white or on a white tile. Never use it transparent on a dark background.

## Masters (this folder)
logo-horizontal.png (rooster + name, no tagline), banner-with-services.png (full banner on white).
logo-full-{256,512,1024,2048}.png, logo-mark-{256,512,1024,2048}.png, all on white.

## Used by the app now (assets/images)
| File | Used for |
|---|---|
| logo.png | Sidebar/top bar logo (web + app), native splash image (app.json), PDF invoice logo |
| logo-mark.png | Loading screen (app/index.tsx), login page hero |
| logo-mark-light.png | Login form header |
| logo-full.png | Full logo, ready for login/about/invoice header if wanted |
| icon.png | App icon (app.json "icon"; Expo builds the iOS icon from it) |
| splash-icon.png | Android adaptive icon foreground (background #FFFFFF in app.json) |
| favicon-mark.png | Web favicon (app.json web.favicon) |
| logo-wordmark.png | Horizontal logo (rooster + name) in the top header, mobile menu and sidebar, via components/brand/BrandWordmark.tsx |
| invoice-footer.jpg | Banner (logo, tagline, services) at the foot of every PDF invoice. No watermark; the header shows only the farm's own details |

## Web (public/)
favicon.ico, favicon.png, icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png (manifest.json), icons/apple-touch-icon.png, og-image.png (link previews; add og:image once the domain is final).

## Android (android/)
Copy each folder into android/app/src/main/res/ (overwrite):
- mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png, ic_launcher_round.png: 48/72/96/144/192 px
- mipmap-*/ic_launcher_foreground.png: 108/162/216/324/432 px adaptive foreground (logo inside the safe zone)
- mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml: adaptive icon (white background)
- values/brand_colors.xml: defines @color/iconBackground (#FFFFFF). Merge into colors.xml if the name clashes.
- drawable-*/splashscreen_logo.png: splash logo, 200 dp wide
- play-store-icon-512.png and play-feature-graphic-1024x500.png: Google Play listing

Or just run `npx expo prebuild --clean`, which builds these from app.json.

## iOS (ios/)
- AppIcon.appiconset/: replace ios/<App>/Images.xcassets/AppIcon.appiconset. Every iPhone/iPad size plus the 1024 App Store icon. Opaque with square corners, because iOS rounds them.
- SplashScreenLogo.imageset/: splash logo @1x/@2x/@3x (200 pt wide).
