/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PASSWORD_GATE?: string;
  readonly VITE_BASE_PATH?: string;
}

declare module "*.css";
