import type { FastifyReply, FastifyRequest } from "fastify";
import {
  DynsecError,
  type GroupDetails,
} from "fastify-mosquitto-dynsec";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatClientDetails,
  formatGroupDetails,
  formatRoleDetails,
  handleMqttError,
  isReservedMqttName,
  isSystemClient,
  isSystemGroup,
  isSystemRole,
  type RawClientDetails,
  type RawRoleDetails,
  SYSTEM_ROLES,
} from "./mqtt.helpers.js";

describe("mqtt.helpers", () => {
  describe("name and system resource guards", () => {
    it("identifies reserved MQTT route keywords", () => {
      expect(isReservedMqttName("names")).toBe(true);
      expect(isReservedMqttName("sensor-01")).toBe(false);
    });

    it("identifies static and configured system clients", () => {
      expect(isSystemClient("admin")).toBe(true);
      expect(isSystemClient("broker-svc", "broker-svc")).toBe(true);
      expect(isSystemClient("sensor-01", "broker-svc")).toBe(false);
      expect(isSystemClient("sensor-01")).toBe(false);
    });

    it("identifies system groups", () => {
      expect(isSystemGroup("admin")).toBe(true);
      expect(isSystemGroup("greenhouse")).toBe(false);
    });

    it("identifies all system roles", () => {
      for (const role of SYSTEM_ROLES) {
        expect(isSystemRole(role)).toBe(true);
      }
      expect(isSystemRole("sensor-role")).toBe(false);
    });
  });

  describe("formatClientDetails", () => {
    it("preserves populated client fields and arrays", () => {
      const raw: RawClientDetails = {
        username: "sensor-01",
        clientid: "esp32-01",
        textname: "Sensor 01",
        textdescription: "Temp sensor",
        disabled: false,
        roles: [{ rolename: "sensor-role", priority: 1 }],
        groups: [{ groupname: "greenhouse", priority: 2 }],
        connections: [{ address: "172.18.0.5" }],
      };

      expect(formatClientDetails(raw)).toEqual(raw);
    });

    it("defaults missing roles, groups, and connections to empty arrays", () => {
      const raw = {
        username: "minimal-client",
      } as unknown as RawClientDetails;

      expect(formatClientDetails(raw)).toEqual({
        username: "minimal-client",
        clientid: undefined,
        textname: undefined,
        textdescription: undefined,
        disabled: undefined,
        roles: [],
        groups: [],
        connections: [],
      });
    });
  });

  describe("formatGroupDetails", () => {
    it("preserves populated group fields and arrays", () => {
      const raw: GroupDetails = {
        groupname: "greenhouse",
        textname: "Greenhouse",
        textdescription: "Greenhouse devices",
        roles: [{ rolename: "sensor-role", priority: 1 }],
        clients: [{ username: "sensor-01", priority: 1 }],
      };

      expect(formatGroupDetails(raw)).toEqual(raw);
    });

    it("defaults missing roles and clients to empty arrays", () => {
      const raw = {
        groupname: "empty-group",
      } as unknown as GroupDetails;

      expect(formatGroupDetails(raw)).toEqual({
        groupname: "empty-group",
        textname: undefined,
        textdescription: undefined,
        roles: [],
        clients: [],
      });
    });
  });

  describe("formatRoleDetails", () => {
    it("maps role details and normalizes ACL entries", () => {
      const raw: RawRoleDetails = {
        rolename: "sensor-role",
        textdescription: "Telemetry publish",
        allowwildcardsubs: true,
        acls: [
          {
            acltype: "publishClientSend",
            topic: "/greenhouse/+/attrs",
            priority: 1,
            allow: true,
          },
        ],
      };

      expect(formatRoleDetails(raw)).toEqual(raw);
    });

    it("defaults missing acls to an empty array", () => {
      const raw = {
        rolename: "empty-role",
      } as unknown as RawRoleDetails;

      expect(formatRoleDetails(raw)).toEqual({
        rolename: "empty-role",
        textdescription: undefined,
        allowwildcardsubs: undefined,
        acls: [],
      });
    });
  });

  describe("handleMqttError", () => {
    const mockLogError = vi.fn();
    const mockReply = {
      notFound: vi.fn((msg: string) => ({ statusCode: 404, message: msg })),
      conflict: vi.fn((msg: string) => ({ statusCode: 409, message: msg })),
      internalServerError: vi.fn((msg: string) => ({
        statusCode: 500,
        message: msg,
      })),
      serviceUnavailable: vi.fn((msg: string) => ({
        statusCode: 503,
        message: msg,
      })),
    };

    const request = {
      log: { error: mockLogError },
    } as unknown as FastifyRequest;
    const reply = mockReply as unknown as FastifyReply;

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("maps matching DynsecError to 404 Not Found without logging an error", () => {
      const err = new DynsecError("Client not found", "getClient");

      handleMqttError(request, reply, err, "Failed to fetch client", {
        notFound: { "Client not found": "Client not found" },
      });

      expect(mockReply.notFound).toHaveBeenCalledWith("Client not found");
      expect(mockLogError).not.toHaveBeenCalled();
    });

    it("maps matching DynsecError to 409 Conflict without logging an error", () => {
      const err = new DynsecError("Role already exists", "createRole");

      handleMqttError(request, reply, err, "Failed to create role", {
        conflict: { "Role already exists": "Role already exists" },
      });

      expect(mockReply.conflict).toHaveBeenCalledWith("Role already exists");
      expect(mockLogError).not.toHaveBeenCalled();
    });

    it("logs command metadata and returns 500 for unmapped DynsecError", () => {
      const err = new DynsecError("Unexpected dynsec error", "listClients");

      handleMqttError(request, reply, err, "Failed to fetch clients");

      expect(mockLogError).toHaveBeenCalledWith(
        { err, command: "listClients" },
        "Failed to fetch clients",
      );
      expect(mockReply.internalServerError).toHaveBeenCalledWith(
        "Failed to fetch clients",
      );
    });

    it("logs broker failure and returns 503 for non-DynsecError exceptions", () => {
      const err = new Error("MQTT client is not connected");

      handleMqttError(request, reply, err, "Failed to fetch clients");

      expect(mockLogError).toHaveBeenCalledWith(
        { err },
        "MQTT broker communication failure",
      );
      expect(mockReply.serviceUnavailable).toHaveBeenCalledWith(
        "MQTT broker is temporarily unavailable",
      );
    });
  });
});
