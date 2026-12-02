import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getTenantAccessSchema } from "./fiware.schemas.js";

const fiwareRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    "/tenant-access",
    {
      onRequest: [fastify.authenticateFiwareTenantAccess],
      schema: getTenantAccessSchema,
    },
    async () => {
      return {
        message: "ok",
      };
    },
  );
};

export default fiwareRoutes;
