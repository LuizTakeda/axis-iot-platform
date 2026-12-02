import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import rootRoutes from "./root.routes.js";
import authRoutes from "./auth/auth.routes.js";
import fiwareAuthRoutes from "./auth/fiware/fiware.routes.js";
import contextFileRoutes from "./fiware/context-file/context-file.routes.js";
import eventRoutes from "./fiware/event/event.routes.js";
import mqttClientRoutes from "./mqtt/client/client.routes.js";
import mqttClientUsernameRoutes from "./mqtt/client/(username)/username.routes.js";
import mqttGroupRoutes from "./mqtt/group/group.routes.js";
import mqttGroupNameRoutes from "./mqtt/group/(groupname)/groupname.routes.js";
import mqttRoleRoutes from "./mqtt/role/role.routes.js";
import mqttRoleNameRoutes from "./mqtt/role/(name)/role.routes.js";
import ngsiLdRoutes from "./ngsi-ld/ngsi-ld.routes.js";
import contextJsonldRoutes from "./fiware/context-file/context-jsonld/context-jsonld.routes.js";

const apiRoutes: FastifyPluginAsyncZod = async (fastify) => {
  await fastify.register(rootRoutes);

  // ### Auth ###

  await fastify.register(authRoutes, { prefix: "/auth" });
  await fastify.register(fiwareAuthRoutes, { prefix: "/auth/fiware" });

  // ### Fiware ###

  await fastify.register(contextFileRoutes, { prefix: "/fiware/context-file" });
  await fastify.register(contextJsonldRoutes, {
    prefix: "/fiware/context-file/context.jsonld",
  });
  await fastify.register(eventRoutes, { prefix: "/fiware/event" });

  // ### MQTT ###

  await fastify.register(mqttClientRoutes, { prefix: "/mqtt/client" });
  await fastify.register(mqttClientUsernameRoutes, {
    prefix: "/mqtt/client/:username",
  });
  await fastify.register(mqttGroupRoutes, { prefix: "/mqtt/group" });
  await fastify.register(mqttGroupNameRoutes, {
    prefix: "/mqtt/group/:groupname",
  });
  await fastify.register(mqttRoleRoutes, { prefix: "/mqtt/role" });
  await fastify.register(mqttRoleNameRoutes, {
    prefix: "/mqtt/role/:name",
  });

  // ### NGSI-LD ###

  await fastify.register(ngsiLdRoutes, { prefix: "/ngsi-ld" });
};

export default apiRoutes;
