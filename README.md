# Poultech Solutions

Poultech Solutions is an Expo / React Native poultry-farm management and marketplace app. It has web, Android, and iOS targets, English/Hindi/Marathi language selection, and a demo mode for exploring the screens without a backend.

## Requirements

- Node.js (LTS recommended) and npm
- For mobile testing: Expo Go where supported, or an Android/iOS development build
- For native payments: a development build; Razorpay's React Native SDK does not run in Expo Go

## Install and run locally

From the project directory, install dependencies and start Expo:

```sh
npm install
npm run start
```

On Windows PowerShell, use `npm.cmd` instead if PowerShell blocks the `npm.ps1` script. To start the web app directly:

```sh
npm run web
```

In Windows PowerShell:

```powershell
npm.cmd run web
```

For Android or iOS, start Expo and scan the QR code with Expo Go, or select a running emulator/device from the Expo terminal. Some native integrations require a development build. To clear Metro's cache after dependency changes or stale bundler errors:

```sh
npm run web -- --clear
```

In Windows PowerShell:

```powershell
npm.cmd run web -- --clear
```

Check TypeScript with:

```sh
npm run typecheck
```

In Windows PowerShell:

```powershell
npm.cmd run typecheck
```

## Demo mode and sample data

The app's screens are populated with demo/sample data so you can preview the main experiences without a live backend. The login screen provides buttons to fill these demo credentials:

| Account | Email | Password | Experience |
|---|---|---|---|
| Customer | `demo@poultech.in` | `Poultech123` | Customer dashboard and marketplace |
| Poultry owner | `owner@poultech.in` | `PoultechOwner123` | Farm dashboard, records, billing, and seller tools |
| Admin | `admin@poultech.in` | `PoultechAdmin123` | Admin overview, sample farm reports, and demo rate controls |

In development, the API defaults to `http://localhost:8000/api/v1` and mock auth stays **off** unless you set `EXPO_PUBLIC_USE_MOCK_AUTH=true`. All settings are in the one committed `.env`; there is nothing to copy. Do not add `.env.production` or `.env.local`, because Expo lets them override it, and never put secrets in it (the repository is public).

**Docker UI (recommended with backend Compose):** from `deploy/`, run `docker compose -f docker-compose.dev.yml --env-file ..\.env up -d` → http://localhost:8088. The Docker setup calls `/api/v1` and nginx proxies it to the API. Workspace runbook: `../docs/LOCAL_DOCKER_RUNBOOK.md`.

Demo farms, flock counts, products, service bookings, wallet activity, market rates, and admin reports are sample data—not live platform information. Most demo actions are previews and do not send changes to a backend. Admin rate edits are temporary. Invoices created from Billing are an exception: their PDF and invoice record are saved locally on the current device/browser for that demo user.

Leave `EXPO_PUBLIC_API_URL` empty for the normal setup: local dev uses `localhost:8000`, and deployed web uses `/api/v1` through `vercel.json`. Set it only to use a different backend, including `/api/v1` at the end. When testing from an Android emulator, use the host machine's emulator-accessible address instead of `localhost`. Connecting an API does not make endpoints available unless the backend implements them.

Phone OTP sign-in is currently not part of the login flow. Google sign-in requires valid platform client IDs and matching OAuth redirect configuration; see `.env`.

## App features

- Switch between English, Hindi, and Marathi using the language selector at sign-in/registration or in Profile.
- Explore customer and poultry-owner experiences through the demo accounts above.
- Review farm records, browse marketplace products, view sample market updates, explore service bookings, and inspect wallet sample activity.
- Create, save, open, and share branded PDF invoices from **My Farm → Billing**. Invoice PDFs include the Poultech Solutions letterhead. Invoice template labels are currently in English. On web, sharing uses native browser file sharing where supported and otherwise downloads the PDF; native builds use the device share sheet.

For the step-by-step navigation and role-specific journeys, see [READMEflow.md](./READMEflow.md).
