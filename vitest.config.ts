import { totalmem } from "node:os";
import { defineConfig } from "vitest/config";

// Máquinas con poca RAM (p. ej. WSL con 8 GB asignados): limitar workers
// para no agotar la memoria del kernel; en el resto no cambia nada.
const LOW_MEMORY = totalmem() / 2 ** 30 <= 8;

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "@app-messages": new URL("./messages/en.json", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    ...(LOW_MEMORY ? { maxWorkers: 2, minWorkers: 1 } : {}),
    // Dummy secrets — encryption.ts / webhook-signature.ts read these
    // at module load. Tests never hit a real Meta/Supabase service, so
    // any 32-byte hex / non-empty string will do; keep them lexically
    // identical to the CI build env so behaviour matches.
    env: {
      ENCRYPTION_KEY:
        "0000000000000000000000000000000000000000000000000000000000000000",
      META_APP_SECRET: "test-meta-app-secret",
    },
    clearMocks: true,
  },
});
