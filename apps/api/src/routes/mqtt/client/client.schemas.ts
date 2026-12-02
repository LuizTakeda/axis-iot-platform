import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  CreateClientBodySchema,
  GetClientNamesQuerySchema,
  GetClientNamesResponseSchema,
  GetClientsQuerySchema,
  GetClientsResponseSchema,
} from "@repo/types/endpoints/mqtt/client";

const tags = ["MQTT Clients", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getClientsSchema = {
  tags,
  security,
  summary: "Lists MQTT clients with details",
  description:
    "Retrieves a paginated list of all clients configured in Mosquitto's Dynamic Security. Requires administrator privileges.",
  querystring: GetClientsQuerySchema,
  response: {
    200: GetClientsResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const getClientNamesSchema = {
  tags,
  security,
  summary: "Lists MQTT client usernames",
  description: "Retrieves a paginated list of client usernames.",
  querystring: GetClientNamesQuerySchema,
  response: {
    200: GetClientNamesResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const createClientSchema = {
  tags,
  security,
  summary: "Creates a new MQTT client",
  description: "Creates a new client in Mosquitto's Dynamic Security.",
  body: CreateClientBodySchema,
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
