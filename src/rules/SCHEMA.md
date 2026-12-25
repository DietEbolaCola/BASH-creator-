# Rules and character schema

The app loads `src/rules/bash-ue-core.json` as-is. `src/rules/load.ts` checks that the required objects are present and builds name indexes. It does not rewrite the file. Summaries in that file are one-line paraphrases, not rulebook text. The app does not show the source URLs stored under `metadata`.

## Rules file

Top-level keys:

| Key | Role |
| --- | --- |
| `metadata` | Title, generation date, scope, conventions. Display uses `generated` only. |
| `power_levels` | Named budgets. `character_points` is a number, or `"60+"` for Cosmic (loaded as 60, open-ended). Recommended stat and power splits are display-only. |
| `attributes` | Brawn, Agility, Mind (each 0–5, 2 points per rank), lift table, derived-stat notes. |
| `powers` | One object per power. |
| `modifiers` | `limitations`, `enhancements`, and `math_rules`. |
| `advantages` / `disadvantages` | Cost 0. Counts must match. |
| `weaknesses` | `types[]` with a `refund`. |
| `skills` | Mental and physical catalogs, slot rules, multiplier formula. |
| `hero_points_setbacks` | Leftover points are Hero Points. Overspend is Setbacks. 5 Hero Points = 1 Hero Die. |
| `mental_malfunction` | Free text. No point cost. |
| `validation_rules` | Narrator-facing notes. The engine implements the numeric checks in code. |
| `sample_characters` | Night Heron, Bulwark, and Lumen, with `expected` totals. |

### Power object

- `name`, `category` (`Movement`, `Offensive`, `Defensive`, `Mental`, `Special`, or another book category)
- `levels`: a string the parser in `src/rules/levels.ts` reads
  - `fixed` (or starting with `fixed`): no level
  - `even`: 2, 4, …
  - `levels N-M` or `density`: inclusive range (checked before any comma, so Growing Density stays 1–5)
  - contains `or` or a comma: the numbers listed, in order
  - otherwise two numbers: inclusive range
- `cost.type`:
  - `fixed` — `points`
  - `per_level` — `points` times level
  - `per_level_plus` — `points` times level, plus `plus`
  - `table` — `by_level` map
  - `fixed_base_plus_range_area` — base plus the selected range or area size
- `summary`, `descriptors[]`, `source`
- `source` is `core_1st`, `core_2nd`, or `awesome_powers_1`. Awesome Powers entries stay tagged so Settings can hide them.

Danger Sense ignores the JSON cost. Its price is the house-rule value, 2 or 3.

### Modifiers

Each limitation and enhancement has `name`, `type`, `cost`, `summary`, and `source`.

- Limitation `cost.kind` is `reduction`. Core limitations are 1 point. A Custom limitation may be 1 or 2.
- Only the strongest limitation on a power reduces the cost. Extra limitations stay on the sheet and do not reduce it again.
- Enhancement `cost.kind` is `add`, `points_by_size`, `points_by_duration`, or a named special (Ricochet uses extra targets; Custom is 1–5).
- `math_rules.linked_nested_powers_free` in the file is `false` (both powers are charged). The app default overrides that. See house rules below.
- Linked is +2 on the costlier of the two powers when both are charged, and on the host when the nested power is free.
- Multi-Power is +1 in the same category and +2 in a different category. The suite option is +1.
- Two powers whose base cost is 1 may share one limitation. Together they cost 1 when the 1-point floor is on.

Power cost order:

1. Base cost from `cost` (or the Danger Sense override).
2. Add enhancement prices.
3. Subtract the single strongest limitation.
4. Apply the floor: `max(1, raw)` when `minimumPowerCost` is on, otherwise `max(0, raw)`.

Character total = stat points + power points − weakness refunds. Stat points = `2 * (Brawn + Agility + Mind)`.

## House rules

Stored in `localStorage` under `bash-creator-house-v1`. Missing or broken values fall back to the table defaults.

| Field | Table default | Core book preset |
| --- | --- | --- |
| `linkedNestedPowersFree` | `true` | `false` |
| `dangerSenseCost` | `3` | `2` |
| `minimumPowerCost` | `true` | `true` |
| `awesomePowers1` | `true` | `false` |

Sample-character tests evaluate under the core book preset so the verified totals stay 24, 36, and 56. A separate test checks the table defaults (Danger Sense at 3 raises Night Heron to 25 and Lumen to 57).

## Character document

Saved characters and the `character` field of an export use `formatVersion: 1`.

