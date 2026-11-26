// Builds the Custom UI into dist/frontend in FORGE mode (live data via resolvers, no demo data).
process.env.VITE_TRUSTLENS_MODE = "forge";
const { build } = await import("vite");
await build();
