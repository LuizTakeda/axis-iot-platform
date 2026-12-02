import { fastify, type FastifyInstance } from "fastify";
import fastifySensible from "@fastify/sensible";
import fastifyCookie from "@fastify/cookie";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { vi } from "vitest";

export async function buildTestApp() {
  const app = fastify().withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(fastifyCookie);
  await app.register(fastifySensible);

  return app;
}

export function buildAuthMock() {
  const verify = vi.fn<FastifyInstance["auth"]["verify"]>(async () => {});

  const requireRoleHandler = vi.fn<
    ReturnType<FastifyInstance["auth"]["requireRole"]>
  >(async () => {});

  const requireRole = vi.fn<FastifyInstance["auth"]["requireRole"]>(
    () => requireRoleHandler,
  );

  const requireTenantAccess = vi.fn<
    FastifyInstance["auth"]["requireTenantAccess"]
  >(async () => {});

  return {
    verify,
    requireRole,
    requireRoleHandler,
    requireTenantAccess,
  };
}
