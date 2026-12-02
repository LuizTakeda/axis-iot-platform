import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { DynsecError } from "fastify-mosquitto-dynsec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import groupRoutes from "./group.routes.js";

const BASE_URL = "/api/mqtt/group";

const SAMPLE_GROUP = {
  groupname: "greenhouse",
  textname: "Greenhouse Project",
  textdescription: "Sensors for greenhouse tenant",
  roles: [{ rolename: "sensor-role", priority: 1 }],
  clients: [{ username: "sensor-01", priority: 1 }],
};

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockGroupApi = {
    list: vi.fn(),
    create: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);
    app.decorate("dynsec", {
      group: mockGroupApi,
    } as unknown as FastifyInstance["dynsec"]);

    await app.register(groupRoutes, { prefix: BASE_URL });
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
      expect(mockGroupApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(mockGroupApi.list).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 400 when query parameters are invalid", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?offset=-1`,
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockGroupApi.list).not.toHaveBeenCalled();
    });

    it("returns 200 with paginated verbose groups list", async () => {
      mockGroupApi.list.mockResolvedValueOnce({
        totalCount: 1,
        groups: [SAMPLE_GROUP],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?count=10&offset=0`,
      });

      expect(mockGroupApi.list).toHaveBeenCalledWith({
        count: 10,
        offset: 0,
        verbose: true,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 1,
        groups: [SAMPLE_GROUP],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockGroupApi.list.mockRejectedValueOnce(
        new DynsecError("Broker error", "listGroups"),
      );

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch groups");
    });

    it("returns 503 when broker communication fails", async () => {
      mockGroupApi.list.mockRejectedValueOnce(new Error("MQTT disconnected"));

      const res = await app.inject({ method: "GET", url: BASE_URL });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
      expect(res.json().message).toBe("MQTT broker is temporarily unavailable");
    });
  });

  describe("GET /names", () => {
    it("returns 200 with group names list", async () => {
      mockGroupApi.list.mockResolvedValueOnce({
        totalCount: 2,
        groups: ["greenhouse", "hydroponics"],
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/names?count=15&offset=0`,
      });

      expect(mockGroupApi.list).toHaveBeenCalledWith({
        count: 15,
        offset: 0,
        verbose: false,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        totalCount: 2,
        groups: ["greenhouse", "hydroponics"],
      });
    });

    it("returns 500 when DynsecError is thrown", async () => {
      mockGroupApi.list.mockRejectedValueOnce(
        new DynsecError("Broker error", "listGroups"),
      );

      const res = await app.inject({ method: "GET", url: `${BASE_URL}/names` });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to fetch group names");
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
        payload: { groupname: "greenhouse" },
      });

      expect(mockGroupApi.create).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 400 when groupname is empty", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { groupname: "" },
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockGroupApi.create).not.toHaveBeenCalled();
    });

    it("returns 422 when groupname is reserved keyword 'names'", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { groupname: "names" },
      });

      expect(res.statusCode).toBe(httpErrors.unprocessableEntity().statusCode);
      expect(mockGroupApi.create).not.toHaveBeenCalled();
    });

    it("returns 409 when groupname is system group 'admin'", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { groupname: "admin" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(mockGroupApi.create).not.toHaveBeenCalled();
    });

    it("creates group and returns 200", async () => {
      mockGroupApi.create.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {
          groupname: "greenhouse",
          roles: [{ rolename: "sensor-role", priority: 1 }],
        },
      });

      expect(mockGroupApi.create).toHaveBeenCalledWith({
        groupname: "greenhouse",
        roles: [{ rolename: "sensor-role", priority: 1 }],
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "Group created" });
    });

    it("returns 409 when group already exists in Mosquitto", async () => {
      mockGroupApi.create.mockRejectedValueOnce(
        new DynsecError("Group already exists", "createGroup"),
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { groupname: "greenhouse" },
      });

      expect(res.statusCode).toBe(httpErrors.conflict().statusCode);
      expect(res.json().message).toBe("Group already exists");
    });

    it("returns 404 when assigned role does not exist", async () => {
      mockGroupApi.create.mockRejectedValueOnce(
        new DynsecError("Role not found", "createGroup"),
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {
          groupname: "greenhouse",
          roles: [{ rolename: "missing-role" }],
        },
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("Role not found");
    });

    it("returns 503 when broker communication fails", async () => {
      mockGroupApi.create.mockRejectedValueOnce(new Error("Broker timeout"));

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { groupname: "greenhouse" },
      });

      expect(res.statusCode).toBe(httpErrors.serviceUnavailable().statusCode);
    });
  });
});
