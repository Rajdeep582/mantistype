import { createNetlifyApi } from "../../server/netlify.ts";

export const config = { path: "/api/*" };

// Reuse the MongoDB connection pool across requests to a warm function.
const service = createNetlifyApi(process.env.MONGODB_URI, process.env.PUBLIC_ORIGIN || process.env.URL);
export default service.handler;
