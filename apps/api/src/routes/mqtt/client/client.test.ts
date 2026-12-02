import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import clientRoutes from "./client.routes.js";

const BASE_URL = "/api/mqtt/client";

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

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockClientApi = {
    list: vi.fn(),
    create: vi.fn(),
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

    await app.register(clientRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /", () => {
    it("blocks requests when auth.verify rejects with unauthorized", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockClientApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(mockClientApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 400 when query parameters are invalid", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?count=-2&offset=-1`,
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockClientApi.list).not.toHaveBeenCalled();
    });

    it("returns 200 with paginated verbose clients list", async () => {
      mockClientApi.list.mockResolvedValueOnce({
        totalCount: 1,
        clients: [SAMPLE_CLIENT],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?count=10&offset=0`,
      });

      expect(mockClientApi.list).toHaveBeenCalledWith({
        count: 10,
        offset: 0,
        verbose: true,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 1,
        clients: [SAMPLE_CLIENT],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockClientApi.list.mockRejectedValueOnce(
        new DynsecError("Internal dynsec failure", "listClients"),
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch clients");
    });

    it("returns 503 when broker communication fails", async () => {
      mockClientApi.list.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
      expect(res.json().message).toBe("MQTT broker is temporarily unavailable");
    });
  });

  describe("GET /names", () => {
    it("returns 200 with client usernames list", async () => {
      mockClientApi.list.mockResolvedValueOnce({
        totalCount: 2,
        clients: ["sensor-01", "sensor-02"],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/names?count=20&offset=0`,
      });

      expect(mockClientApi.list).toHaveBeenCalledWith({
        count: 20,
        offset: 0,
        verbose: false,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 2,
        clients: ["sensor-01", "sensor-02"],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockClientApi.list.mockRejectedValueOnce(
        new DynsecError("Broker error", "listClients"),
      );

      const res = await app.inject({ method: "GET", url: `${BASE_URL}/names` });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch client names");
    });
  });

  describe("POST /", () => {
    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { username: "sensor-01", password: "secret" },
      });

      expect(mockClientApi.create).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 400 when required fields are missing or empty", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { username: "", password: "" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockClientApi.create).not.toHaveBeenCalled();
    });

    it("returns 422 when username is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { username: "names", password: "secret" },
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockClientApi.create).not.toHaveBeenCalled();
    });

    it("returns 409 when username is system client 'admin' or MQTT_BROKER_USERNAME", async () => {
      for (const reserved of ["admin", "broker-svc"]) {
        const res = await app.inject({
          method: "POST",
          url: BASE_URL,
          payload: { username: reserved, password: "secret" },
        });

        expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      }

      expect(mockClientApi.create).not.toHaveBeenCalled();
    });

    it("creates a client and returns 200", async () => {
      mockClientApi.create.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {
          username: "sensor-01",
          password: "secret",
          groups: [{ groupname: "greenhouse", priority: 1 }],
          roles: [{ rolename: "sensor-role" }],
        },
      });

      expect(mockClientApi.create).toHaveBeenCalledWith({
        username: "sensor-01",
        password: "secret",
        groups: [{ groupname: "greenhouse", priority: 1 }],
        roles: [{ rolename: "sensor-role" }],
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Client created" });
    });

    it("returns 409 when client already exists in Mosquitto", async () => {
      mockClientApi.create.mockRejectedValueOnce(
        new DynsecError("Client already exists", "createClient"),
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { username: "sensor-01", password: "secret" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Client already exists");
    });

    it("returns 404 when assigned group or role is not found", async () => {
      mockClientApi.create.mockRejectedValueOnce(
        new DynsecError("Group not found", "createClient"),
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {
          username: "sensor-01",
          password: "secret",
          groups: [{ groupname: "missing-group" }],
        },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Group not found");
    });

    it("returns 503 when broker communication fails", async () => {
      mockClientApi.create.mockRejectedValueOnce(new Error("Broker timeout"));

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { username: "sensor-01", password: "secret" },
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
      expect(res.json().message).toBe("MQTT broker is temporarily unavailable");
    });
  });
});
