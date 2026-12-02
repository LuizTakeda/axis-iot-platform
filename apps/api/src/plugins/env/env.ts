import "dotenv/config";
import fp from "fastify-plugin";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.url(),
  CORS_ORIGIN: z
    .string()
    .transform((val) => val.split(",").map((origin) => origin.trim())),
  API_BASE_URL: z.url(),
  KEYCLOAK_CLIENT_ID: z.string(),
  KEYCLOAK_CLIENT_SECRET: z.string(),
  KEYCLOAK_REALM: z.string(),
  KEYCLOAK_URL: z.url(),
  MQTT_BROKER_URL: z.string(),
  MQTT_BROKER_USERNAME: z.string(),
  MQTT_BROKER_PASSWORD: z.string(),
  INTERNAL_API_URL: z.url().default("http://workspace:3000"),
  ORION_LD_URL: z.url().default("http://orion-ld:1026"),
  NGSI_LD_WEBHOOK_URL: z.url().optional(),
});

type Env = z.infer<typeof envSchema>;

declare module "fastify" {
  interface FastifyInstance {
    config: Env;
  }
}

export default fp(async (fastify) => {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("Invalid .env");

    console.error(result.error.issues);

    throw new Error("Invalid .env");
  }

  fastify.decorate("config", result.data);
});
