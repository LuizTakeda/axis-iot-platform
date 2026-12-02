import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatGroupDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemGroup,
} from "../../mqtt.helpers.js";
import {
  addGroupClientSchema,
  addGroupRoleSchema,
  deleteGroupSchema,
  getGroupSchema,
  removeGroupClientSchema,
  removeGroupRoleSchema,
} from "./groupname.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const groupNameRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  fastify.addHook<{ Params: { groupname?: string } }>(
    "preHandler",
    async (request, reply) => {
      const { groupname } = request.params;
      if (!groupname) return;

      if (isReservedMqttName(groupname)) {
        return reply.unprocessableEntity(
          "The word 'names' is a reserved keyword.",
        );
      }

      if (request.method !== "GET" && isSystemGroup(groupname)) {
        return reply.forbidden(
          `System group '${groupname}' cannot be modified directly.`,
        );
      }
    },
  );

  // ==========================================
  // GET /:groupname (Get Group)
  // ==========================================
  fastify.get("", { schema: getGroupSchema }, async (request, reply) => {
    try {
      const group = await fastify.dynsec.group.get({
        groupname: request.params.groupname,
      });

      return {
        group: formatGroupDetails(group),
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch group", {
        notFound: {
          "Group not found": "Group not found",
        },
      });
    }
  });

  // ==========================================
  // DELETE /:groupname (Delete Group)
  // ==========================================
  fastify.delete("", { schema: deleteGroupSchema }, async (request, reply) => {
    try {
      await fastify.dynsec.group.remove({
        groupname: request.params.groupname,
      });

      return { message: "Group deleted" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to delete group", {
        notFound: {
          "Group not found": "Group not found",
        },
      });
    }
  });

  // ==========================================
  // POST /:groupname/clients (Add Group Client)
  // ==========================================
  fastify.post(
    "/clients",
    { schema: addGroupClientSchema },
    async (request, reply) => {
      const { params, body } = request;

      try {
        await fastify.dynsec.group.addClient({
          groupname: params.groupname,
          username: body.username,
          ...(body.priority !== undefined && { priority: body.priority }),
        });

        return { message: "Client added to group" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to add client to group",
          {
            notFound: {
              "Group not found": "Group not found",
              "Client not found": "Client not found",
            },
            conflict: {
              "Client is already in this group":
                "Client is already in this group",
              "Client already in group": "Client is already in this group",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // DELETE /:groupname/clients (Remove Group Client)
  // ==========================================
  fastify.delete(
    "/clients",
    { schema: removeGroupClientSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.group.removeClient({
          groupname: request.params.groupname,
          username: request.body.username,
        });

        return { message: "Client removed from group" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to remove client from group",
          {
            notFound: {
              "Group not found": "Group not found",
              "Client not found": "Client not found",
              "Client not in group": "Client is not in this group",
              "Client is not in group": "Client is not in this group",
              "Client is not in this group": "Client is not in this group",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // POST /:groupname/roles (Add Group Role)
  // ==========================================
  fastify.post(
    "/roles",
    { schema: addGroupRoleSchema },
    async (request, reply) => {
      const { params, body } = request;

      try {
        await fastify.dynsec.group.addRole({
          groupname: params.groupname,
          rolename: body.rolename,
          ...(body.priority !== undefined && { priority: body.priority }),
        });

        return { message: "Role added to group" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to add role to group",
          {
            notFound: {
              "Group not found": "Group not found",
              "Role not found": "Role not found",
            },
            conflict: {
              "Group is already in this role": "Role is already in this group",
              "Role already in group": "Role is already in this group",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // DELETE /:groupname/roles (Remove Group Role)
  // ==========================================
  fastify.delete(
    "/roles",
    { schema: removeGroupRoleSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.group.removeRole({
          groupname: request.params.groupname,
          rolename: request.body.rolename,
        });

        return { message: "Role removed from group" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to remove role from group",
          {
            notFound: {
              "Group not found": "Group not found",
              "Role not found": "Role not found",
              "Role not associated with group": "Role is not in this group",
              "Role not in group": "Role is not in this group",
              "Group is not in this role": "Role is not in this group",
            },
          },
        );
      }
    },
  );
};

export default groupNameRoutes;
