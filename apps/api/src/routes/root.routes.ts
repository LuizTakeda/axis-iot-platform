import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getRootSchema } from "./root.schemas.js";

const rootRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get("/", { schema: getRootSchema }, async () => {
    return {
      status: "ok",
    };
  });
};

export default rootRoutes;
