import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatClientDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemClient,
  type RawClientDetails,
} from "../mqtt.helpers.js";
import {
  createClientSchema,
  getClientNamesSchema,
  getClientsSchema,
} from "./client.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const clientRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  // ==========================================
  // GET / (List Clients Verbose)
  // ==========================================
  fastify.get("", { schema: getClientsSchema }, async (request, reply) => {
    try {
      const data = await fastify.dynsec.client.list({
        count: request.query.count,
        offset: request.query.offset,
        verbose: true,
      });

      const clients = (data.clients ?? [])
        .filter((item): item is RawClientDetails => typeof item !== "string")
        .map(formatClientDetails);

      return {
        totalCount: data.totalCount,
        clients,
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch clients");
    }
  });

  // ==========================================
  // GET /names (List Client Usernames)
  // ==========================================
  fastify.get(
    "/names",
    { schema: getClientNamesSchema },
    async (request, reply) => {
      try {
        const data = await fastify.dynsec.client.list({
          count: request.query.count,
          offset: request.query.offset,
          verbose: false,
        });

        const clients = (data.clients ?? []).filter(
          (item): item is string => typeof item === "string",
        );

        return {
          totalCount: data.totalCount,
          clients,
        };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to fetch client names",
        );
      }
    },
  );

  // ==========================================
  // POST / (Create Client)
  // ==========================================
  fastify.post("", { schema: createClientSchema }, async (request, reply) => {
    const { body } = request;

    if (isReservedMqttName(body.username)) {
      return reply.unprocessableEntity(
        "The word 'names' is a reserved keyword.",
      );
    }

    if (isSystemClient(body.username, fastify.config?.MQTT_BROKER_USERNAME)) {
      return reply.conflict(
        "Cannot create a client with a reserved system name.",
      );
    }

    try {
      await fastify.dynsec.client.create({
        username: body.username,
        password: body.password,
        ...(body.clientid !== undefined && { clientid: body.clientid }),
        ...(body.textname !== undefined && { textname: body.textname }),
        ...(body.textdescription !== undefined && {
          textdescription: body.textdescription,
        }),
        ...(body.groups !== undefined && {
          groups: body.groups.map((g) => ({
            groupname: g.groupname,
            ...(g.priority !== undefined && { priority: g.priority }),
          })),
        }),
        ...(body.roles !== undefined && {
          roles: body.roles.map((r) => ({
            rolename: r.rolename,
            ...(r.priority !== undefined && { priority: r.priority }),
          })),
        }),
      });

      return { message: "Client created" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to create client", {
        conflict: {
          "Client already exists": "Client already exists",
        },
        notFound: {
          "Group not found": "Group not found",
          "Role not found": "Role not found",
        },
      });
    }
  });
};

export default clientRoutes;
