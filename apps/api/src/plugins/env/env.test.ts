import fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import envPlugin from "./env.js";

const VALID_ENV = {
  DATABASE_URL: "postgresql://backend:123@localhost:5432/backend_db",
  CORS_ORIGIN: "https://app.system.local, http://localhost:5173 ",
  API_BASE_URL: "https://app.system.local",
  KEYCLOAK_CLIENT_ID: "web-client",
  KEYCLOAK_CLIENT_SECRET: "secret",
  KEYCLOAK_REALM: "iot-platform",
  KEYCLOAK_URL: "https://auth.system.local",
  MQTT_BROKER_URL: "mqtt://localhost:1883",
  MQTT_BROKER_USERNAME: "admin",
  MQTT_BROKER_PASSWORD: "password123",
};

describe("env plugin", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...VALID_ENV };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("parses required variables, trims CORS_ORIGIN list, and applies defaults", async () => {
    const app = fastify();

    await app.register(envPlugin);
    await app.ready();

    expect(app.config).toEqual({
      NODE_ENV: "development",
      PORT: 3000,
      DATABASE_URL: VALID_ENV.DATABASE_URL,
      CORS_ORIGIN: ["https://app.system.local", "http://localhost:5173"],
      API_BASE_URL: "https://app.system.local",
      KEYCLOAK_CLIENT_ID: "web-client",
      KEYCLOAK_CLIENT_SECRET: "secret",
      KEYCLOAK_REALM: "iot-platform",
      KEYCLOAK_URL: "https://auth.system.local",
      MQTT_BROKER_URL: "mqtt://localhost:1883",
      MQTT_BROKER_USERNAME: "admin",
      MQTT_BROKER_PASSWORD: "password123",
      INTERNAL_API_URL: "http://workspace:3000",
      ORION_LD_URL: "http://orion-ld:1026",
      NGSI_LD_WEBHOOK_URL: undefined,
    });

    await app.close();
  });

  it("coerces PORT and accepts explicit optional URLs", async () => {
    process.env = {
      ...VALID_ENV,
      NODE_ENV: "production",
      PORT: "4000",
      INTERNAL_API_URL: "http://api:4000",
      ORION_LD_URL: "http://orion:1026",
      NGSI_LD_WEBHOOK_URL: "http://api:4000/api/fiware/event",
    };

    const app = fastify();

    await app.register(envPlugin);
    await app.ready();

    expect(app.config.NODE_ENV).toBe("production");
    expect(app.config.PORT).toBe(4000);
    expect(app.config.INTERNAL_API_URL).toBe("http://api:4000");
    expect(app.config.ORION_LD_URL).toBe("http://orion:1026");
    expect(app.config.NGSI_LD_WEBHOOK_URL).toBe(
      "http://api:4000/api/fiware/event",
    );

    await app.close();
  });

  it("logs validation issues and throws when environment variables are invalid", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    process.env = {
      NODE_ENV: "test",
      DATABASE_URL: "not-a-valid-url",
    };

    const app = fastify();

    await expect(app.register(envPlugin)).rejects.toThrow("Invalid .env");
    expect(consoleErrorSpy).toHaveBeenCalledWith("Invalid .env");
    expect(consoleErrorSpy).toHaveBeenCalledTimes(2);

    await app.close();
  });
});
