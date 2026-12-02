import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@plugins": path.resolve(import.meta.dirname, "./src/plugins"),
      "@routes": path.resolve(import.meta.dirname, "./src/routes"),
      "@generated": path.resolve(import.meta.dirname, "./generated"),
    },
  },
  test: {
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/main.ts",
        "src/app.ts",
        "src/plugins/cors.ts",
        "src/plugins/dynsec.ts",
        "src/plugins/oauth2.ts",
        "src/plugins/prisma.ts",
        "src/plugins/swagger.ts",
        "src/test/**",
        "src/**/*.test.ts",
        "src/**/*.schemas.ts",
        "src/**/*.d.ts",
      ],
    },
  },
});
