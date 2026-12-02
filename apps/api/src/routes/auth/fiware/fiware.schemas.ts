import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import z from "zod";

const tags = ["Auth", "FIWARE"];
const security = [{ bearerAuth: [] }];

export const getTenantAccessSchema = {
  tags,
  security,
  summary: "Validates FIWARE tenant access",
  description:
    "Validates the user's session cookie and verifies membership in the requested FIWARE tenant (NGSILD-Tenant or Fiware-Service).",
  headers: z.object({
    "ngsild-tenant": z
      .string()
      .optional()
      .describe("Target NGSI-LD tenant name"),
    "fiware-service": z
      .string()
      .optional()
      .describe("Target legacy FIWARE-Service tenant name"),
  }),
  response: {
    200: ResponseMessageSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
  },
};
