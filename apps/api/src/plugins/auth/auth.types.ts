import type { onRequestAsyncHookHandler } from "fastify";
import type { JWTPayload } from "jose";

export interface KeycloakUserPayload extends JWTPayload {
  sub: string;
  name: string;
  preferred_username: string;
  email: string;
  realm_access?: {
    roles: string[];
  };
  groups?: string[];
}

export interface AuthUserPayload {
  id: string;
  name: string;
  username: string;
  email: string;
  roles: string[];
  groups: string[];
}

export interface AuthPlugin {
  verify: onRequestAsyncHookHandler;
  requireRole: (roles: Array<AuthRoles>) => onRequestAsyncHookHandler;
  requireTenantAccess: onRequestAsyncHookHandler;
}

export enum AuthRoles {
  SYSTEM_ADMIN = "system-admin",
  PROJECT_ADMIN = "project-admin",
}
