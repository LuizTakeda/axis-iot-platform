import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import roleNameRoutes from "./role.routes.js";

const BASE_PREFIX = "/api/mqtt/role/:name";
const ROLE_BASE = "/api/mqtt/role";

const SAMPLE_ROLE = {
  rolename: "sensor-role",
  textdescription: "Allows publishing sensor telemetry",
  allowwildcardsubs: false,
  acls: [
    {
      acltype: "publishClientSend" as const,
      topic: "/greenhouse/+/attrs",
      priority: 1,
      allow: true,
    },
  ],
};

describe(BASE_PREFIX, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockRoleApi = {
    get: vi.fn(),
    remove: vi.fn(),
    addACL: vi.fn(),
    removeACL: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);
    app.decorate("dynsec", {
      role: mockRoleApi,
    } as unknown as FastifyInstance["dynsec"]);

    await app.register(roleNameRoutes, { prefix: BASE_PREFIX });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /:name", () => {
    it("blocks requests when auth.verify rejects with unauthorized", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockRoleApi.get).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(mockRoleApi.get).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 422 when name is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockRoleApi.get).not.toHaveBeenCalled();
    });

    it("returns 200 and role details when found", async () => {
      mockRoleApi.get.mockResolvedValueOnce(SAMPLE_ROLE);

      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(mockRoleApi.get).toHaveBeenCalledWith({
        rolename: "sensor-role",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ role: SAMPLE_ROLE });
    });

    it("returns 404 when role does not exist", async () => {
      mockRoleApi.get.mockRejectedValueOnce(
        new DynsecError("Role not found", "getRole"),
      );

      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/missing-role`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role not found");
    });

    it("returns 503 when broker communication fails", async () => {
      mockRoleApi.get.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({
        method: "GET",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
    });
  });

  describe("DELETE /:name", () => {
    it("returns 422 when name is 'names'", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockRoleApi.remove).not.toHaveBeenCalled();
    });

    it("returns 403 when attempting to delete a system role", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/super-admin`,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockRoleApi.remove).not.toHaveBeenCalled();
    });

    it("deletes role and returns 200", async () => {
      mockRoleApi.remove.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(mockRoleApi.remove).toHaveBeenCalledWith({
        rolename: "sensor-role",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role deleted" });
    });

    it("returns 404 when role does not exist", async () => {
      mockRoleApi.remove.mockRejectedValueOnce(
        new DynsecError("Role not found", "deleteRole"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/missing-role`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role not found");
    });

    it("returns 500 when unexpected DynsecError is thrown", async () => {
      mockRoleApi.remove.mockRejectedValueOnce(
        new DynsecError("Internal failure", "deleteRole"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/sensor-role`,
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to delete role");
    });
  });

  describe("POST /:name/acls", () => {
    const validAclBody = {
      acltype: "publishClientSend" as const,
      topic: "/greenhouse/+/attrs",
      priority: 1,
      allow: true,
    };

    it("returns 400 when acltype enum is invalid", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/sensor-role/acls`,
        payload: { ...validAclBody, acltype: "invalidAclType" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockRoleApi.addACL).not.toHaveBeenCalled();
    });

    it("returns 422 when name is 'names'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/names/acls`,
        payload: validAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockRoleApi.addACL).not.toHaveBeenCalled();
    });

    it("returns 403 when attempting to modify ACLs of a system role", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/admin/acls`,
        payload: validAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockRoleApi.addACL).not.toHaveBeenCalled();
    });

    it("adds ACL to role and returns 200", async () => {
      mockRoleApi.addACL.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/sensor-role/acls`,
        payload: validAclBody,
      });

      expect(mockRoleApi.addACL).toHaveBeenCalledWith({
        rolename: "sensor-role",
        ...validAclBody,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ACL added" });
    });

    it("returns 404 when role does not exist", async () => {
      mockRoleApi.addACL.mockRejectedValueOnce(
        new DynsecError("Role not found", "addRoleACL"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/missing/acls`,
        payload: validAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role not found");
    });

    it("returns 409 when ACL with topic already exists", async () => {
      mockRoleApi.addACL.mockRejectedValueOnce(
        new DynsecError("ACL with this topic already exists", "addRoleACL"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${ROLE_BASE}/sensor-role/acls`,
        payload: validAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("ACL with this topic already exists");
    });
  });

  describe("DELETE /:name/acls", () => {
    const removeAclBody = {
      acltype: "publishClientSend" as const,
      topic: "/greenhouse/+/attrs",
    };

    it("returns 403 when attempting to remove ACLs from a system role", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/admin/acls`,
        payload: removeAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockRoleApi.removeACL).not.toHaveBeenCalled();
    });

    it("removes ACL from role and returns 200", async () => {
      mockRoleApi.removeACL.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/sensor-role/acls`,
        payload: removeAclBody,
      });

      expect(mockRoleApi.removeACL).toHaveBeenCalledWith({
        rolename: "sensor-role",
        ...removeAclBody,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ACL removed successfully" });
    });

    it("returns 404 with normalized message when ACL does not exist in role", async () => {
      mockRoleApi.removeACL.mockRejectedValueOnce(
        new DynsecError("ACL not found", "removeRoleACL"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${ROLE_BASE}/sensor-role/acls`,
        payload: removeAclBody,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("ACL rule not found in role");
    });
  });
});
