import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  AddRoleAclBodySchema,
  AddRoleAclParamsSchema,
  DeleteRoleParamsSchema,
  GetRoleParamsSchema,
  GetRoleResponseSchema,
  RemoveRoleAclBodySchema,
  RemoveRoleAclParamsSchema,
} from "@repo/types/endpoints/mqtt/role";

const tags = ["MQTT Roles", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getRoleSchema = {
  tags,
  security,
  summary: "Retrieves a specific MQTT role",
  description: "Fetches detailed configuration of a specific MQTT role.",
  params: GetRoleParamsSchema,
  response: {
    200: GetRoleResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const deleteRoleSchema = {
  tags,
  security,
  summary: "Deletes a specific MQTT role",
  description: "Deletes a specific role in Mosquitto's Dynamic Security.",
  params: DeleteRoleParamsSchema,
  response: {
    200: ResponseMessageSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const addRoleAclSchema = {
  tags,
  security,
  summary: "Adds an ACL rule to an MQTT role",
  description:
    "Adds an ACL permission rule to a specific role in Mosquitto's Dynamic Security.",
  params: AddRoleAclParamsSchema,
  body: AddRoleAclBodySchema,
  response: {
    200: ResponseMessageSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    409: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const removeRoleAclSchema = {
  tags,
  security,
  summary: "Removes an ACL rule from an MQTT role",
  description:
    "Removes an ACL permission rule from a specific role in Mosquitto's Dynamic Security.",
  params: RemoveRoleAclParamsSchema,
  body: RemoveRoleAclBodySchema,
  response: {
    200: ResponseMessageSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};
