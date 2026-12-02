import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getContextJsonldSchema } from "./context-jsonld.schemas.js";

const contextJsonldRoutes: FastifyPluginAsyncZod = async (fastify) => {
  // ==========================================
  // GET /context.jsonld (Raw JSON-LD)
  // ==========================================
  fastify.get(
    "",
    { schema: getContextJsonldSchema },
    async (request, reply) => {
      try {
        const contextFile = await fastify.prisma.fiwareContextFile.findUnique({
          where: { name: "global" },
        });

        if (!contextFile) {
          return reply.notFound("No global context file found");
        }

        reply.header("Content-Type", "application/ld+json; charset=utf-8");
        reply.header("Last-Modified", contextFile.updatedAt.toUTCString());

        return contextFile.file as Record<string, unknown>;
      } catch (error) {
        request.log.error(error, "Failed to serve raw global context file");
        return reply.internalServerError(
          "Failed to serve raw global context file",
        );
      }
    },
  );
};

export default contextJsonldRoutes;
