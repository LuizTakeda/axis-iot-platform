import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTestApp } from "@/test/build-test-app.js";
import contextJsonldRoutes from "./context-jsonld.routes.js";

const BASE_URL = "/api/fiware/context-file/context.jsonld";

const SAMPLE_CONTEXT_RECORD = {
  id: 1,
  name: "global",
  file: {
    "@context": {
      temperature: "https://uri.etsi.org/ngsi-ld/default-context/temperature",
      humidity: "https://uri.etsi.org/ngsi-ld/default-context/humidity",
    },
  },
  createdAt: new Date("2026-01-01T10:00:00.000Z"),
  updatedAt: new Date("2026-01-02T12:00:00.000Z"),
};

describe(`GET ${BASE_URL}`, () => {
  let app: FastifyInstance;

  const mockFindUnique = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("prisma", {
      fiwareContextFile: {
        findUnique: mockFindUnique,
      },
    } as unknown as FastifyInstance["prisma"]);

    await app.register(contextJsonldRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("returns 200 with raw JSON-LD body, application/ld+json content-type, and Last-Modified header", async () => {
    mockFindUnique.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);

    const res = await app.inject({
      method: "GET",
      url: BASE_URL,
    });

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { name: "global" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe(
      "application/ld+json; charset=utf-8",
    );
    expect(res.headers["last-modified"]).toBe(
      SAMPLE_CONTEXT_RECORD.updatedAt.toUTCString(),
    );
    expect(res.json()).toEqual(SAMPLE_CONTEXT_RECORD.file);
  });

  it("returns 404 when no global context file exists", async () => {
    mockFindUnique.mockResolvedValueOnce(null);

    const res = await app.inject({
      method: "GET",
      url: BASE_URL,
    });

    expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
    expect(res.json().message).toBe("No global context file found");
  });

  it("returns 500 when Prisma throws an error", async () => {
    mockFindUnique.mockRejectedValueOnce(new Error("DB connection failed"));

    const res = await app.inject({
      method: "GET",
      url: BASE_URL,
    });

    expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
    expect(res.json().message).toBe("Failed to serve raw global context file");
  });
});
