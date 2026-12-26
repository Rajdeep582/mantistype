import { withLambda, type HandlerResponse } from "@netlify/aws-lambda-compat";
import express from "express";
import serverless from "serverless-http";
import { createApi } from "./api.ts";

export function createNetlifyApi(uri: string | undefined, origin: string | undefined) {
  const { api, storage } = createApi(uri, origin);
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", api);
  const dispatch = serverless(app);

  const handler: ReturnType<typeof withLambda> = async (request, context) => {
    if (!origin || new URL(request.url).origin !== origin) {
      return Response.json({ error: "Account access requires the primary site." }, { status: 403 });
    }
    return withLambda(async (event, lambdaContext) => {
      // Use Netlify's client address for Express rate limits, ignoring forwarding headers.
      for (const name of ["forwarded", "x-forwarded-for"]) {
        Reflect.deleteProperty(event.headers, name);
        Reflect.deleteProperty(event.multiValueHeaders, name);
      }
      const requestContext = { requestId: context.requestId, identity: { sourceIp: context.ip } };
      return (await dispatch({ ...event, requestContext }, lambdaContext)) as HandlerResponse;
    })(request, context);
  };
  return { handler, storage };
}
