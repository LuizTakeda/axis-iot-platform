import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  CreateRoleBodySchema,
  GetRoleNamesQuerySchema,
  GetRoleNamesResponseSchema,
  GetRolesQuerySchema,
  GetRolesResponseSchema,
} from "@repo/types/endpoints/mqtt/role";

const tags = ["MQTT Roles", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getRolesSchema = {
  tags,
  security,
  summary: "Lists MQTT broker roles",
  description:
    "Retrieves a paginated list of all roles configured in Mosquitto's Dynamic Security. Requires administrator privileges.",
  querystring: GetRolesQuerySchema,
  response: {
    200: GetRolesResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const getRoleNamesSchema = {
  tags,
  security,
  summary: "Lists MQTT role names",
  description: "Retrieves a paginated list of role names.",
  querystring: GetRoleNamesQuerySchema,
  response: {
    200: GetRoleNamesResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const createRoleSchema = {
  tags,
  security,
  summary: "Creates a new MQTT role",
  description: "Creates a new role in Mosquitto's Dynamic Security.",
  body: CreateRoleBodySchema,
  response: {
    200: ResponseMessageSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    409: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};
