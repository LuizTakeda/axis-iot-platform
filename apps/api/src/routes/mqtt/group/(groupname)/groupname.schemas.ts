import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  AddGroupClientBodySchema,
  AddGroupClientParamsSchema,
  AddGroupRoleBodySchema,
  AddGroupRoleParamsSchema,
  DeleteGroupParamsSchema,
  GetGroupParamsSchema,
  GetGroupResponseSchema,
  RemoveGroupClientBodySchema,
  RemoveGroupClientParamsSchema,
  RemoveGroupRoleBodySchema,
  RemoveGroupRoleParamsSchema,
} from "@repo/types/endpoints/mqtt/group";

const tags = ["MQTT Groups", "MQTT"];
const security = [{ bearerAuth: [] }];

export const getGroupSchema = {
  tags,
  security,
  summary: "Retrieves a specific MQTT group",
  description: "Fetches detailed configuration of a specific MQTT group.",
  params: GetGroupParamsSchema,
  response: {
    200: GetGroupResponseSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    422: HttpErrorSchema,
    500: HttpErrorSchema,
    503: HttpErrorSchema,
  },
};

export const deleteGroupSchema = {
  tags,
  security,
  summary: "Deletes a specific MQTT group",
  description: "Deletes a specific group in Mosquitto's Dynamic Security.",
  params: DeleteGroupParamsSchema,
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

export const addGroupClientSchema = {
  tags,
  security,
  summary: "Adds a client to a group",
  description:
    "Adds a client to a specific group in Mosquitto's Dynamic Security.",
  params: AddGroupClientParamsSchema,
  body: AddGroupClientBodySchema,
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

export const removeGroupClientSchema = {
  tags,
  security,
  summary: "Removes a client from a group",
  description:
    "Removes a client from a specific group in Mosquitto's Dynamic Security.",
  params: RemoveGroupClientParamsSchema,
  body: RemoveGroupClientBodySchema,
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

export const addGroupRoleSchema = {
  tags,
  security,
  summary: "Adds a role to a group",
  description:
    "Adds a role to a specific group in Mosquitto's Dynamic Security.",
  params: AddGroupRoleParamsSchema,
  body: AddGroupRoleBodySchema,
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

export const removeGroupRoleSchema = {
  tags,
  security,
  summary: "Removes a role from a group",
  description:
    "Removes a role from a specific group in Mosquitto's Dynamic Security.",
  params: RemoveGroupRoleParamsSchema,
  body: RemoveGroupRoleBodySchema,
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