```json
{
  "id": "uuid",
  "formatVersion": 1,
  "name": "",
  "concept": "",
  "identity": "",
  "mentalMalfunction": "",
  "notes": "",
  "campaignSetting": "general",
  "powerLevelName": "Street Level",
  "campaignPoints": 25,
  "stats": { "Brawn": 0, "Agility": 0, "Mind": 0 },
  "normalStats": null,
  "powers": [],
  "weaknesses": [{ "id": "", "name": "", "sourceDetail": "" }],
  "advantages": [{ "id": "", "name": "", "note": "", "used": false }],
  "disadvantages": [{ "id": "", "name": "", "note": "" }],
  "usedAdvantages": {},
  "skills": {
    "mental": [{ "skill": "", "slots": 1, "specialties": [] }],
    "physical": []
  },
  "artifacts": [],
  "equipment": [],
  "currentHits": 100,
  "maxHits": 100,
  "barrier": { "enabled": false, "current": 0, "max": 0 },
  "heroDice": 0,
  "conditions": [],
  "shortcutIds": [],
  "portraitUrl": "",
  "portraitSourceUrl": "",
  "createdAt": "",
  "updatedAt": ""
}
```

A power instance:

- `name`, `level` (ignored when the catalog cost is fixed)
- `note`, `stat` (Heightened, Boost, Weaken), `styles` (Martial Arts)
- `toHit` and `damage` (optional Special Attack split)
- `enhancements[]`: `name`, plus `size`, `duration`, `extraTargets`, `points`, or `note` when that modifier needs them
- `limitations[]`: `name`, optional `reduction` (Custom), optional `note`
- `nested`: `null` or `{ "mode": "linked" | "multi-same" | "multi-different" | "multi-suite", "power": <power> }`
- `sharesLimitationWith`: the other power's `id`, or `null`

`campaignSetting` is optional: `catalyst`, `nexara`, or `general`. Nexara hides Occultism on later edits. `onboardingMeta` stores the questionnaire answers, HS-4 status, chosen variant, GM Summary, and GM flags. Older saves omit both.

`shortcutIds` is optional. Each entry is `power:<power id>` or `skill:<mental|physical>:<skill name>`. The sheet uses those IDs for the Shortcuts filter. Older saves omit the field.

Play-state fields are optional. Older saves omit them: `maxHits` and `currentHits` default to the derived Hits (100, or 80 with Age (Old)), `heroDice` defaults to the starting Hero Dice from leftover points, and `barrier` stays off unless the character has Force Field or another barrier power. `portraitUrl` falls back to `imageUrl`. A local portrait may be a compressed data URL. Limited-use advantages may store `used: true` on the advantage, or a `usedAdvantages` map keyed by advantage id or name. Older saves and bashcreator.net imports omit both and load as unused.

Advantage and disadvantage summaries in the rules file are short paraphrases. An advantage is trackable on the sheet when its summary, notes, or `limited_use` tag says it is once per issue, per scene, per session, or otherwise once per a named stretch of play.

`conditions` is optional. Older saves and bashcreator.net imports that omit it load as `[]`. Each condition is a play-state toggle and does not change point cost:

- `id`, `name`, `active` (default `false`)
- `notes` (optional), `group` (optional; toggles in the same group are mutually exclusive), `powerId` (optional link to a power)
- `effects[]`: `stat` (Brawn, Agility, or Mind; `add` or `set`), `derived` (Priority, Defence, Mental Defence, Soak, Hits max), `power` (add levels, set level, or unavailable), or `roll` (`diceMod`, `multiplierMod`, `resultMod`)

`equipment` is the campaign inventory and costs 0 Character Points. Older saves that only have `artifacts` migrate those items into Equipment as artifacts, keeping equipped, dice, and notes. Each item has:

- `id`, `name`, `kind` (`artifact` or `gear`), `equipped` (default `true`), `notes`
- `effects[]`: `targets` (`all`, or roll ids such as `stat-Brawn`, `combat-mental`, `combat-mind-soak`, a power id, or a skill id), plus `diceMod`, `multiplierMod`, `resultMod`, `bonusDiceCount`, and `bonusDiceExplode`

`artifacts` is kept in sync with artifact items in `equipment` so older files still round-trip. Each legacy artifact is campaign gear and costs 0 Character Points:

- `id`, `name`, `equipped` (default `true`)
- `bonusDiceCount` (default `0`), `bonusDiceExplode` (default `true`)
- `diceMod`, `multiplierMod`, `resultMod` (defaults `0`)
- `notes`

Export envelope:

```json
{
  "format": "bash-creator",
  "formatVersion": 1,
  "exportedAt": "",
  "houseRules": {},
  "character": {}
}
```

Party Bundle envelope:

```json
{
  "format": "bash-creator-bundle",
  "version": 1,
  "exportedAt": "",
  "houseRules": {},
  "characters": []
}
```

Each entry in `characters` is a native character file, a bare saved character, or a bashcreator.net export. Import also accepts a plain JSON array of those objects. Import tries the native mapper first, then a provisional bashcreator.net stub. The stub is a best-effort shape, not a dump of that site.
