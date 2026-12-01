import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  CreateGroupBodySchema,
  GetGroupNamesQuerySchema,
  GetGroupNamesResponseSchema,
  GetGroupsQuerySchema,
  GetGroupsResponseSchema,
} from "@repo/types/endpoints/mqtt/group";

const tags = ["MQTT Groups", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getGroupsSchema = {
  tags,
  security,
  summary: "Lists MQTT groups with details",
  description:
    "Retrieves a paginated list of all groups configured in Mosquitto's Dynamic Security. Requires administrator privileges.",
  querystring: GetGroupsQuerySchema,
  response: {
    200: GetGroupsResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const getGroupNamesSchema = {
  tags,
  security,
  summary: "Lists MQTT group names",
  description: "Retrieves a paginated list of group names.",
  querystring: GetGroupNamesQuerySchema,
  response: {
    200: GetGroupNamesResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const createGroupSchema = {
  tags,
  security,
  summary: "Creates a new MQTT group",
  description: "Creates a new group in Mosquitto's Dynamic Security.",
  body: CreateGroupBodySchema,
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
