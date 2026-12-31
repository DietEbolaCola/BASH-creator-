# BASH Creator

A phone-first character creator for **BASH! Ultimate Edition**, for one table. The Android APK stays off the Play Store. The GitHub Pages copy is a static site at `https://dietebolacola.github.io/BASH-creator-/`. That static host has no password server, so the password gate stays off unless a build sets `VITE_PASSWORD_GATE=true`.

The rules live in `src/rules/bash-ue-core.json`. Summaries are short paraphrases. The point math is in `src/engine/evaluate.ts` and covered by unit tests. The shape of the file and of a saved character is in [`src/rules/SCHEMA.md`](src/rules/SCHEMA.md).

## What you can do

- Walk a character from concept through stats, powers, advantages, disadvantages, weaknesses, skills, equipment, and review.
- New Player Wizard on the character list asks plain-language Catalyst or Nexara questions, then offers two or three legal starter builds. Loading a card fills the same editor. Experienced players can skip it with New Character.
- Tap a stat, power, skill, or combat number on the sheet to roll it with BASH! UE exploding dice. Equipment is campaign gear at 0 Character Points. Artifacts sit in that inventory, and custom gear can add dice or modifiers to chosen rolls.
- Flip player-defined condition toggles on the sheet or in the Roll Calculator. Active toggles change stats, derived combat numbers, power levels, and roll modifiers until you turn them off. They do not change the point cost.
- Track live Hits and optional Barrier Hits on the sheet. Spend Hero Dice from the sheet or from the Roll Calculator. Limited-use advantages can be marked Used during an issue.
- Add a portrait from a Miraheze or Fandom wiki page, a direct image URL, or a local file stored on the device.
- Watch the point total. Leftover points are Hero Points. Spending past the campaign budget is Setbacks, not a blocked save.
- Star a power or skill on the sheet to pin it. The sticky Shortcuts bar switches between every ability and the pinned list.
- Keep several characters on the phone. Duplicate, rename, delete.
- Export JSON, plain text, or a PDF. Import one or more BASH Creator files, bashcreator.net exports, or a Party Bundle from the phone's Files app, or paste that JSON. Re-importing can update a saved sheet or keep a new copy.
- Export Party Bundle from the character list to share every selected character as one `.json` file.
- Switch dark and light. Dark is the default.
- Open Settings from the character list or the sheet. Appearance chooses Default, Nexara, or Classic, plus Light or Dark. House Rules stay on the same screen.
- Contact Us is on Settings and the character list. It opens a short form, then the player's email app, addressed to Jugal HR.

Nothing in the app copies bashcreator.net's code. Wiki portrait lookup runs only when you paste a wiki URL and the device is online.

## House rules

Settings starts on the table defaults:

1. Powers nested in Linked or Multi-Power are free.
2. Danger Sense costs 3.
3. Every power costs at least 1 point after limitations.
4. Awesome Powers #1 (Absorption, Imbue, Trample) is available.

**Core book preset** charges nested powers, prices Danger Sense at 2, keeps the 1-point floor, and hides Awesome Powers #1. The three sample characters match the checked totals only under that preset. With the table defaults, Danger Sense adds one point to Night Heron and Lumen.

The rules file itself records nested powers as charged (`linked_nested_powers_free: false`). The app default overrides that.

## Sideload the APK

The debug APK is signed with the Android debug keystore on the machine that built it. That keystore is not in git. A later build on another machine has a different signature, so Android will refuse an upgrade until you uninstall the old copy.

On the phone:

1. Copy `bash-creator-v0.1.12.apk` onto the device (USB, or a file you already have). The app does not download it.
2. Open the APK from the file manager.
3. If Android blocks it, allow installs from that file manager (Settings → Apps → the file manager → Install unknown apps).
4. Confirm the install. The app asks for no network permission.

From a computer with `adb`:

```sh
adb install -r bash-creator-v0.1.12.apk
```

## Rebuild

You need Node.js 24 (the Capacitor CLI refuses older Node), JDK 21, and an Android SDK with platform 37 and build-tools 37.

```sh
npm ci
bash scripts/build-apk.sh
```

The script runs the unit tests, refuses the build if `src` contains `fetch`, `XMLHttpRequest`, or `WebSocket` outside the hosted password check (`src/auth/unlock.ts`) and the portrait wiki lookup (`src/portrait/fetch.ts`), builds the web app, syncs Capacitor, and runs `assembleDebug`. The Android app does not call the password check. Wiki portrait lookup needs a network; a local uploaded portrait still works offline. The APK lands at `android/app/build/outputs/apk/debug/app-debug.apk`. When `/opt/cursor/artifacts` exists, the script also copies `bash-creator-v0.1.12.apk` and `bash-creator-pwa-v0.1.12.zip` there. The zip is the `dist/` folder with `index.html` at the root.

