# CGKC — KC-135 Center of Gravity Calculator

> [!WARNING]
> **UNOFFICIAL – QUICK REFERENCE ONLY.** CGKC is not an official tool, technical order or approved weight and balance
> source, and it is not endorsed by the U.S. Air Force or any government agency. It is provided as is, with no warranty of any kind.
> Verify every result against the current technical orders. **Any decision made while using this app, and any consequence of it,
> is the sole responsibility of the user, not the app's creator.**

**Web app (iPhone & Android):** https://jcooke365.github.io/CGKC/ — open in Safari/Chrome and *Add to Home Screen*.
Every push to `main` runs the spreadsheet tests and, if they pass, republishes the site (`.github/workflows/pages.yml`).
The top-level `index.html` redirects to `www/`, so both https://jcooke365.github.io/CGKC/ and …/CGKC/www/ work.

Phone app (Android + iPhone) that reproduces the **KC-135 CG Calculator spreadsheet, Version 1.0**
(based on T.O. 1C-135-5-2, Change 8, 1 May 96, and the -2-2 series T.O.).

Both apps run the **same** calculation file, `www/calc.js`, so they always give identical results.
Every formula in that file is labelled with the spreadsheet cell it came from (C8, D19, B41 …).

## What it calculates
| Spreadsheet | App |
|---|---|
| Basic weight / basic moment / density (B4, C4, D4) | Aircraft section (density defaults to 6.7) |
| Tank arm curves C8–C17, moments D8–D17 | Fuel section – arm and moment update as you type |
| FUEL ERROR limits G8–G17 | Same limits; tank row turns red |
| Cargo rows 22–36 | Cargo section – unlimited items, **Add / Remove** toggle instead of typing a minus sign |
| Adjusted wt / mom (B39, D39), CG arm (C39) | Result section |
| %MAC = (CG − 786.2) / 2.419 (B41), > 37 % → EXCEEDS AFT C.G. LIMIT (C41) | Result + bar at bottom of screen |

## Screen and report
* **Live result card** at the top: %MAC (animated), C.G. arm, adjusted weight/moment, and a gauge from 0–50 % MAC
  with the 37 % aft limit marked. Turns red when the aft limit is exceeded.
* **Collapsible sections** (Aircraft, Fuel, Cargo, Report), each showing a short summary when closed.
  Each fuel tank has a fill bar showing how full it is (orange = full, red = over the spreadsheet limit).
* **Bottom bar** always shows %MAC and status, with a **PDF** button.
* **Light and dark mode.** Tap the sun/moon button to switch. Under *Appearance* at the bottom you can choose
  System / Light / Dark. The choice is remembered.
* **PDF report** (`www/pdf.js`): tail number, prepared by, date/time, fuel density, result box with gauge,
  basic aircraft, every fuel tank (weight, max, arm, moment), cargo added/removed, weight & moment summary,
  the step-by-step C.G. and %MAC computation with the actual numbers, and a technician signature/date block.
  On a phone the share sheet opens so you can *Save to Files*, save to Drive, email, AirDrop, print, etc.
  The PDF button is disabled until all entries are valid.

Small differences from the spreadsheet (all safety-side):
* Blank fuel tanks count as 0 (no need to type 0). Blank cargo rows are ignored.
* A cargo item with a weight but no arm (or the reverse) is flagged as **CARGO ERROR**. The spreadsheet would silently treat the blank as 0.
* A negative arm is rejected, matching the spreadsheet's instruction that the arm never carries the minus sign.
* Negative fuel weights and a basic weight/moment left blank are flagged instead of producing #NUM or #DIV/0.
* A cargo row with weight 0 and no arm is treated as unused.
* Numbers are read strictly: `104,835` (thousands) and `6,7` (decimal comma, typed on phones set to a European region)
  are understood; anything that isn't a plain number (`1e5`, `0x10`, `12abc`) is flagged rather than guessed.
* Curve branch points (e.g. center wing ≤ 3692 gal) and limits are compared the way Excel does (15 significant digits),
  so loads that land exactly on a branch point pick the same curve as the spreadsheet.
* A fuel density outside 6.0–7.2 lb/gal shows a warning (likely typo, e.g. 67 for 6.7). It does not block the result.
* Entries are saved on the phone and restored the next time the app is opened. The **Clear** button erases them.

## Verification
* `npm test` (`test/unit.js`, runs on GitHub on every push) compares the app with results recalculated by the original
  spreadsheet for **200 loads**: every curve branch point exactly and ±1 lb, every tank at and just over its limit
  (FUEL ERROR), and random full loads with up to 15 cargo items. It also checks number parsing, every error rule,
  and 20,000 random/malformed inputs (no crashes, no unflagged bad numbers).
* `node test/e2e.js` (needs Playwright) drives the real screen on iPhone SE, iPhone 15 Pro Max, Pixel 7, Galaxy S9+,
  iPad Mini and desktop in light and dark mode, and checks every feature, the PDF, offline use and the native-app path.
* To add more cases, enter a load in the spreadsheet and add its numbers to `test/spreadsheet_results.json`.

## Project layout
```
www/            the app (index.html, style.css, app.js, calc.js, pdf.js)  ← edit here
www/vendor/     jsPDF + jsPDF-AutoTable (bundled, works offline)
android/        Android Studio project (generated by Capacitor)
ios/            Xcode project (generated by Capacitor, Swift Package Manager)
assets/         source icon; regenerate icons with: npx capacitor-assets generate
test/           spreadsheet comparison tests
```
After changing anything in `www/`, run `npx cap sync` to copy it into both native projects.

## Setup
Requires Node.js 20+.
```
npm install
npx cap sync
```

## Android
* **Test install:** copy `CGKC-android-debug.apk` to the phone and open it (allow "Install unknown apps").
* **Build:** install Android Studio, then `npx cap open android` → Build ▸ Build APK(s);
  or from the command line: `cd android && ./gradlew assembleDebug`.
* **Google Play:** Build ▸ Generate Signed App Bundle (.aab), then upload in the Play Console
  ($25 one-time developer fee). Keep the signing key safe — you need the same one for every update.

## iPhone without paying – web app
See **WEB-APP-GUIDE.md**. Host the `www` folder on a free site (Netlify, GitHub Pages, Cloudflare Pages), send the link,
and people install it from Safari with *Share → Add to Home Screen*. It works offline (`www/sw.js`) and has its own icon (`www/manifest.webmanifest`).

## iPhone / iPad (App Store / Xcode route)
Requires a Mac with Xcode 16+.
```
npm install
npx cap sync ios
npx cap open ios
```
In Xcode: select the **App** target ▸ Signing & Capabilities ▸ choose your Team.
* Run on your own iPhone over USB with a free Apple ID (the app expires after 7 days).
* For TestFlight / App Store / organization distribution, an Apple Developer account is needed ($99/yr),
  then Product ▸ Archive ▸ Distribute App.

App identifier: `com.cgkc.app` (change in `capacitor.config.json` and both native projects before publishing
if your organization requires its own identifier).

## Disclaimer
Always verify results against the current technical orders.
