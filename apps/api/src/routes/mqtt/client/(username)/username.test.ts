import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import clientUsernameRoutes from "./username.routes.js";

const BASE_PREFIX = "/api/mqtt/client/:username";
const CLIENT_BASE = "/api/mqtt/client";

const SAMPLE_CLIENT = {
  username: "sensor-01",
  clientid: "esp32-sensor-01",
  textname: "Greenhouse Sensor",
  textdescription: "Temperature sensor",
  disabled: false,
  roles: [{ rolename: "sensor-role", priority: 1 }],
  groups: [{ groupname: "greenhouse", priority: 1 }],
  connections: [{ address: "172.18.0.5" }],
};

describe(BASE_PREFIX, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockClientApi = {
    get: vi.fn(),
    remove: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
    setPassword: vi.fn(),
    addRole: vi.fn(),
    removeRole: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("config", {
      MQTT_BROKER_USERNAME: "broker-svc",
    } as FastifyInstance["config"]);
    app.decorate("auth", mockAuth);
    app.decorate("dynsec", {
      client: mockClientApi,
    } as unknown as FastifyInstance["dynsec"]);

    await app.register(clientUsernameRoutes, { prefix: BASE_PREFIX });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /:username", () => {
    it("blocks requests when auth.verify rejects with unauthorized", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${CLIENT_BASE}/sensor-01`,
      });

      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockClientApi.get).not.toHaveBeenCalled();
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
        url: `${CLIENT_BASE}/sensor-01`,
      });

      expect(mockClientApi.get).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 422 when username is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${CLIENT_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockClientApi.get).not.toHaveBeenCalled();
    });

    it("returns 200 and client details when found (including system clients)", async () => {
      mockClientApi.get.mockResolvedValueOnce({
        ...SAMPLE_CLIENT,
        username: "admin",
      });

      const res = await app.inject({
        method: "GET",
        url: `${CLIENT_BASE}/admin`,
      });

      expect(mockClientApi.get).toHaveBeenCalledWith({ username: "admin" });
      expect(res.statusCode).toBe(200);
      expect(res.json().client.username).toBe("admin");
    });

    it("returns 404 when client does not exist", async () => {
      mockClientApi.get.mockRejectedValueOnce(
        new DynsecError("Client not found", "getClient"),
      );

      const res = await app.inject({
        method: "GET",
        url: `${CLIENT_BASE}/unknown`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Client not found");
    });

    it("returns 503 when broker communication fails", async () => {
      mockClientApi.get.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({
        method: "GET",
        url: `${CLIENT_BASE}/sensor-01`,
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
    });
  });

  describe("DELETE /:username", () => {
    it("returns 422 when username is 'names'", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/names`,
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockClientApi.remove).not.toHaveBeenCalled();
    });

    it("returns 403 when attempting to delete 'admin' or MQTT_BROKER_USERNAME", async () => {
      for (const protectedName of ["admin", "broker-svc"]) {
        const res = await app.inject({
          method: "DELETE",
          url: `${CLIENT_BASE}/${protectedName}`,
        });

        expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      }

      expect(mockClientApi.remove).not.toHaveBeenCalled();
    });

    it("deletes client and returns 200", async () => {
      mockClientApi.remove.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/sensor-01`,
      });

      expect(mockClientApi.remove).toHaveBeenCalledWith({
        username: "sensor-01",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client deleted" });
    });

    it("returns 404 when client does not exist", async () => {
      mockClientApi.remove.mockRejectedValueOnce(
        new DynsecError("Client not found", "deleteClient"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/missing`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
    });

    it("returns 500 when unexpected DynsecError is thrown", async () => {
      mockClientApi.remove.mockRejectedValueOnce(
        new DynsecError("Internal dynsec error", "deleteClient"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/sensor-01`,
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to delete client");
    });
  });

  describe("POST /:username/enable", () => {
    it("returns 403 when attempting to enable system client 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/admin/enable`,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockClientApi.enable).not.toHaveBeenCalled();
    });

    it("enables client and returns 200", async () => {
      mockClientApi.enable.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/sensor-01/enable`,
      });

      expect(mockClientApi.enable).toHaveBeenCalledWith({
        username: "sensor-01",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client enabled" });
    });

    it("returns 404 when client is not found", async () => {
      mockClientApi.enable.mockRejectedValueOnce(
        new DynsecError("Client not found", "enableClient"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/missing/enable`,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
    });
  });

  describe("POST /:username/disable", () => {
    it("returns 403 when attempting to disable system client 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/admin/disable`,
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockClientApi.disable).not.toHaveBeenCalled();
    });

    it("disables client and returns 200", async () => {
      mockClientApi.disable.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/sensor-01/disable`,
      });

      expect(mockClientApi.disable).toHaveBeenCalledWith({
        username: "sensor-01",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client disabled" });
    });
  });

  describe("PUT /:username/password", () => {
    it("returns 400 when password is empty", async () => {
      const res = await app.inject({
        method: "PUT",
        url: `${CLIENT_BASE}/sensor-01/password`,
        payload: { password: "" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockClientApi.setPassword).not.toHaveBeenCalled();
    });

    it("returns 403 when attempting to change password of 'admin'", async () => {
      const res = await app.inject({
        method: "PUT",
        url: `${CLIENT_BASE}/admin/password`,
        payload: { password: "new-password" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockClientApi.setPassword).not.toHaveBeenCalled();
    });

    it("updates client password and returns 200", async () => {
      mockClientApi.setPassword.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "PUT",
        url: `${CLIENT_BASE}/sensor-01/password`,
        payload: { password: "new-password" },
      });

      expect(mockClientApi.setPassword).toHaveBeenCalledWith({
        username: "sensor-01",
        password: "new-password",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Password updated" });
    });
  });

  describe("POST /:username/roles", () => {
    it("returns 403 when attempting to modify roles of 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/admin/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(mockClientApi.addRole).not.toHaveBeenCalled();
    });

    it("adds role to client and returns 200", async () => {
      mockClientApi.addRole.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/sensor-01/roles`,
        payload: { rolename: "sensor-role", priority: 2 },
      });

      expect(mockClientApi.addRole).toHaveBeenCalledWith({
        username: "sensor-01",
        rolename: "sensor-role",
        priority: 2,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role added to client" });
    });

    it("returns 404 when role does not exist", async () => {
      mockClientApi.addRole.mockRejectedValueOnce(
        new DynsecError("Role not found", "addClientRole"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/sensor-01/roles`,
        payload: { rolename: "missing-role" },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
    });

    it("returns 409 when client already has the role", async () => {
      mockClientApi.addRole.mockRejectedValueOnce(
        new DynsecError("Client is already in this role", "addClientRole"),
      );

      const res = await app.inject({
        method: "POST",
        url: `${CLIENT_BASE}/sensor-01/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Client already has this role");
    });
  });

  describe("DELETE /:username/roles", () => {
    it("removes role from client and returns 200", async () => {
      mockClientApi.removeRole.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/sensor-01/roles`,
        payload: { rolename: "sensor-role" },
      });

      expect(mockClientApi.removeRole).toHaveBeenCalledWith({
        username: "sensor-01",
        rolename: "sensor-role",
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role removed from client" });
    });

    it("returns 404 with normalized message when role is not assigned", async () => {
      mockClientApi.removeRole.mockRejectedValueOnce(
        new DynsecError("Role not associated with client", "removeClientRole"),
      );

      const res = await app.inject({
        method: "DELETE",
        url: `${CLIENT_BASE}/sensor-01/roles`,
        payload: { rolename: "other-role" },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role is not assigned to this client");
    });
  });
});
