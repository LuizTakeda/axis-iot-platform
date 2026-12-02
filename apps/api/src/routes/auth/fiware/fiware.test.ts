import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthRoles } from "@/plugins/auth/auth.types.js";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import fiwareRoutes from "./fiware.routes.js";

const BASE_URL = "/api/auth/fiware";

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);

    await app.register(fiwareRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /tenant-access", () => {
    it("calls auth.verify and auth.requireTenantAccess and returns 200 ok when allowed", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
        headers: {
          "ngsild-tenant": "greenhouse",
        },
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
    });

    it("returns 401 when auth.verify rejects unauthenticated requests", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 403 when auth.requireTenantAccess rejects unauthorized tenant access", async () => {
      mockAuth.requireTenantAccess.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden("Missing FIWARE tenant header");
        },
      );

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/tenant-access`,
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });
  });

  describe("GET /admin-and-tenant-access", () => {
    it("registers requireRole with PROJECT_ADMIN and SYSTEM_ADMIN and returns 200 ok when allowed", async () => {
      expect(mockAuth.requireRole).toHaveBeenCalledWith([
        AuthRoles.PROJECT_ADMIN,
        AuthRoles.SYSTEM_ADMIN,
      ]);

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/admin-and-tenant-access`,
        headers: {
          "ngsild-tenant": "greenhouse",
        },
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
    });

    it("returns 401 when auth.verify rejects unauthenticated requests", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/admin-and-tenant-access`,
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockAuth.requireTenantAccess).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 403 when auth.requireRole rejects non-admin users before tenant check", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/admin-and-tenant-access`,
        headers: {
          "ngsild-tenant": "greenhouse",
        },
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 403 when auth.requireTenantAccess rejects unauthorized tenant access", async () => {
      mockAuth.requireTenantAccess.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden("You do not have access to the 'beta' tenant.");
        },
      );

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/admin-and-tenant-access`,
        headers: {
          "ngsild-tenant": "beta",
        },
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockAuth.requireTenantAccess).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });
  });
});
