import { HttpErrorSchema } from "@repo/types/commons";
import z from "zod";

const tags = ["FIWARE Context File"];

export const getContextJsonldSchema = {
  tags,
  summary: "Serve Raw Global JSON-LD Context File",
  description:
    "Serves the raw global JSON-LD @context file with application/ld+json content type for NGSI-LD brokers and IoT clients.",
  response: {
    200: z.record(z.string(), z.any()).describe("Raw JSON-LD @context object"),
    404: HttpErrorSchema,
    500: HttpErrorSchema,
  },
};
