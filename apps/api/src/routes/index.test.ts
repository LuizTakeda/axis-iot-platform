import { fastifySSE } from "@fastify/sse";
import { type FastifyInstance, type HTTPMethods } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildAuthenticateAdminMock,
  buildAuthenticateFiwareTenantAccessMock,
  buildAuthenticateMock,
  buildTestApp,
} from "@/test/build-test-app.js";
import apiRoutes from "./index.js";

const BASE_URL = "/api";

const EXPECTED_ROUTES: Array<[HTTPMethods, string]> = [
  // Core
  ["GET", "/api"],

  // Auth
  ["GET", "/api/auth"],
  ["DELETE", "/api/auth"],
  ["GET", "/api/auth/callback"],
  ["GET", "/api/auth/refresh"],
  ["GET", "/api/auth/me"],
  ["GET", "/api/auth/fiware/tenant-access"],

  // FIWARE
  ["GET", "/api/fiware/context-file"],
  ["POST", "/api/fiware/context-file"],
  ["DELETE", "/api/fiware/context-file"],
  ["GET", "/api/fiware/context-file/context.jsonld"],
  ["GET", "/api/fiware/event"],

  // MQTT Clients
  ["GET", "/api/mqtt/client"],
  ["GET", "/api/mqtt/client/names"],
  ["POST", "/api/mqtt/client"],
  ["GET", "/api/mqtt/client/:username"],
  ["DELETE", "/api/mqtt/client/:username"],
  ["POST", "/api/mqtt/client/:username/enable"],
  ["POST", "/api/mqtt/client/:username/disable"],
  ["PUT", "/api/mqtt/client/:username/password"],
  ["POST", "/api/mqtt/client/:username/roles"],
  ["DELETE", "/api/mqtt/client/:username/roles"],

  // MQTT Groups
  ["GET", "/api/mqtt/group"],
  ["GET", "/api/mqtt/group/names"],
  ["POST", "/api/mqtt/group"],
  ["GET", "/api/mqtt/group/:groupname"],
  ["DELETE", "/api/mqtt/group/:groupname"],
  ["POST", "/api/mqtt/group/:groupname/clients"],
  ["DELETE", "/api/mqtt/group/:groupname/clients"],
  ["POST", "/api/mqtt/group/:groupname/roles"],
  ["DELETE", "/api/mqtt/group/:groupname/roles"],

  // MQTT Roles
  ["GET", "/api/mqtt/role"],
  ["GET", "/api/mqtt/role/names"],
  ["POST", "/api/mqtt/role"],
  ["GET", "/api/mqtt/role/:name"],
  ["DELETE", "/api/mqtt/role/:name"],
  ["POST", "/api/mqtt/role/:name/acls"],
  ["DELETE", "/api/mqtt/role/:name/acls"],

  // NGSI-LD
  ["POST", "/api/ngsi-ld/subscription"],
];

describe("apiRoutes (/api)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();

    await app.register(fastifySSE);
    app.decorate("authenticate", buildAuthenticateMock());
    app.decorate("authenticateAdmin", buildAuthenticateAdminMock());
    app.decorate(
      "authenticateFiwareTenantAccess",
      buildAuthenticateFiwareTenantAccessMock(),
    );

    await app.register(apiRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("compiles all route plugins without prefix or radix-tree collisions", async () => {
    const res = await app.inject({
      method: "GET",
      url: BASE_URL,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it.each(EXPECTED_ROUTES)("registers %s %s", (method, url) => {
    expect(app.hasRoute({ method, url })).toBe(true);
  });
});
