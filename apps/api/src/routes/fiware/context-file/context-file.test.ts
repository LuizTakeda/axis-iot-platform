import { httpErrors } from "@fastify/sensible";
import { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthMock, buildTestApp } from "@/test/build-test-app.js";
import contextFileRoutes from "./context-file.routes.js";

const BASE_URL = "/api/fiware/context-file";

const SAMPLE_CONTEXT_RECORD = {
  id: 1,
  name: "global",
  file: {
    "@context": {
      temperature: "https://uri.etsi.org/ngsi-ld/default-context/temperature",
    },
  },
  createdAt: new Date("2026-01-01T10:00:00.000Z"),
  updatedAt: new Date("2026-01-02T12:00:00.000Z"),
};

describe(BASE_URL, () => {
  let app: FastifyInstance;

  const mockAuth = buildAuthMock();
  const mockFindUnique = vi.fn();
  const mockUpsert = vi.fn();
  const mockDelete = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();

    app = await buildTestApp();

    app.decorate("auth", mockAuth);
    app.decorate("prisma", {
      fiwareContextFile: {
        findUnique: mockFindUnique,
        upsert: mockUpsert,
        delete: mockDelete,
      },
    } as unknown as FastifyInstance["prisma"]);

    await app.register(contextFileRoutes, { prefix: BASE_URL });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET", () => {
    it("blocks requests when auth.verify rejects with unauthorized", async () => {
      mockAuth.verify.mockImplementationOnce(async (_req, reply) => {
        return reply.unauthorized();
      });

      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(mockAuth.requireRoleHandler).not.toHaveBeenCalled();
      expect(mockFindUnique).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.unauthorized().statusCode);
    });

    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(mockFindUnique).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("returns 200 and the global context file metadata when found", async () => {
      mockFindUnique.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);

      const res = await app.inject({
        method: "GET",
        url: BASE_URL,
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { name: "global" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        name: "global",
        file: SAMPLE_CONTEXT_RECORD.file,
        createdAt: SAMPLE_CONTEXT_RECORD.createdAt.toISOString(),
        updatedAt: SAMPLE_CONTEXT_RECORD.updatedAt.toISOString(),
      });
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
      expect(res.json().message).toBe("Failed to retrieve global context file");
    });
  });

  describe("POST", () => {
    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
      });

      expect(mockUpsert).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("upserts the global context file and returns 200", async () => {
      mockUpsert.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { file: SAMPLE_CONTEXT_RECORD.file },
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockUpsert).toHaveBeenCalledWith({
        where: { name: "global" },
        create: {
          name: "global",
          file: SAMPLE_CONTEXT_RECORD.file,
        },
        update: {
          file: SAMPLE_CONTEXT_RECORD.file,
        },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        message: "Global context file updated successfully.",
      });
    });

    it("returns 400 when request body is missing 'file'", async () => {
      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: {},
      });

      expect(res.statusCode).toBe(httpErrors.badRequest().statusCode);
      expect(mockUpsert).not.toHaveBeenCalled();
    });

    it("returns 500 when Prisma upsert throws an error", async () => {
      mockUpsert.mockRejectedValueOnce(new Error("DB write failed"));

      const res = await app.inject({
        method: "POST",
        url: BASE_URL,
        payload: { file: SAMPLE_CONTEXT_RECORD.file },
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to save global context file");
    });
  });

  describe("DELETE", () => {
    it("blocks requests when auth.requireRole rejects with forbidden", async () => {
      mockAuth.requireRoleHandler.mockImplementationOnce(
        async (_req, reply) => {
          return reply.forbidden();
        },
      );

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
      });

      expect(mockDelete).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(httpErrors.forbidden().statusCode);
    });

    it("deletes the global context file and returns 200 when it exists", async () => {
      mockFindUnique.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);
      mockDelete.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
      });

      expect(mockAuth.verify).toHaveBeenCalledOnce();
      expect(mockAuth.requireRoleHandler).toHaveBeenCalledOnce();
      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { name: "global" },
      });
      expect(mockDelete).toHaveBeenCalledWith({
        where: { name: "global" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        message: "Global context file was deleted successfully.",
      });
    });

    it("returns 404 and skips delete when no global context file exists", async () => {
      mockFindUnique.mockResolvedValueOnce(null);

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
      });

      expect(res.statusCode).toBe(httpErrors.notFound().statusCode);
      expect(res.json().message).toBe("No global context file found");
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it("returns 500 when Prisma throws an error during deletion", async () => {
      mockFindUnique.mockResolvedValueOnce(SAMPLE_CONTEXT_RECORD);
      mockDelete.mockRejectedValueOnce(new Error("DB delete failed"));

      const res = await app.inject({
        method: "DELETE",
        url: BASE_URL,
      });

      expect(res.statusCode).toBe(httpErrors.internalServerError().statusCode);
      expect(res.json().message).toBe("Failed to delete global context file");
    });
  });
});
