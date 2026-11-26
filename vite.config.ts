/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "src/frontend",
  base: "./",
  build: { outDir: "../../dist/frontend", emptyOutDir: true },
  server: { port: 5173, strictPort: true },
  test: {
    root: ".",
    globals: true,
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts", "tests/ui/**/*.test.tsx"],
    setupFiles: ["tests/setup.ts"],
  },
});
