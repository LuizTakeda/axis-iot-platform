import { HttpErrorSchema, ResponseMessageSchema } from "@repo/types/commons";
import {
  AuthGetQuerySchema,
  AuthMeGetResponseSchema,
} from "@repo/types/endpoints/auth";
import z from "zod";

const tags = ["Auth"];
const security = [{ bearerAuth: [] }];

export const getAuthSchema = {
  tags,
  summary: "Starts Keycloak login",
  description:
    "Initiates the OAuth2 authorization flow by redirecting the user to Keycloak.",
  querystring: AuthGetQuerySchema,
  response: {
    302: z.undefined().describe("Redirect (Found) to Keycloak login page"),
    400: HttpErrorSchema,
    500: HttpErrorSchema,
  },
};

export const deleteAuthSchema = {
  tags,
  summary: "Logs out current user",
  description:
    "Revokes the refresh token in Keycloak when present and clears session cookies from the browser.",
  response: {
    200: ResponseMessageSchema,
  },
};

export const getCallbackSchema = {
  tags,
  summary: "Handles Keycloak OAuth2 callback",
  description:
    "Exchanges the authorization code for tokens, sets HTTP-only cookies, and redirects back to the application.",
  response: {
    200: ResponseMessageSchema,
    302: z.undefined().describe("Redirects to the originally requested URL"),
    401: HttpErrorSchema,
  },
};

export const getRefreshSchema = {
  tags,
  summary: "Refreshes access token",
  description:
    "Uses the HTTP-only refresh token cookie to obtain a new access token from Keycloak.",
  response: {
    200: ResponseMessageSchema,
    401: HttpErrorSchema,
  },
};

export const getMeSchema = {
  tags,
  security,
  summary: "Retrieves current authenticated user",
  description:
    "Returns the profile information, roles, and groups of the currently authenticated user.",
  response: {
    200: AuthMeGetResponseSchema,
    401: HttpErrorSchema,
  },
};
