import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.offline.bashcreator",
  appName: "BASH Creator",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;
