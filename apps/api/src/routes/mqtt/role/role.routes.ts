import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatRoleDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemRole,
  type RawRoleDetails,
} from "../mqtt.helpers.js";
import {
  createRoleSchema,
  getRoleNamesSchema,
  getRolesSchema,
} from "./role.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const roleRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  // ==========================================
  // GET / (List Roles)
  // ==========================================
  fastify.get("", { schema: getRolesSchema }, async (request, reply) => {
    try {
      const data = await fastify.dynsec.role.list({
        count: request.query.count,
        offset: request.query.offset,
        verbose: true,
      });

      const roles = (data.roles ?? [])
        .filter((item): item is RawRoleDetails => typeof item !== "string")
        .map(formatRoleDetails);

      return {
        totalCount: data.totalCount,
        roles,
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch roles");
    }
  });

  // ==========================================
  // GET /names (List Role Names)
  // ==========================================
  fastify.get(
    "/names",
    { schema: getRoleNamesSchema },
    async (request, reply) => {
      try {
        const data = await fastify.dynsec.role.list({
          count: request.query.count,
          offset: request.query.offset,
          verbose: false,
        });

        const roles = (data.roles ?? []).filter(
          (item): item is string => typeof item === "string",
        );

        return {
          totalCount: data.totalCount,
          roles,
        };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to fetch role names",
        );
      }
    },
  );

  // ==========================================
  // POST / (Create Role)
  // ==========================================
  fastify.post("", { schema: createRoleSchema }, async (request, reply) => {
    const { body } = request;

    if (isReservedMqttName(body.rolename)) {
      return reply.unprocessableEntity(
        "The word 'names' is a reserved keyword.",
      );
    }

    if (isSystemRole(body.rolename)) {
      return reply.conflict(
        "Cannot create a role with a reserved system name.",
      );
    }

    try {
      await fastify.dynsec.role.create({
        rolename: body.rolename,
        ...(body.textname !== undefined && { textname: body.textname }),
        ...(body.textdescription !== undefined && {
          textdescription: body.textdescription,
        }),
        ...(body.acls !== undefined && { acls: body.acls }),
      });

      return { message: "Role created" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to create role", {
        conflict: {
          "Role already exists": "Role already exists",
        },
      });
    }
  });
};

export default roleRoutes;
