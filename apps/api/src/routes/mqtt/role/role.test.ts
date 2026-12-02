import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import roleRoutes from "./role.routes.js";

const BASE_URL = "/api/mqtt/role";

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

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockRoleApi = {
    list: vi.fn(),
    create: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);
    app.decorate("dynsec", {
      role: mockRoleApi,
    } as unknown as FastifyInstance["dynsec"]);

    await app.register(roleRoutes, { prefix: BASE_URL });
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
      expect(mockRoleApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(mockRoleApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 400 when query parameters are invalid", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?count=-2`,
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockRoleApi.list).not.toHaveBeenCalled();
    });

    it("returns 200 with paginated verbose roles list", async () => {
      mockRoleApi.list.mockResolvedValueOnce({
        totalCount: 1,
        roles: [SAMPLE_ROLE],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?count=10&offset=0`,
      });

      expect(mockRoleApi.list).toHaveBeenCalledWith({
        count: 10,
        offset: 0,
        verbose: true,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 1,
        roles: [SAMPLE_ROLE],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockRoleApi.list.mockRejectedValueOnce(
        new DynsecError("Broker error", "listRoles"),
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch roles");
    });

    it("returns 503 when broker communication fails", async () => {
      mockRoleApi.list.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
      expect(res.json().message).toBe("MQTT broker is temporarily unavailable");
    });
  });

  describe("GET /names", () => {
    it("returns 200 with role names list", async () => {
      mockRoleApi.list.mockResolvedValueOnce({
        totalCount: 2,
        roles: ["sensor-role", "actuator-role"],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/names?count=10&offset=0`,
      });

      expect(mockRoleApi.list).toHaveBeenCalledWith({
        count: 10,
        offset: 0,
        verbose: false,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 2,
        roles: ["sensor-role", "actuator-role"],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockRoleApi.list.mockRejectedValueOnce(
        new DynsecError("Broker error", "listRoles"),
      );

      const res = await app.inject({ method: "GET", url: `${BASE_URL}/names` });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch role names");
    });
  });

  describe("POST /", () => {
    it("returns 400 when rolename is empty", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { rolename: "" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockRoleApi.create).not.toHaveBeenCalled();
    });

    it("returns 422 when rolename is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { rolename: "names" },
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockRoleApi.create).not.toHaveBeenCalled();
    });

    it("returns 409 when rolename is a protected system role", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { rolename: "broker-admin" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(mockRoleApi.create).not.toHaveBeenCalled();
    });

    it("creates role and returns 200", async () => {
      mockRoleApi.create.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {
          rolename: "sensor-role",
          textdescription: "Allows publishing sensor telemetry",
          acls: [
            {
              acltype: "publishClientSend",
              topic: "/greenhouse/+/attrs",
              priority: 1,
              allow: true,
            },
          ],
        },
      });

      expect(mockRoleApi.create).toHaveBeenCalledWith({
        rolename: "sensor-role",
        textdescription: "Allows publishing sensor telemetry",
        acls: [
          {
            acltype: "publishClientSend",
            topic: "/greenhouse/+/attrs",
            priority: 1,
            allow: true,
          },
        ],
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Role created" });
    });

    it("returns 409 when role already exists in Mosquitto", async () => {
      mockRoleApi.create.mockRejectedValueOnce(
        new DynsecError("Role already exists", "createRole"),
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Role already exists");
    });

    it("returns 503 when broker communication fails", async () => {
      mockRoleApi.create.mockRejectedValueOnce(new Error("Broker timeout"));

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { rolename: "sensor-role" },
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
    });
  });
});
