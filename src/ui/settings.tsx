import { CONTACT_RECIPIENT_LABEL } from "../contact/config";
import { COREBOOK_PRESET, TABLE_DEFAULTS, houseSummary, type HouseRules } from "../engine/house";
import { rules } from "../rules/load";
import { useHouse } from "./houseContext";
import { ThemeButton } from "./bits";
import { go } from "./router";
import { useTheme } from "./theme";
import { COLOR_SCHEMES } from "./themeStore";

export function SettingsScreen() {
  const { house, setHouse } = useHouse();
  const { theme, scheme, setTheme, setScheme } = useTheme();
  const set = (partial: Partial<HouseRules>) => setHouse({ ...house, ...partial });
  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">Preferences</span>
          <h1 className="top-title">Settings</h1>
        </div>
        <ThemeButton />
      </header>
      <main className="main stack">
        <section className="settings-section stack" aria-labelledby="settings-appearance">
          <h2 id="settings-appearance">Appearance</h2>
          <p className="small muted">Color scheme and light or dark mode apply immediately on this device.</p>
          <div className="scheme-list" role="radiogroup" aria-label="Color scheme">
            {COLOR_SCHEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice scheme-choice"
                role="radio"
                aria-checked={scheme === item.id}
                aria-pressed={scheme === item.id}
                onClick={() => setScheme(item.id)}
              >
                <span className={`scheme-swatch scheme-swatch-${item.id}`} aria-hidden="true" />
                <span>
                  <strong>{item.label}</strong>
                  <p className="small muted">{item.blurb}</p>
                </span>
              </button>
            ))}
          </div>
          <div className="mode-toggle" role="group" aria-label="Light or dark mode">
            <button type="button" className={theme === "dark" ? "primary" : "ghost"} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>
              Dark
            </button>
            <button type="button" className={theme === "light" ? "primary" : "ghost"} aria-pressed={theme === "light"} onClick={() => setTheme("light")}>
              Light
            </button>
          </div>
        </section>
        <section className="settings-section stack" aria-labelledby="settings-house-rules">
          <h2 id="settings-house-rules">House Rules</h2>
          <p className="muted small">{houseSummary(house)}</p>
          <Toggle
            on={house.linkedNestedPowersFree}
            title="Nested powers are free"
            body="A power inside Linked or Multi-Power does not add its own cost. Turn this off to charge both powers."
            onClick={() => set({ linkedNestedPowersFree: !house.linkedNestedPowersFree })}
          />
          <Toggle
            on={house.dangerSenseCost === 3}
            title="Danger Sense costs 3"
            body="On uses 3 points. Off uses the core book’s 2."
            onClick={() => set({ dangerSenseCost: house.dangerSenseCost === 3 ? 2 : 3 })}
          />
          <Toggle
            on={house.minimumPowerCost}
            title="Every power costs at least 1"
            body="A limitation cannot drop a power below 1. Turn this off to allow 0, but never a negative cost."
            onClick={() => set({ minimumPowerCost: !house.minimumPowerCost })}
          />
          <Toggle
            on={house.awesomePowers1}
            title="Awesome Powers #1"
            body="Show Absorption, Imbue, and Trample, plus the suite Multi-Power option."
            onClick={() => set({ awesomePowers1: !house.awesomePowers1 })}
          />
          <button type="button" className="primary" onClick={() => setHouse({ ...TABLE_DEFAULTS })}>
            Table defaults
          </button>
          <button type="button" className="ghost" onClick={() => setHouse({ ...COREBOOK_PRESET })}>
            Core book preset
          </button>
          <p className="small muted">
            {rules.powers.length} powers in the bundled file, dated {rules.meta.generated}. The file’s own book flag for
            nested powers is {rules.bookLinkedNestedPowersFree ? "free" : "charged"}; the table default above overrides
            that.
          </p>
        </section>
        <section className="settings-section stack" aria-labelledby="settings-contact">
          <h2 id="settings-contact">Contact Us</h2>
          <p className="small muted">Send a bug, suggestion, or rules question. The note opens in your email app.</p>
          <button type="button" className="primary" onClick={() => go("/contact")}>
            Contact {CONTACT_RECIPIENT_LABEL}
          </button>
        </section>
      </main>
    </div>
  );
}

function Toggle({ on, title, body, onClick }: { on: boolean; title: string; body: string; onClick: () => void }) {
  return (
    <button type="button" className="card toggle" aria-pressed={on} onClick={onClick}>
      <span>
        <strong>{title}</strong>
        <p className="small muted">{body}</p>
      </span>
      <span className="switch" data-on={on ? "true" : "false"} aria-hidden="true" />
    </button>
  );
}
