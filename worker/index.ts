import app from "vinext/server/fetch-handler";
import { handleApi } from "./radar.mjs";

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) return handleApi(request, env);
    return app.fetch(request, env, ctx);
  }
};
