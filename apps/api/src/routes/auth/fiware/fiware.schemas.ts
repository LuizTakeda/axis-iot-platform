import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import z from "zod";

const tags = ["Auth", "FIWARE"];
const security = [{ bearerAuth: [] }];

const tenantHeadersSchema = z.object({
  "ngsild-tenant": z
    .string()
    .optional()
    .describe("Target NGSI-LD tenant name"),
  "fiware-service": z
    .string()
    .optional()
    .describe("Target legacy FIWARE-Service tenant name"),
});

const tenantAccessResponseSchema = {
  200: ResponseMessageSchema,
  401: HttpErrorSchema,
  403: HttpErrorSchema,
};

export const getTenantAccessSchema = {
  tags,
  security,
  summary: "Validates FIWARE tenant access",
  description:
    "Validates the user's session cookie and verifies membership in the requested FIWARE tenant (NGSILD-Tenant or Fiware-Service).",
  headers: tenantHeadersSchema,
  response: tenantAccessResponseSchema,
};

export const getAdminAndTenantAccessSchema = {
  tags,
  security,
  summary: "Validates admin role and FIWARE tenant access",
  description:
    "Validates the user's session cookie, requires 'project-admin' or 'system-admin' role, and verifies membership in the requested FIWARE tenant (NGSILD-Tenant or Fiware-Service).",
  headers: tenantHeadersSchema,
  response: tenantAccessResponseSchema,
};
