import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fastify, type FastifyInstance } from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifySensible, { httpErrors } from "@fastify/sensible";
import { createRemoteJWKSet, jwtVerify } from "jose";
import authPlugin from "@plugins/auth/auth.js";
import { AuthRoles, type KeycloakUserPayload } from "./auth.types.js";

vi.mock("jose", () => ({
  createRemoteJWKSet: vi.fn(() => vi.fn()),
  jwtVerify: vi.fn(),
}));

const KEYCLOAK_URL = "https://auth.system.local";
const KEYCLOAK_REALM = "master";
const EXPECTED_ISSUER = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}`;

function createMockPayload(
  overrides: Partial<KeycloakUserPayload> = {},
): KeycloakUserPayload {
  return {
    sub: "user-123",
    name: "Test User",
    preferred_username: "testuser",
    email: "test@test.com",
    realm_access: { roles: [] },
    groups: ["greenhouse"],
    ...overrides,
  };
}

describe("authPlugin", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();

    app = fastify();

    await app.register(fastifyCookie);
    await app.register(fastifySensible);

    app.decorate("config", {
      KEYCLOAK_URL,
      KEYCLOAK_REALM,
    } as FastifyInstance["config"]);

    await app.register(authPlugin);

    app.get("/verify", { onRequest: [app.auth.verify] }, async (req) => ({
      user: req.user,
    }));

    app.get(
      "/system-admin",
      {
        onRequest: [
          app.auth.verify,
          app.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
        ],
      },
      async () => ({ ok: true }),
    );

    app.get(
      "/project-or-system-admin",
      {
        onRequest: [
          app.auth.verify,
          app.auth.requireRole([
            AuthRoles.PROJECT_ADMIN,
            AuthRoles.SYSTEM_ADMIN,
          ]),
        ],
      },
      async () => ({ ok: true }),
    );

    app.get(
      "/role-without-verify",
      { onRequest: [app.auth.requireRole([AuthRoles.SYSTEM_ADMIN])] },
      async () => ({ ok: true }),
    );

    app.get(
      "/tenant",
      { onRequest: [app.auth.verify, app.auth.requireTenantAccess] },
      async () => ({ ok: true }),
    );

    app.get(
      "/tenant-without-verify",
      { onRequest: [app.auth.requireTenantAccess] },
      async () => ({ ok: true }),
    );

    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("initializes JWKS once using KEYCLOAK_URL and KEYCLOAK_REALM", () => {
    expect(createRemoteJWKSet).toHaveBeenCalledOnce();
    expect(createRemoteJWKSet).toHaveBeenCalledWith(
      new URL(`${EXPECTED_ISSUER}/protocol/openid-connect/certs`),
    );
  });

  describe("auth.verify", () => {
    it("returns unauthorized when access_token cookie is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/verify",
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
      expect(jwtVerify).not.toHaveBeenCalled();
    });

    it("returns unauthorized when jwtVerify rejects the token", async () => {
      vi.mocked(jwtVerify).mockRejectedValueOnce(new Error("Expired token"));

      const res = await app.inject({
        method: "GET",
        url: "/verify",
        cookies: { access_token: "invalid_token" },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
      expect(jwtVerify).toHaveBeenCalledOnce();
      expect(jwtVerify).toHaveBeenCalledWith(
        "invalid_token",
        expect.any(Function),
        { issuer: EXPECTED_ISSUER },
      );
    });

    it("returns 200 and normalizes request.user when token is valid", async () => {
      const payload = createMockPayload({
        realm_access: { roles: [AuthRoles.PROJECT_ADMIN] },
        groups: ["alpha", "beta"],
      });

      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload,
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/verify",
        cookies: { access_token: "valid_token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        user: {
          id: "user-123",
          name: "Test User",
          username: "testuser",
          email: "test@test.com",
          roles: [AuthRoles.PROJECT_ADMIN],
          groups: ["alpha", "beta"],
        },
      });
    });

    it("defaults roles and groups to empty arrays when omitted from token", async () => {
      const payload = createMockPayload();
      delete payload.realm_access;
      delete payload.groups;

      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload,
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/verify",
        cookies: { access_token: "valid_token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        user: {
          id: "user-123",
          name: "Test User",
          username: "testuser",
          email: "test@test.com",
          roles: [],
          groups: [],
        },
      });
    });
  });

  describe("auth.requireRole", () => {
    it("returns unauthorized if called without a verified user on request", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/role-without-verify",
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns unauthorized when access_token cookie is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/system-admin",
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns forbidden when user lacks the required role", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ realm_access: { roles: ["member"] } }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/system-admin",
        cookies: { access_token: "valid_token" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 200 when user has the required single role", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({
          realm_access: { roles: [AuthRoles.SYSTEM_ADMIN] },
        }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/system-admin",
        cookies: { access_token: "valid_token" },
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns 200 when user has at least one of multiple allowed roles", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({
          realm_access: { roles: [AuthRoles.PROJECT_ADMIN] },
        }),
        protectedHeader: { alg: "RS256" },
      });

      const projectAdminRes = await app.inject({
        method: "GET",
        url: "/project-or-system-admin",
        cookies: { access_token: "valid_token" },
      });

      expect(projectAdminRes.statusCode).toBe(200);

      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({
          realm_access: { roles: [AuthRoles.SYSTEM_ADMIN] },
        }),
        protectedHeader: { alg: "RS256" },
      });

      const systemAdminRes = await app.inject({
        method: "GET",
        url: "/project-or-system-admin",
        cookies: { access_token: "valid_token" },
      });

      expect(systemAdminRes.statusCode).toBe(200);
    });
  });

  describe("auth.requireTenantAccess", () => {
    it("returns unauthorized if called without a verified user on request", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/tenant-without-verify",
        headers: { "ngsild-tenant": "alpha" },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns unauthorized when access_token cookie is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        headers: { "ngsild-tenant": "alpha" },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns forbidden when multiple ngsild-tenant headers are sent as an array", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": ["alpha", "beta"] },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain("Multiple tenant headers");
    });

    it("returns forbidden when multiple fiware-service headers are sent as an array", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "fiware-service": ["alpha", "beta"] },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain("Multiple tenant headers");
    });

    it("returns forbidden when comma-separated tenant values are sent", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const ngsiRes = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": "alpha,beta" },
      });

      expect(ngsiRes.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(ngsiRes.json().message).toContain("Multiple tenant headers");

      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const fiwareRes = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "fiware-service": "alpha,beta" },
      });

      expect(fiwareRes.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(fiwareRes.json().message).toContain("Multiple tenant headers");
    });

    it("returns forbidden when tenant headers are missing", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload(),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain("Missing FIWARE tenant header");
    });

    it("returns forbidden when ngsild-tenant and fiware-service do not match", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: {
          "ngsild-tenant": "alpha",
          "fiware-service": "beta",
        },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain("Mismatched");
    });

    it("returns forbidden when user is not a member of the requested tenant", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": "beta" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain(
        "You do not have access to the 'beta' tenant.",
      );
    });

    it("returns 200 when ngsild-tenant matches a group in user.groups", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": "alpha" },
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns 200 when fiware-service matches a group in user.groups", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "fiware-service": "alpha" },
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns 200 when both ngsild-tenant and fiware-service match the same allowed group", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({ groups: ["alpha"] }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: {
          "ngsild-tenant": "alpha",
          "fiware-service": "alpha",
        },
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns 200 when user has SYSTEM_ADMIN role even if not in the requested tenant group", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({
          groups: [],
          realm_access: { roles: [AuthRoles.SYSTEM_ADMIN] },
        }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": "beta" },
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns forbidden when user has PROJECT_ADMIN role but is not in the requested tenant group", async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: createMockPayload({
          groups: ["alpha"],
          realm_access: { roles: [AuthRoles.PROJECT_ADMIN] },
        }),
        protectedHeader: { alg: "RS256" },
      });

      const res = await app.inject({
        method: "GET",
        url: "/tenant",
        cookies: { access_token: "valid_token" },
        headers: { "ngsild-tenant": "beta" },
      });

      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
      expect(res.json().message).toContain(
        "You do not have access to the 'beta' tenant.",
      );
    });
  });
});
