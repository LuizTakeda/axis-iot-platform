import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  AddClientRoleBodySchema,
  AddClientRoleParamsSchema,
  DeleteClientParamsSchema,
  DisableClientParamsSchema,
  EnableClientParamsSchema,
  GetClientParamsSchema,
  GetClientResponseSchema,
  RemoveClientRoleBodySchema,
  RemoveClientRoleParamsSchema,
  SetClientPasswordBodySchema,
  SetClientPasswordParamsSchema,
} from "@repo/types/endpoints/mqtt/client";

const tags = ["MQTT Clients", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getClientSchema = {
  tags,
  security,
  summary: "Retrieves a specific MQTT client",
  description: "Fetches detailed configuration of a specific MQTT client.",
  params: GetClientParamsSchema,
  response: {
    200: GetClientResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const deleteClientSchema = {
  tags,
  security,
  summary: "Deletes a specific MQTT client",
  description: "Deletes a specific client in Mosquitto's Dynamic Security.",
  params: DeleteClientParamsSchema,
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

export const enableClientSchema = {
  tags,
  security,
  summary: "Enables an MQTT client",
  description: "Enables a specific client in Mosquitto's Dynamic Security.",
  params: EnableClientParamsSchema,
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

export const disableClientSchema = {
  tags,
  security,
  summary: "Disables an MQTT client",
  description: "Disables a specific client in Mosquitto's Dynamic Security.",
  params: DisableClientParamsSchema,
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

export const setClientPasswordSchema = {
  tags,
  security,
  summary: "Updates an MQTT client's password",
  description:
    "Updates the password of a specific client in Mosquitto's Dynamic Security.",
  params: SetClientPasswordParamsSchema,
  body: SetClientPasswordBodySchema,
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

export const addClientRoleSchema = {
  tags,
  security,
  summary: "Adds a role to a client",
  description:
    "Adds a role to a specific client in Mosquitto's Dynamic Security.",
  params: AddClientRoleParamsSchema,
  body: AddClientRoleBodySchema,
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

export const removeClientRoleSchema = {
  tags,
  security,
  summary: "Removes a role from a client",
  description:
    "Removes a role from a specific client in Mosquitto's Dynamic Security.",
  params: RemoveClientRoleParamsSchema,
  body: RemoveClientRoleBodySchema,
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
