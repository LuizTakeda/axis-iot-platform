import type { GetClientResponseType } from "@repo/types/endpoints/mqtt/client";
import type { GetGroupResponseType } from "@repo/types/endpoints/mqtt/group";
import type { GetRoleResponseType } from "@repo/types/endpoints/mqtt/role";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  DynsecError,
  type ClientDetails,
  type GroupDetails,
  type RoleDetails,
} from "fastify-mosquitto-dynsec";

export const RESERVED_MQTT_NAMES = ["names"];

export const SYSTEM_CLIENTS = ["admin"];
export const SYSTEM_GROUPS = ["admin"];
export const SYSTEM_ROLES = [
  "admin",
  "broker-admin",
  "client",
  "dynsec-admin",
  "super-admin",
  "sys-notify",
  "sys-observe",
  "topic-observe",
];

export function isReservedMqttName(name: string): boolean {
  return RESERVED_MQTT_NAMES.includes(name);
}

export function isSystemClient(
  username: string,
  brokerUsername?: string,
): boolean {
  return SYSTEM_CLIENTS.includes(username) || username === brokerUsername;
}

export function isSystemGroup(groupname: string): boolean {
  return SYSTEM_GROUPS.includes(groupname);
}

export function isSystemRole(rolename: string): boolean {
  return SYSTEM_ROLES.includes(rolename);
}

export type RawClientDetails = ClientDetails & {
  connections?: Array<{ address: string }>;
};

export type RawRoleDetails = RoleDetails & {
  allowwildcardsubs?: boolean;
};

export function formatClientDetails(
  client: RawClientDetails,
): GetClientResponseType["client"] {
  return {
    username: client.username,
    clientid: client.clientid,
    textname: client.textname,
    textdescription: client.textdescription,
    disabled: client.disabled,
    roles: client.roles ?? [],
    groups: client.groups ?? [],
    connections: client.connections ?? [],
  };
}

export function formatGroupDetails(
  group: GroupDetails,
): GetGroupResponseType["group"] {
  return {
    groupname: group.groupname,
    textname: group.textname,
    textdescription: group.textdescription,
    roles: group.roles ?? [],
    clients: group.clients ?? [],
  };
}

export function formatRoleDetails(
  role: RawRoleDetails,
): GetRoleResponseType["role"] {
  return {
    rolename: role.rolename,
    textdescription: role.textdescription,
    allowwildcardsubs: role.allowwildcardsubs,
    acls: (role.acls ?? []).map((acl) => ({
      acltype: acl.acltype,
      topic: acl.topic,
      priority: acl.priority,
      allow: acl.allow,
    })),
  };
}

export type DynsecErrorMapping = {
  notFound?: Record<string, string>;
  conflict?: Record<string, string>;
};

export function handleMqttError(
  request: FastifyRequest,
  reply: FastifyReply,
  error: unknown,
  fallbackMessage: string,
  mapping?: DynsecErrorMapping,
) {
  if (error instanceof DynsecError) {
    const notFoundMessage = mapping?.notFound?.[error.message];
    if (notFoundMessage) {
      return reply.notFound(notFoundMessage);
    }

    const conflictMessage = mapping?.conflict?.[error.message];
    if (conflictMessage) {
      return reply.conflict(conflictMessage);
    }

    request.log.error(
      { err: error, command: error.command },
      fallbackMessage,
    );
    return reply.internalServerError(fallbackMessage);
  }

  request.log.error({ err: error }, "MQTT broker communication failure");
  return reply.serviceUnavailable("MQTT broker is temporarily unavailable");
}
