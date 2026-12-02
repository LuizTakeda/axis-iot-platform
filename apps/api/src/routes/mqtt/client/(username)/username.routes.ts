import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  formatClientDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemClient,
} from "../../mqtt.helpers.js";
import {
  addClientRoleSchema,
  deleteClientSchema,
  disableClientSchema,
  enableClientSchema,
  getClientSchema,
  removeClientRoleSchema,
  setClientPasswordSchema,
} from "./username.schemas.js";
import { AuthRoles } from "@/plugins/auth/auth.types.js";

const clientUsernameRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook("onRequest", fastify.auth.verify);
  fastify.addHook(
    "onRequest",
    fastify.auth.requireRole([AuthRoles.SYSTEM_ADMIN]),
  );

  fastify.addHook<{ Params: { username?: string } }>(
    "preHandler",
    async (request, reply) => {
      const { username } = request.params;
      if (!username) return;

      if (isReservedMqttName(username)) {
        return reply.unprocessableEntity(
          "The word 'names' is a reserved keyword.",
        );
      }

      if (
        request.method !== "GET" &&
        isSystemClient(username, fastify.config?.MQTT_BROKER_USERNAME)
      ) {
        return reply.forbidden(
          `System client '${username}' cannot be modified directly.`,
        );
      }
    },
  );

  // ==========================================
  // GET /:username (Get Client)
  // ==========================================
  fastify.get("", { schema: getClientSchema }, async (request, reply) => {
    try {
      const client = await fastify.dynsec.client.get({
        username: request.params.username,
      });

      return {
        client: formatClientDetails(client),
      };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to fetch client", {
        notFound: {
          "Client not found": "Client not found",
        },
      });
    }
  });

  // ==========================================
  // DELETE /:username (Delete Client)
  // ==========================================
  fastify.delete("", { schema: deleteClientSchema }, async (request, reply) => {
    try {
      await fastify.dynsec.client.remove({
        username: request.params.username,
      });

      return { message: "Client deleted" };
    } catch (error) {
      return handleMqttError(request, reply, error, "Failed to delete client", {
        notFound: {
          "Client not found": "Client not found",
        },
      });
    }
  });

  // ==========================================
  // POST /:username/enable (Enable Client)
  // ==========================================
  fastify.post(
    "/enable",
    { schema: enableClientSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.client.enable({
          username: request.params.username,
        });

        return { message: "Client enabled" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to enable client",
          {
            notFound: {
              "Client not found": "Client not found",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // POST /:username/disable (Disable Client)
  // ==========================================
  fastify.post(
    "/disable",
    { schema: disableClientSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.client.disable({
          username: request.params.username,
        });

        return { message: "Client disabled" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to disable client",
          {
            notFound: {
              "Client not found": "Client not found",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // PUT /:username/password (Set Client Password)
  // ==========================================
  fastify.put(
    "/password",
    { schema: setClientPasswordSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.client.setPassword({
          username: request.params.username,
          password: request.body.password,
        });

        return { message: "Password updated" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to set client password",
          {
            notFound: {
              "Client not found": "Client not found",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // POST /:username/roles (Add Client Role)
  // ==========================================
  fastify.post(
    "/roles",
    { schema: addClientRoleSchema },
    async (request, reply) => {
      const { params, body } = request;

      try {
        await fastify.dynsec.client.addRole({
          username: params.username,
          rolename: body.rolename,
          ...(body.priority !== undefined && { priority: body.priority }),
        });

        return { message: "Role added to client" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to add role to client",
          {
            notFound: {
              "Client not found": "Client not found",
              "Role not found": "Role not found",
            },
            conflict: {
              "Client is already in this role": "Client already has this role",
              "Role already in client": "Client already has this role",
            },
          },
        );
      }
    },
  );

  // ==========================================
  // DELETE /:username/roles (Remove Client Role)
  // ==========================================
  fastify.delete(
    "/roles",
    { schema: removeClientRoleSchema },
    async (request, reply) => {
      try {
        await fastify.dynsec.client.removeRole({
          username: request.params.username,
          rolename: request.body.rolename,
        });

        return { message: "Role removed from client" };
      } catch (error) {
        return handleMqttError(
          request,
          reply,
          error,
          "Failed to remove role from client",
          {
            notFound: {
              "Client not found": "Client not found",
              "Role not found": "Role not found",
              "Role not associated with client":
                "Role is not assigned to this client",
              "Client is not in this role":
                "Role is not assigned to this client",
            },
          },
        );
      }
    },
  );
};

export default clientUsernameRoutes;