`ANDROID_HOME` must point at the SDK. If platform 37 was installed as `platforms/android-37.0`, the script links `platforms/android-37` to it. Gradle is limited to two workers and a 1536 MB heap.

GitHub Actions workflow `.github/workflows/android-apk.yml` repeats the same checks and uploads the debug APK. It does not publish anywhere.

## Tests

```sh
npm test
```

`src/engine/samples.test.ts` loads the three sample characters under `COREBOOK_PRESET` and checks totals, derived stats, movement, and an empty warning list. It also checks the table-default Danger Sense prices. `src/engine/house.test.ts` covers free nested powers, the book alternative, the 1-point floor, and a shared limitation. `src/engine/roll.test.ts` covers exploding dice, the multiplier 0 rule, artifact bonus dice, roll modifiers, and Hero Dice. `src/engine/health.test.ts` covers Hits, Barrier overflow, and Soak. `src/model/heroSpend.test.ts` covers Hero Die spend guards. `src/model/advantages.test.ts` covers limited-use advantage tracking and JSON compatibility. `src/portrait/wiki.test.ts` covers Miraheze, Fandom, File:, and direct image URLs. `src/engine/conditions.test.ts` covers condition toggles, Boost pre-fill, derived recomputation, roll modifiers, and JSON compatibility. `src/model/equipment.test.ts` covers artifact migration, equip defaults, and gear effects that target only Mind Defence and Mind Soak. `src/import/bundle.test.ts` covers Party Bundle round-trip, mixed multi-file import, duplicate update versus copies, and a malformed file beside valid ones. `src/onboarding/onboarding.test.ts` covers the New Player Wizard generator, worked examples, Nexara guardrails, and 15 / 30 / 60 CP scaling. `src/model/shortcuts.test.ts` covers pinning powers and skills, Shortcuts-only filtering, and JSON plus Party Bundle round-trips. `src/ui/themeStore.test.ts` covers Default, Nexara, and Classic persistence, DOM scheme attributes, and the fallback when no scheme is stored yet. `src/ui/issueJump.test.ts` covers warning-to-builder targets and the mental and physical skill-point warning wording. `src/contact/mailto.test.ts` covers mailto encoding, long-comment trimming, and Send staying disabled while the comment is empty.

## Known limits

- A bashcreator.net export can be pasted or opened as a `.json` or `.txt` file. A portrait URL from that export is kept and shown on the sheet when the image can load.
- Growing's "half your body weight, if higher" lift is not applied. The character has no body weight.
- Cosmic opens at 60. The campaign total is an editable number, including above 60.
- Mystery Men (20) is included because it is in the rules file.
- Duplicate Armor, Deflect, Flight, and the other derived powers use the higher level only.
- The debug signature changes if you build on another machine. Upgrade then means uninstalling first, or building with a keystore you keep yourself.

## iPhone: Add to Home Screen

The Android APK and the iPhone home-screen app are the same code. Characters do not sync between them. Move one character with Export JSON and Import JSON, or move a table with Export Party Bundle.

GitHub Pages serves the project under `/BASH-creator-/`. The Pages workflow builds with `VITE_BASE_PATH=/BASH-creator-/` and `VITE_PASSWORD_GATE=false`. Local builds and the Android app use `/`. A host that can run the unlock server may set `VITE_PASSWORD_GATE=true` and `BASH_CREATOR_PASSWORD`. The Android app never shows that gate.

On the iPhone:

1. Open `https://dietebolacola.github.io/BASH-creator-/` in Safari. The first visit has to be online so Safari can store the app.
2. Tap Share, then Add to Home Screen, then Add. The icon name is BASH Creator.
3. Open it from the home screen. After that first online load, the sheet runs with no network.

Chrome on iPhone cannot install this. Use Safari. iOS 16.4 or newer keeps the saved app reliably. Older iOS could drop the cache after a week of not opening it. Clearing Safari website data for that address deletes the characters, so export JSON when you care about a copy.

The status bar is the dark standalone style. Light mode still switches the page. The clock can stay light-colored over the cream background.

Share text, Export PDF, Export JSON, and Share Party Bundle use the iOS share sheet when Safari allows a file. Download JSON and Download Party Bundle still save a file when you want a copy in Files. Print opens the system print panel, and that panel can save a PDF.

## Offline

Fonts, the rules file, and the UI are bundled. The character sheet does not call a server except when you look up a wiki portrait. The optional password check is off for GitHub Pages and for the Android app. The Android manifest does not request `INTERNET`, so wiki lookup and remote portrait images need the web or home-screen app; a local uploaded portrait still works in the APK. The Android app does not register the service worker. Safari does: `sw.js` precaches the built files, including the rules, under the same base path as the page. Characters stay in IndexedDB (or localStorage). Uninstalling the app, or removing the home-screen icon and its data, deletes them.
