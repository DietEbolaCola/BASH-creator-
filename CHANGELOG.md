# Changelog

## 0.1.12

- Contact Us now names the recipient Jugal HR, with a space. The heading, helper text, Copy address button, Settings button, and email subject all use that spelling. The recipient address is unchanged.

## 0.1.11

- Settings and the character list have Contact Us. The form takes an optional name, an optional category, and a comment. Send opens the player's email app with the note addressed to JugalHR. Nothing is posted to a server.
- Send stays off until the comment has text. The draft stays on the device for this session if you leave the screen. A long comment is trimmed before it goes into the email.

## 0.1.10

- Checks on the builder, Review, and the sheet are tappable. A warning closes the Checks panel and opens the builder step that can fix it, then highlights that control. The highlight stays as an outline when the phone asks for reduced motion.
- Mental and physical skill-budget warnings now say mental skill points or physical skill points, and keep the used and allowed numbers. Example: "Too many mental skill points: 3 used, but Mind allows 2."

## 0.1.9

- Settings is on the character list and the sheet. Appearance holds Color Scheme and Light/Dark. House Rules stay below, ready for more categories later.
- Color Scheme offers Default, Nexara, and Classic. Default keeps the current brass-and-ink look. Nexara uses the clinical cyan Form HS-4 palette, sharp 2px corners, and tracked uppercase headings. Classic uses the original bashcreator.net charcoal cards, comic italic headings, and royal-blue buttons. Each scheme has a Dark look and a Light look.
- The chosen scheme is stored on the device with the existing light/dark and house-rule preferences, and it applies immediately with no reload. Fonts stay on the device: system stacks only, with no font CDN.

## 0.1.8

- New Player Wizard on the character list walks a first-time player through World & Vibe, Combat & Powers, and Confirm. Experienced players can still open New Character and skip the questionnaire.
- Stage 3 offers Primary, Simpler, and Toolbox/Alternate starter cards with point totals, Hero Points, powers, and derived numbers. Loading a card fills the editable character editor.
- Catalyst and Nexara each start at 30 CP. The generator also builds legal 15 CP and 60 CP starters. Danger Sense stays 3 CP.
- Nexara starters hide magic, artifacts, heritage, implants, and Occultism. Nexara suits and wearables do not take Gadget (Easily Taken). Occultism stays hidden on later Nexara edits. Harmony scoring stays off this wizard.
- Each loaded starter keeps a GM Summary on the sheet and in table notes, with copy for sharing.
- The character sheet has a sticky Shortcuts bar. Star a power or skill to pin it, then switch to Shortcuts only so unpinned powers and skills drop out of the scroll. Pins save with the character and survive JSON and Party Bundle import.

## 0.1.7

- Import can take several `.json` files at once from the phone's Files app. Each file may be a BASH Creator character, a bashcreator.net export, or a Party Bundle. Paste also accepts a Party Bundle or a JSON array of characters. If one file is malformed, the valid files still import and the summary names the files that failed.
- Re-importing a sheet can Update existing (the default, matching by id or by character name) or Keep as new copies. The import screen reports how many characters were added or updated.
- Export Party Bundle on the character list saves all characters, or a checked subset, as `bash-party-bundle-YYYY-MM-DD.json`. Single-character JSON export still saves edits to one sheet. JSON export offers a file download, and Share when the phone can hand a `.json` file to the share sheet.

## 0.1.6

- The sheet and Roll Calculator have player-defined condition toggles. Flip one before a roll to apply stat, combat, power, or roll changes. Independent toggles stack. Toggles in the same group are exclusive. Boost can pre-fill a toggle and stays off until you turn it on. Conditions do not change point cost. Older saves and bashcreator.net imports load with no toggles.
- Equipment is a 0 CP inventory on the sheet and in the builder. Artifacts are a subsection. Custom gear can add dice or modifiers to chosen rolls, including Mind Soak. Older artifact lists migrate into Equipment with their settings kept.

## 0.1.5

- The Roll Calculator never spends Hero Dice the character does not have. Roll & spend Hero Die and Reroll using Hero Die stay disabled and greyed out at 0 dice, the + stepper stops at the pool, and a free Reroll sits above those spend actions.
- The sheet shows each advantage and disadvantage with its rules summary. Limited-use advantages such as Never Surrender, Dumb Luck, and Quick-Thinking can be tapped to mark Used, then Reset Issue Uses at the start of a new issue. Used flags travel with JSON export and older saves still load.

## 0.1.4

- The sheet tracks live Hits and optional Barrier Hits, with quick damage, healing, Full Heal, and Recharge Barrier. The Roll Calculator can apply a roll as healing, damage, or Soak overflow.
- Hero Dice have +/− controls on the sheet. The Roll Calculator can add +1d6 per Hero Die before multiplying, spend dice on a roll, or spend one die to re-roll.
- The sheet shows a character portrait. Paste a Miraheze or Fandom wiki page, a File: page, or a direct image URL, or upload a local image that is compressed for offline storage. Older saves and bashcreator.net portrait links still load.

## 0.1.3

- The character sheet rolls BASH! UE checks. Tap a stat, power, skill, or combat number to open the Roll Calculator. It shows exploding dice, artifact dice, and the equation, and keeps the last five rolls from this visit.
- Artifacts are campaign gear at 0 Character Points. Add, edit, equip, and unequip them on the sheet or in the builder. They travel with JSON, text, and PDF export. Older saves and bashcreator.net files load with an empty artifact list.

## Unreleased

- Vite's base path follows `VITE_BASE_PATH`, so the GitHub Pages build lives under `/BASH-creator-/`.
- The web password gate is off unless `VITE_PASSWORD_GATE=true`. The Android app never shows it.
- The importer test uses a synthetic bashcreator.net export.

## 0.1.2

- The hosted web app asks for the group password once. The server checks it. The phone remembers the unlock, and the sheet then works offline.
- The Android app does not show the password screen and still has no INTERNET permission.

## 0.1.1

- Same app as a Safari home-screen app. A service worker precaches the page, fonts, and rules so the second open works with no network. The Android app does not register that worker.
- Web app manifest, Apple touch icon, and safe-area padding for a notched iPhone in standalone mode.
- On the sheet, Share uses the phone share sheet when the browser offers it. Print opens the system print dialog.
- Import reads a bashcreator.net export pasted as text or chosen as a .json or .txt file, and still reads this app's own JSON. Custom point budgets, custom enhancements, and custom limitations keep their cost and note. Portrait URLs are stored and never downloaded.

## 0.1.0

- Offline character creator for BASH! Ultimate Edition: wizard, live point total, and a readable sheet.
- Rules engine reads the bundled core file (86 powers, advantages, disadvantages, weaknesses, skills) and does not call the network.
- House-rule defaults: nested Linked and Multi-Power powers are free, Danger Sense costs 3, every power costs at least 1 after limitations, Awesome Powers #1 is on. Each is a Settings toggle. A core book preset restores the verified sample totals.
- Sample heroes Night Heron (24), Bulwark (36), and Lumen (56) are unit tests under the core book preset.
- Characters save on the device (IndexedDB, with localStorage if IndexedDB is missing). Export and import JSON. Share the sheet as plain text or PDF.
- Android debug APK, sideload install. The package does not request INTERNET.
