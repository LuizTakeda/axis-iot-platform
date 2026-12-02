import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "@/test/build-test-app.js";
import rootRoutes from "./root.routes.js";

const BASE_URL = "/api";

describe(BASE_URL, () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();

    await app.register(rootRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /", () => {
    it("returns 200 with status ok", async () => {
      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: "ok" });
    });
  });
});
