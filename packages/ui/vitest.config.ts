import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@plane/propel/tooltip": fileURLToPath(new URL("../propel/src/tooltip/root.tsx", import.meta.url)),
      "@plane/utils": fileURLToPath(new URL("../utils/src/common.ts", import.meta.url)),
      "@plane/hooks": fileURLToPath(new URL("../hooks/src/index.ts", import.meta.url)),
      "@makeplane/propel/icons": fileURLToPath(new URL("./tests/fixtures/icons.tsx", import.meta.url)),
    },
  },
});
