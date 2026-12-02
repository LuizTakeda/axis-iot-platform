import fp from "fastify-plugin";
import { type FastifyInstance } from "fastify";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  AuthRoles,
  type AuthPlugin,
  type AuthUserPayload,
  type KeycloakUserPayload,
} from "./auth.types.js";

declare module "fastify" {
  interface FastifyInstance {
    auth: AuthPlugin;
  }

  interface FastifyRequest {
    user?: AuthUserPayload;
  }
}

export default fp(async (fastify: FastifyInstance) => {
  const KEYCLOAK_ISSUER = `${fastify.config.KEYCLOAK_URL}/realms/${fastify.config.KEYCLOAK_REALM}`;
  const JWKS_URI = new URL(`${KEYCLOAK_ISSUER}/protocol/openid-connect/certs`);
  const JWKS = createRemoteJWKSet(JWKS_URI);

  const verify: AuthPlugin["verify"] = async (request, reply) => {
    const token = request.cookies.access_token;

    if (!token) {
      return reply.unauthorized();
    }

    try {
      const { payload } = await jwtVerify<KeycloakUserPayload>(token, JWKS, {
        issuer: KEYCLOAK_ISSUER,
      });

      request.user = {
        id: payload.sub,
        name: payload.name,
        username: payload.preferred_username,
        email: payload.email,
        groups: payload.groups ?? [],
        roles: payload.realm_access?.roles ?? [],
      };
    } catch {
      return reply.unauthorized();
    }
  };

  const requireRole: AuthPlugin["requireRole"] = (roles) => {
    return async (request, reply) => {
      const { user } = request;

      if (!user) {
        return reply.unauthorized();
      }

      if (!roles.some((role) => user.roles.includes(role))) {
        return reply.forbidden();
      }
    };
  };

  const requireTenantAccess: AuthPlugin["requireTenantAccess"] = async (
    request,
    reply,
  ) => {
    const { user } = request;

    if (!user) {
      return reply.unauthorized();
    }

    const rawNgsiTenant = request.headers["ngsild-tenant"];
    const rawFiwareService = request.headers["fiware-service"];

    if (
      Array.isArray(rawNgsiTenant) ||
      Array.isArray(rawFiwareService) ||
      rawNgsiTenant?.includes(",") ||
      rawFiwareService?.includes(",")
    ) {
      return reply.forbidden(
        "Multiple tenant headers are not allowed in a single request.",
      );
    }

    if (
      rawNgsiTenant &&
      rawFiwareService &&
      rawNgsiTenant !== rawFiwareService
    ) {
      return reply.forbidden(
        "Mismatched ngsild-tenant and fiware-Service headers.",
      );
    }

    const tenant = rawNgsiTenant ?? rawFiwareService;

    if (!tenant) {
      return reply.forbidden(
        "Missing FIWARE tenant header (ngsild-tenant or fiware-Service).",
      );
    }

    const hasTenantAccess =
      user.groups.includes(tenant) ||
      user.roles.includes(AuthRoles.SYSTEM_ADMIN);

    if (!hasTenantAccess) {
      return reply.forbidden(
        `You do not have access to the '${tenant}' tenant.`,
      );
    }
  };

  fastify.decorate("auth", {
    verify,
    requireRole,
    requireTenantAccess,
  });
});
