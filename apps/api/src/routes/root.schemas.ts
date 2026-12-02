import z from "zod";

const tags = ["API Core"];

export const GetRootResponseSchema = z.object({
  status: z.string(),
});

export const getRootSchema = {
  tags,
  summary: "Checks API health status",
  description: "Returns the operational status of the API service.",
  response: {
    200: GetRootResponseSchema,
  },
};
