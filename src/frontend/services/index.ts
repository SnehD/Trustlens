import { createDemoService } from "./demoService";
import { createForgeService } from "./forgeService";
import type { TrustLensService } from "./types";

export const APP_MODE: "demo" | "forge" = import.meta.env?.VITE_TRUSTLENS_MODE === "forge" ? "forge" : "demo";

export function getDefaultService(): TrustLensService {
  return APP_MODE === "forge" ? createForgeService() : createDemoService();
}
export { createDemoService, createForgeService };
export * from "./types";
