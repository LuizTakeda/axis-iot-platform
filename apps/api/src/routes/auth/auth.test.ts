import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildAuthenticateMock,
  buildTestApp,
} from "@/test/build-test-app.js";
import authRoutes from "./auth.routes.js";

const BASE_URL = "/api/auth";
const ALLOWED_ORIGIN = "https://app.system.local";
const KEYCLOAK_LOGIN_URL =
  "https://auth.system.local/realms/iot/protocol/openid-connect/auth?client_id=web";

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuthenticate = buildAuthenticateMock();
  const mockRevoke = vi.fn();
  const mockRefresh = vi.fn();
  const mockCreateToken = vi.fn(() => ({
    revoke: mockRevoke,
    refresh: mockRefresh,
  }));
  const mockGenerateAuthorizationUri = vi.fn();
  const mockGetAccessTokenFromAuthorizationCodeFlow = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("config", {
      CORS_ORIGIN: [ALLOWED_ORIGIN],
    } as FastifyInstance["config"]);
    app.decorate("authenticate", mockAuthenticate);
    app.decorate("keycloakOAuth2", {
      generateAuthorizationUri: mockGenerateAuthorizationUri,
      getAccessTokenFromAuthorizationCodeFlow:
        mockGetAccessTokenFromAuthorizationCodeFlow,
      oauth2: {
        createToken: mockCreateToken,
      },
    } as unknown as FastifyInstance["keycloakOAuth2"]);

    await app.register(authRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /", () => {
    it("redirects (302) to Keycloak authorization URI without setting redirect_to when omitted", async () => {
      mockGenerateAuthorizationUri.mockResolvedValueOnce(KEYCLOAK_LOGIN_URL);

      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe(KEYCLOAK_LOGIN_URL);
      expect(
        res.cookies.find((c) => c.name === "redirect_to" && c.value !== ""),
      ).toBeUndefined();
    });

    it("sets httpOnly redirect_to cookie when redirectTo matches an allowed CORS origin", async () => {
      mockGenerateAuthorizationUri.mockResolvedValueOnce(KEYCLOAK_LOGIN_URL);
      const targetUrl = `${ALLOWED_ORIGIN}/dashboard`;

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?redirectTo=${encodeURIComponent(targetUrl)}`,
      });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe(KEYCLOAK_LOGIN_URL);

      const setRedirectCookie = res.cookies.find(
        (c) => c.name === "redirect_to" && c.value === targetUrl,
      );
      expect(setRedirectCookie).toMatchObject({
        name: "redirect_to",
        value: targetUrl,
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        domain: "app.system.local",
        path: "/",
        maxAge: 600,
      });
    });

    it("does not set redirect_to cookie when redirectTo origin is not allowed", async () => {
      mockGenerateAuthorizationUri.mockResolvedValueOnce(KEYCLOAK_LOGIN_URL);

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?redirectTo=${encodeURIComponent("https://evil.example.com/phish")}`,
      });

      expect(res.statusCode).toBe(302);
      expect(
        res.cookies.find((c) => c.name === "redirect_to" && c.value !== ""),
      ).toBeUndefined();
    });

    it("returns 400 when redirectTo is not a valid URL", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}?redirectTo=not-a-valid-url`,
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockGenerateAuthorizationUri).not.toHaveBeenCalled();
    });

    it("returns 500 when authorization URI generation fails", async () => {
      mockGenerateAuthorizationUri.mockRejectedValueOnce(
        new Error("OIDC discovery failed"),
      );

      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to initiate authentication");
    });
  });

  describe("DELETE /", () => {
    it("revokes refresh_token in Keycloak and clears session cookies", async () => {
      mockRevoke.mockResolvedValueOnce(undefined);

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
        cookies: {
          refresh_token: "sample-refresh-token",
        },
      });

      expect(mockCreateToken).toHaveBeenCalledWith({
        refresh_token: "sample-refresh-token",
      });
      expect(mockRevoke).toHaveBeenCalledWith("refresh_token");
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });

      expect(
        res.cookies.find((c) => c.name === "access_token")?.value,
      ).toBe("");
      expect(
        res.cookies.find((c) => c.name === "refresh_token")?.value,
      ).toBe("");
    });

    it("still clears cookies and returns 200 when Keycloak revocation throws", async () => {
      mockRevoke.mockRejectedValueOnce(new Error("Keycloak unreachable"));

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
        cookies: {
          refresh_token: "expired-refresh-token",
        },
      });

      expect(mockRevoke).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
      expect(
        res.cookies.find((c) => c.name === "access_token")?.value,
      ).toBe("");
    });

    it("clears cookies without calling Keycloak when refresh_token cookie is absent", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
      });

      expect(mockCreateToken).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
    });
  });

  describe("GET /callback", () => {
    it("sets session cookies with fallback maxAge and returns 200 ok when redirect_to is absent", async () => {
      mockGetAccessTokenFromAuthorizationCodeFlow.mockResolvedValueOnce({
        token: {
          access_token: "new-access-token",
          refresh_token: "new-refresh-token",
        },
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/callback?code=abc`,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });

      expect(res.cookies.find((c) => c.name === "access_token")).toMatchObject({
        value: "new-access-token",
        maxAge: 900,
        httpOnly: true,
      });
      expect(res.cookies.find((c) => c.name === "refresh_token")).toMatchObject(
        {
          value: "new-refresh-token",
          maxAge: 86400,
          httpOnly: true,
        },
      );
    });

    it("sets session cookies with provider expiry, clears redirect_to, and redirects (302)", async () => {
      mockGetAccessTokenFromAuthorizationCodeFlow.mockResolvedValueOnce({
        token: {
          access_token: "new-access-token",
          expires_in: 300,
          refresh_token: "new-refresh-token",
          refresh_expires_in: 1800,
        },
      });
      const redirectUrl = `${ALLOWED_ORIGIN}/devices`;

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/callback?code=abc`,
        cookies: {
          redirect_to: redirectUrl,
        },
      });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe(redirectUrl);
      expect(
        res.cookies.find((c) => c.name === "access_token")?.maxAge,
      ).toBe(300);
      expect(
        res.cookies.find((c) => c.name === "refresh_token")?.maxAge,
      ).toBe(1800);
      expect(
        res.cookies.find((c) => c.name === "redirect_to")?.value,
      ).toBe("");
    });

    it("returns 200 ok instead of redirecting when redirect_to cookie is disallowed or malformed", async () => {
      for (const unsafeRedirect of ["https://attacker.example", ":::invalid"]) {
        mockGetAccessTokenFromAuthorizationCodeFlow.mockResolvedValueOnce({
          token: {
            access_token: "new-access-token",
          },
        });

        const res = await app.inject({
          method: "GET",
          url: `${BASE_URL}/callback?code=abc`,
          cookies: {
            redirect_to: unsafeRedirect,
          },
        });

        expect(res.statusCode).toBe(200);
        expect(res.json()).toEqual({ message: "ok" });
      }
    });

    it("returns 401 when provider token payload has no access_token", async () => {
      mockGetAccessTokenFromAuthorizationCodeFlow.mockResolvedValueOnce({
        token: {},
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/callback?code=abc`,
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("clears redirect_to cookie and returns 401 when authorization code exchange fails", async () => {
      mockGetAccessTokenFromAuthorizationCodeFlow.mockRejectedValueOnce(
        new Error("Invalid authorization code"),
      );

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/callback?code=invalid`,
        cookies: {
          redirect_to: `${ALLOWED_ORIGIN}/devices`,
        },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
      expect(
        res.cookies.find((c) => c.name === "redirect_to")?.value,
      ).toBe("");
    });
  });

  describe("GET /refresh", () => {
    it("returns 401 when refresh_token cookie is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/refresh`,
      });

      expect(mockCreateToken).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("refreshes access and refresh tokens and returns 200 ok", async () => {
      mockRefresh.mockResolvedValueOnce({
        token: {
          access_token: "refreshed-access-token",
          expires_in: 600,
          refresh_token: "rotated-refresh-token",
          refresh_expires_in: 3600,
        },
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/refresh`,
        cookies: {
          refresh_token: "valid-refresh-token",
        },
      });

      expect(mockCreateToken).toHaveBeenCalledWith({
        refresh_token: "valid-refresh-token",
      });
      expect(mockRefresh).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ message: "ok" });
      expect(res.cookies.find((c) => c.name === "access_token")).toMatchObject({
        value: "refreshed-access-token",
        maxAge: 600,
      });
      expect(res.cookies.find((c) => c.name === "refresh_token")).toMatchObject(
        {
          value: "rotated-refresh-token",
          maxAge: 3600,
        },
      );
    });

    it("returns 401 when refreshed token payload is missing access_token", async () => {
      mockRefresh.mockResolvedValueOnce({
        token: {},
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/refresh`,
        cookies: {
          refresh_token: "valid-refresh-token",
        },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 401 when Keycloak token refresh fails", async () => {
      mockRefresh.mockRejectedValueOnce(new Error("Refresh token expired"));

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/refresh`,
        cookies: {
          refresh_token: "expired-refresh-token",
        },
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });
  });

  describe("GET /me", () => {
    it("blocks requests when authenticate hook rejects with 401", async () => {
      mockAuthenticate.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/me`,
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 401 when request.user is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/me`,
      });

      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("returns 200 with authenticated user profile, roles, and groups", async () => {
      mockAuthenticate.mockImplementationOnce(async (req) => {
        req.user = {
          sub: "550e8400-e29b-41d4-a716-446655440000",
          name: "Admin User",
          preferred_username: "admin",
          email: "admin@system.local",
          realm_access: { roles: ["system-admin"] },
          groups: ["greenhouse"],
        };
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/me`,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Admin User",
        username: "admin",
        email: "admin@system.local",
        roles: ["system-admin"],
        groups: ["greenhouse"],
      });
    });

    it("defaults roles and groups to empty arrays when omitted from token", async () => {
      mockAuthenticate.mockImplementationOnce(async (req) => {
        req.user = {
          sub: "550e8400-e29b-41d4-a716-446655440000",
          name: "Viewer User",
          preferred_username: "viewer",
          email: "viewer@system.local",
        };
      });

      const res = await app.inject({
        method: "GET",
        url: `${BASE_URL}/me`,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Viewer User",
        username: "viewer",
        email: "viewer@system.local",
        roles: [],
        groups: [],
      });
    });
  });
});
