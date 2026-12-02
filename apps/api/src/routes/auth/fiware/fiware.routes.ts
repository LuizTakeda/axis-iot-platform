import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  getAdminAndTenantAccessSchema,
  getTenantAccessSchema,
} from "./fiware.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const fiwareRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    "/tenant-access",
    {
      onRequest: [fastify.auth.verify, fastify.auth.requireTenantAccess],
      schema: getTenantAccessSchema,
    },
    async () => {
      return {
        message: "ok",
      };
    },
  );

  fastify.get(
    "/admin-and-tenant-access",
    {
      onRequest: [
        fastify.auth.verify,
        fastify.auth.requireRole([
          AuthRoles.PROJECT_ADMIN,
          AuthRoles.SYSTEM_ADMIN,
        ]),
        fastify.auth.requireTenantAccess,
      ],
      schema: getAdminAndTenantAccessSchema,
    },
    async () => {
      return {
        message: "ok",
      };
    },
  );
};

export default fiwareRoutes;
