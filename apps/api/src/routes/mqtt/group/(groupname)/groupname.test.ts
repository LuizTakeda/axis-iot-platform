import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import groupNameRoutes from "./groupname.routes.js";

const BASE_PREFIX = "/api/mqtt/group/:groupname";
const GROUP_BASE = "/api/mqtt/group";

const SAMPLE_GROUP = {
  groupname: "greenhouse",
  textname: "Greenhouse Project",
  textdescription: "Sensors for greenhouse tenant",
  roles: [{ rolename: "sensor-role", priority: 1 }],
  clients: [{ username: "sensor-01", priority: 1 }],
};

describe(BASE_PREFIX, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockGroupApi = {
    get: vi.fn(),
    remove: vi.fn(),
    addClient: vi.fn(),
    removeClient: vi.fn(),
    addRole: vi.fn(),
    removeRole: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);
    app.decorate("dynsec", {
      group: mockGroupApi,
    } as unknown as FastifyInstance["dynsec"]);

    await app.register(groupNameRoutes, { prefix: BASE_PREFIX });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /:groupname", () => {
    it("blocks requests when auth.verify rejects with unauthorized", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockGroupApi.get).not.toHaveBeenCalled();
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
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(mockGroupApi.get).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 422 when groupname is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${GROUP_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockGroupApi.get).not.toHaveBeenCalled();
    });

    it("returns 200 and group details when found", async () => {
      mockGroupApi.get.mockResolvedValueOnce(SAMPLE_GROUP);

      const res = await app.inject({
        method: "GET",
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(mockGroupApi.get).toHaveBeenCalledWith({
        groupname: "greenhouse",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ group: SAMPLE_GROUP });
    });

    it("returns 404 when group does not exist", async () => {
      mockGroupApi.get.mockRejectedValueOnce(
        new DynsecError("Group not found", "getGroup"),
      );

      const res = await app.inject({
        method: "GET",
        url: `${GROUP_BASE}/missing`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Group not found");
    });

    it("returns 503 when broker communication fails", async () => {
      mockGroupApi.get.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({
        method: "GET",
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
    });
  });

  describe("DELETE /:groupname", () => {
    it("returns 422 when groupname is 'names'", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockGroupApi.remove).not.toHaveBeenCalled();
    });

    it("returns 403 when attempting to delete system group 'admin'", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/admin`,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockGroupApi.remove).not.toHaveBeenCalled();
    });

    it("deletes group and returns 200", async () => {
      mockGroupApi.remove.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(mockGroupApi.remove).toHaveBeenCalledWith({
        groupname: "greenhouse",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Group deleted" });
    });

    it("returns 404 when group does not exist", async () => {
      mockGroupApi.remove.mockRejectedValueOnce(
        new DynsecError("Group not found", "deleteGroup"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/missing`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
    });

    it("returns 500 when unexpected DynsecError is thrown", async () => {
      mockGroupApi.remove.mockRejectedValueOnce(
        new DynsecError("Internal failure", "deleteGroup"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse`,
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to delete group");
    });
  });

  describe("POST /:groupname/clients", () => {
    it("returns 400 when username is empty", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockGroupApi.addClient).not.toHaveBeenCalled();
    });

    it("returns 403 when modifying clients of system group 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/admin/clients`,
        payload: { username: "sensor-01" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockGroupApi.addClient).not.toHaveBeenCalled();
    });

    it("adds client to group and returns 200", async () => {
      mockGroupApi.addClient.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "sensor-01", priority: 1 },
      });

      expect(mockGroupApi.addClient).toHaveBeenCalledWith({
        groupname: "greenhouse",
        username: "sensor-01",
        priority: 1,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client added to group" });
    });

    it("returns 409 when client is already in the group", async () => {
      mockGroupApi.addClient.mockRejectedValueOnce(
        new DynsecError("Client already in group", "addGroupClient"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "sensor-01" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Client is already in this group");
    });

    it("returns 404 when client or group does not exist", async () => {
      mockGroupApi.addClient.mockRejectedValueOnce(
        new DynsecError("Client not found", "addGroupClient"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "missing-client" },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Client not found");
    });
  });

  describe("DELETE /:groupname/clients", () => {
    it("removes client from group and returns 200", async () => {
      mockGroupApi.removeClient.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "sensor-01" },
      });

      expect(mockGroupApi.removeClient).toHaveBeenCalledWith({
        groupname: "greenhouse",
        username: "sensor-01",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client removed from group" });
    });

    it("returns 404 with normalized message when client is not in group", async () => {
      mockGroupApi.removeClient.mockRejectedValueOnce(
        new DynsecError("Client not in group", "removeGroupClient"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse/clients`,
        payload: { username: "sensor-01" },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Client is not in this group");
    });
  });

  describe("POST /:groupname/roles", () => {
    it("returns 403 when modifying roles of system group 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/admin/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockGroupApi.addRole).not.toHaveBeenCalled();
    });

    it("adds role to group and returns 200", async () => {
      mockGroupApi.addRole.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/roles`,
        payload: { rolename: "sensor-role", priority: 2 },
      });

      expect(mockGroupApi.addRole).toHaveBeenCalledWith({
        groupname: "greenhouse",
        rolename: "sensor-role",
        priority: 2,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role added to group" });
    });

    it("returns 409 with normalized message when role is already in group", async () => {
      mockGroupApi.addRole.mockRejectedValueOnce(
        new DynsecError("Group is already in this role", "addGroupRole"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${GROUP_BASE}/greenhouse/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Role is already in this group");
    });
  });

  describe("DELETE /:groupname/roles", () => {
    it("removes role from group and returns 200", async () => {
      mockGroupApi.removeRole.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(mockGroupApi.removeRole).toHaveBeenCalledWith({
        groupname: "greenhouse",
        rolename: "sensor-role",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role removed from group" });
    });

    it("returns 404 with normalized message when role is not in group", async () => {
      mockGroupApi.removeRole.mockRejectedValueOnce(
        new DynsecError("Role not associated with group", "removeGroupRole"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${GROUP_BASE}/greenhouse/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role is not in this group");
    });
  });
});
