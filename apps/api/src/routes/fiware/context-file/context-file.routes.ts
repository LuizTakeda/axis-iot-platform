import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  deleteContextSchema,
  getContextSchema,
  postContextSchema,
} from "./context-file.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const contextFileRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  // ==========================================
  // GET (Get Global Context File)
  // ==========================================
  fastify.get("", { schema: getContextSchema }, async (request, reply) => {
    try {
      const contextFile = await fastify.prisma.fiwareContextFile.findUnique({
        where: { name: "global" },
      });

      if (!contextFile) {
        return reply.notFound("No global context file found");
      }

      return {
        name: contextFile.name,
        file: contextFile.file as Record<string, unknown>,
        createdAt: contextFile.createdAt,
        updatedAt: contextFile.updatedAt,
      };
    } catch (error) {
      request.log.error(error, "Failed to retrieve global context file");

      return reply.internalServerError(
        "Failed to retrieve global context file",
      );
    }
  });

  // ==========================================
  // POST (Create or Update Context File)
  // ==========================================
  fastify.post("", { schema: postContextSchema }, async (request, reply) => {
    try {
      const { file } = request.body;

      await fastify.prisma.fiwareContextFile.upsert({
        where: { name: "global" },
        create: {
          name: "global",
          file,
        },
        update: {
          file,
        },
      });

      return {
        message: "Global context file updated successfully.",
      };
    } catch (error) {
      request.log.error(error, "Failed to save global context file");

      return reply.internalServerError("Failed to save global context file");
    }
  });

  // ==========================================
  // DELETE (Delete Context File)
  // ==========================================
  fastify.delete(
    "",
    { schema: deleteContextSchema },
    async (request, reply) => {
      try {
        const existing = await fastify.prisma.fiwareContextFile.findUnique({
          where: { name: "global" },
        });

        if (!existing) {
          return reply.notFound("No global context file found");
        }

        await fastify.prisma.fiwareContextFile.delete({
          where: { name: "global" },
        });

        return {
          message: "Global context file was deleted successfully.",
        };
      } catch (error) {
        request.log.error(error, "Failed to delete global context file");

        return reply.internalServerError(
          "Failed to delete global context file",
        );
      }
    },
  );
};

export default contextFileRoutes;
