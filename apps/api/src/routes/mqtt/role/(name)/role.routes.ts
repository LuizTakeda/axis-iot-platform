import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatRoleDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemRole,
} from "../../mqtt.helpers.js";
import {
  addRoleAclSchema,
  deleteRoleSchema,
  getRoleSchema,
  removeRoleAclSchema,
} from "./role.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const roleNameRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  fastify.addHook<{ Params: { name?: string } }>(
    "preHandler",
    async (request, reply) => {
      const { name } = request.params;
      if (!name) return;

      if (isReservedMqttName(name)) {
        return reply.unprocessableEntity(
          "The word 'names' is a reserved keyword.",
        );
      }

      if (request.method !== "GET" && isSystemRole(name)) {
        return reply.forbidden(
          `System role '${name}' cannot be modified directly.`,
        );
      }
    },
  );

  // ==========================================
  // GET /:name (Get Specific Role)
  // ==========================================
  fastify.get("", { schema: getRoleSchema }, async (request, reply) => {
    try {
      const role = await fastify.dynsec.role.get({
        rolename: request.params.name,
      });

      return {
        role: formatRoleDetails(role),
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch role", {
        notFound: {
          "Role not found": "Role not found",
        },
      });
    }
  });

  // ==========================================
  // DELETE /:name (Delete Role)
  // ==========================================
  fastify.delete("", { schema: deleteRoleSchema }, async (request, reply) => {
    try {
      await fastify.dynsec.role.remove({ rolename: request.params.name });

      return { message: "Role deleted" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to delete role", {
        notFound: {
          "Role not found": "Role not found",
        },
      });
    }
  });

  // ==========================================
  // POST /:name/acls (Add ACL)
  // ==========================================
  fastify.post(
    "/acls",
    { schema: addRoleAclSchema },
    async (request, reply) => {
      const { params, body } = request;

      try {
        await fastify.dynsec.role.addACL({
          rolename: params.name,
          acltype: body.acltype,
          topic: body.topic,
          priority: body.priority,
          allow: body.allow,
        });

        return { message: "ACL added" };
      } catch (error) {
        return handleMqttError(request, reply, error, "Failed to add ACL", {
          notFound: {
            "Role not found": "Role not found",
          },
          conflict: {
            "ACL with this topic already exists":
              "ACL with this topic already exists",
          },
        });
      }
    },
  );

  // ==========================================
  // DELETE /:name/acls (Remove ACL)
  // ==========================================
  fastify.delete(
    "/acls",
    { schema: removeRoleAclSchema },
    async (request, reply) => {
      const { params, body } = request;

      try {
        await fastify.dynsec.role.removeACL({
          rolename: params.name,
          acltype: body.acltype,
          topic: body.topic,
        });

        return { message: "ACL removed successfully" };
      } catch (error) {
        return handleMqttError(request, reply, error, "Failed to remove ACL", {
          notFound: {
            "Role not found": "Role not found",
            "ACL not found": "ACL rule not found in role",
            "ACL does not exist": "ACL rule not found in role",
          },
        });
      }
    },
  );
};

export default roleNameRoutes;
