import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildAuthenticateFiwareTenantAccessMock,
  buildTestApp,
} from "@/test/build-test-app.js";
import fiwareRoutes from "./fiware.routes.js";

const BASE_URL = "/api/auth/fiware";

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuthFiware = buildAuthenticateFiwareTenantAccessMock();

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("authenticateFiwareTenantAccess", mockAuthFiware);

    await app.register(fiwareRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /tenant-access", () => {
    it("calls authenticateFiwareTenantAccess and returns 200 ok when allowed", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
        headers: {
          "ngsild-tenant": "greenhouse",
        },
      });

      expect(mockAuthFiware).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
    });

    it("returns 401 when authenticateFiwareTenantAccess rejects unauthenticated requests", async () => {
      mockAuthFiware.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
      });

      expect(mockAuthFiware).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 403 when authenticateFiwareTenantAccess rejects unauthorized tenant access", async () => {
      mockAuthFiware.mockImplementationOnce(async (_req, reply) => {
        return reply.forbidden("Missing FIWARE tenant header");
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
      });

      expect(mockAuthFiware).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });
  });
});
