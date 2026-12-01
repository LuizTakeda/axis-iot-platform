import type { FastifyReply } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  deleteAuthSchema,
  getAuthSchema,
  getCallbackSchema,
  getMeSchema,
  getRefreshSchema,
} from "./auth.schemas.js";

const COOKIE_DOMAIN_PATH = {
  domain: "app.system.local",
  path: "/",
} as const;

const COOKIE_OPTIONS = {
  ...COOKIE_DOMAIN_PATH,
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
};

const REDIRECT_COOKIE_MAX_AGE = 10 * 60; // 10 minutes
const ACCESS_TOKEN_FALLBACK_MAX_AGE = 15 * 60; // 15 minutes
const REFRESH_TOKEN_FALLBACK_MAX_AGE = 24 * 60 * 60; // 1 day

function isAllowedRedirectUrl(
  redirectTo: string,
  allowedOrigins: string[],
): boolean {
  try {
    return allowedOrigins.includes(new URL(redirectTo).origin);
  } catch {
    return false;
  }
}

type OAuthTokenPayload = {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  refresh_expires_in?: unknown;
};

function setSessionCookies(
  reply: FastifyReply,
  rawToken: OAuthTokenPayload,
): boolean {
  const accessToken = rawToken.access_token;
  if (typeof accessToken !== "string" || !accessToken) {
    return false;
  }

  const accessMaxAge =
    typeof rawToken.expires_in === "number" && rawToken.expires_in > 0
      ? rawToken.expires_in
      : ACCESS_TOKEN_FALLBACK_MAX_AGE;

  reply.setCookie("access_token", accessToken, {
    ...COOKIE_OPTIONS,
    maxAge: accessMaxAge,
  });

  const refreshToken = rawToken.refresh_token;
  if (typeof refreshToken === "string" && refreshToken) {
    const refreshMaxAge =
      typeof rawToken.refresh_expires_in === "number" &&
      rawToken.refresh_expires_in > 0
        ? rawToken.refresh_expires_in
        : REFRESH_TOKEN_FALLBACK_MAX_AGE;

    reply.setCookie("refresh_token", refreshToken, {
      ...COOKIE_OPTIONS,
      maxAge: refreshMaxAge,
    });
  }

  return true;
}

const authRoutes: FastifyPluginAsyncZod = async (fastify) => {
  // ==========================================
  // GET / (Start OAuth2 Login)
  // ==========================================
  fastify.get("", { schema: getAuthSchema }, async (request, reply) => {
    try {
      const url = await fastify.keycloakOAuth2.generateAuthorizationUri(
        request,
        reply,
      );
      const { redirectTo } = request.query;

      reply.clearCookie("redirect_to", COOKIE_DOMAIN_PATH);

      if (
        redirectTo &&
        isAllowedRedirectUrl(redirectTo, fastify.config.CORS_ORIGIN)
      ) {
        reply.setCookie("redirect_to", redirectTo, {
          ...COOKIE_OPTIONS,
          maxAge: REDIRECT_COOKIE_MAX_AGE,
        });
      }

      return reply.redirect(url);
    } catch (error) {
      request.log.error({ err: error }, "Failed to initiate OAuth2 login");
      return reply.internalServerError("Failed to initiate authentication");
    }
  });

  // ==========================================
  // DELETE / (Logout)
  // ==========================================
  fastify.delete("", { schema: deleteAuthSchema }, async (request, reply) => {
    const refreshToken = request.cookies.refresh_token;

    if (refreshToken) {
      try {
        const tokenObj = fastify.keycloakOAuth2.oauth2.createToken({
          refresh_token: refreshToken,
        });

        await tokenObj.revoke("refresh_token");
      } catch (error) {
        request.log.warn(
          { err: error },
          "Failed to revoke refresh token in Keycloak during logout",
        );
      }
    }

    reply.clearCookie("access_token", COOKIE_DOMAIN_PATH);
    reply.clearCookie("refresh_token", COOKIE_DOMAIN_PATH);

    return { message: "ok" };
  });

  // ==========================================
  // GET /callback (OAuth2 Callback)
  // ==========================================
  fastify.get(
    "/callback",
    { schema: getCallbackSchema },
    async (request, reply) => {
      const redirectTo = request.cookies.redirect_to;
      reply.clearCookie("redirect_to", COOKIE_DOMAIN_PATH);

      try {
        const result =
          await fastify.keycloakOAuth2.getAccessTokenFromAuthorizationCodeFlow(
            request,
          );

        if (!setSessionCookies(reply, result.token)) {
          return reply.unauthorized("Invalid token response from provider");
        }

        if (
          !redirectTo ||
          !isAllowedRedirectUrl(redirectTo, fastify.config.CORS_ORIGIN)
        ) {
          return reply.status(200).send({ message: "ok" });
        }

        return reply.redirect(redirectTo);
      } catch (error) {
        request.log.error({ err: error }, "Failed to complete OAuth2 callback");
        return reply.unauthorized();
      }
    },
  );

  // ==========================================
  // GET /refresh (Refresh Access Token)
  // ==========================================
  fastify.get(
    "/refresh",
    { schema: getRefreshSchema },
    async (request, reply) => {
      const refreshToken = request.cookies.refresh_token;

      if (!refreshToken) {
        return reply.unauthorized();
      }

      try {
        const tokenObj = await fastify.keycloakOAuth2.oauth2
          .createToken({
            refresh_token: refreshToken,
          })
          .refresh();

        if (!setSessionCookies(reply, tokenObj.token)) {
          return reply.unauthorized();
        }

        return { message: "ok" };
      } catch (error) {
        request.log.error({ err: error }, "Failed to refresh access token");
        return reply.unauthorized();
      }
    },
  );

  // ==========================================
  // GET /me (Get Current User Profile)
  // ==========================================
  fastify.get(
    "/me",
    {
      onRequest: [fastify.authenticate],
      schema: getMeSchema,
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.unauthorized();
      }

      const { user } = request;

      return {
        id: user.sub,
        name: user.name,
        username: user.preferred_username,
        email: user.email,
        roles: user.realm_access?.roles ?? [],
        groups: user.groups ?? [],
      };
    },
  );
};

export default authRoutes;
