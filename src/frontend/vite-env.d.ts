/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_TRUSTLENS_MODE?: "demo" | "forge";
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
