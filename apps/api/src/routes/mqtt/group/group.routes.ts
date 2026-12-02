import type { GroupDetails } from "fastify-mosquitto-dynsec";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatGroupDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemGroup,
} from "../mqtt.helpers.js";
import {
  createGroupSchema,
  getGroupNamesSchema,
  getGroupsSchema,
} from "./group.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const groupRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  // ==========================================
  // GET / (List Groups Verbose)
  // ==========================================
  fastify.get("", { schema: getGroupsSchema }, async (request, reply) => {
    try {
      const data = await fastify.dynsec.group.list({
        count: request.query.count,
        offset: request.query.offset,
        verbose: true,
      });

      const groups = (data.groups ?? [])
        .filter((item): item is GroupDetails => typeof item !== "string")
        .map(formatGroupDetails);

      return {
        totalCount: data.totalCount,
        groups,
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch groups");
    }
  });

  // ==========================================
  // GET /names (List Group Names)
  // ==========================================
  fastify.get(
    "/names",
    { schema: getGroupNamesSchema },
    async (request, reply) => {
      try {
        const data = await fastify.dynsec.group.list({
          count: request.query.count,
          offset: request.query.offset,
          verbose: false,
        });

        const groups = (data.groups ?? []).filter(
          (item): item is string => typeof item === "string",
        );

        return {
          totalCount: data.totalCount,
          groups,
        };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to fetch group names",
        );
      }
    },
  );

  // ==========================================
  // POST / (Create Group)
  // ==========================================
  fastify.post("", { schema: createGroupSchema }, async (request, reply) => {
    const { body } = request;

    if (isReservedMqttName(body.groupname)) {
      return reply.unprocessableEntity(
        "The word 'names' is a reserved keyword.",
      );
    }

    if (isSystemGroup(body.groupname)) {
      return reply.conflict(
        "Cannot create a group with a reserved system name.",
      );
    }

    try {
      await fastify.dynsec.group.create({
        groupname: body.groupname,
        ...(body.roles !== undefined && {
          roles: body.roles.map((r) => ({
            rolename: r.rolename,
            ...(r.priority !== undefined && { priority: r.priority }),
          })),
        }),
      });

      return { message: "Group created" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to create group", {
        conflict: {
          "Group already exists": "Group already exists",
        },
        notFound: {
          "Role not found": "Role not found",
        },
      });
    }
  });
};

export default groupRoutes;
