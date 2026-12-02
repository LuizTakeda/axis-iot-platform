import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  GetContextFileResponseSchema,
  UpsertContextFileBodySchema,
} from "@repo/types/endpoints/fiware/context-file";

const tags = ["FIWARE Context File"];
const security = [{ bearerAuth: [] }];

export const getContextSchema = {
  tags,
  security,
  summary: "Get Global FIWARE Context File",
  description: "Retrieves the global JSON-LD @context file and metadata.",
  response: {
    200: GetContextFileResponseSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    500: HttpErrorSchema,
  },
};

export const postContextSchema = {
  tags,
  security,
  summary: "Create or Update Global FIWARE Context File",
  description: "Upserts the global JSON-LD @context file.",
  body: UpsertContextFileBodySchema,
  response: {
    200: ResponseMessageSchema,
    400: HttpErrorSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    500: HttpErrorSchema,
  },
};

export const deleteContextSchema = {
  tags,
  security,
  summary: "Delete Global FIWARE Context File",
  description: "Deletes the global JSON-LD @context file.",
  response: {
    200: ResponseMessageSchema,
    401: HttpErrorSchema,
    403: HttpErrorSchema,
    404: HttpErrorSchema,
    500: HttpErrorSchema,
  },
};
