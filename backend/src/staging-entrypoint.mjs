import worker from "./index.mjs";
import { handleQuicktellerStagingWebhook } from "./quickteller-webhook.mjs";

// Private acceptance surface: identity reads and opt-in synthetic webhook evidence only.
export default {
  async fetch(request, env) {
    const reject = (error, status) => Response.json({ error }, { status });
    if (env.ENVIRONMENT !== "staging" ||
        ["PAYMENT_EXECUTION_ENABLED", "PROVIDER_EXECUTION_ENABLED", "AI_ENABLED",
         "PHONE_VERIFICATION_ENABLED", "ACCOUNT_EVENT_EMAIL_ENABLED"]
          .some(name => env[name] !== "false") ||
        typeof env.OID_STAGING_ACCESS_TOKEN !== "string" ||
        env.OID_STAGING_ACCESS_TOKEN.length < 32 || !env.OID?.fetch) {
      return reject("staging_configuration_invalid", 503);
    }
    if (new URL(request.url).pathname === "/v1/webhooks/quickteller") {
      return handleQuicktellerStagingWebhook(request, env);
    }
    if (request.method !== "GET") return reject("method_not_allowed", 405);
    if (!["/health", "/v1/me"].includes(new URL(request.url).pathname)) {
      return reject("staging_route_not_enabled", 404);
    }
    const oid = env.OID;
    return worker.fetch(request, {
      ...env,
      OID: {
        async fetch(upstream) {
          if (upstream.method !== "GET" || new URL(upstream.url).pathname !== "/auth/verify") {
            return reject("staging_identity_route_not_enabled", 403);
          }
          const headers = new Headers(upstream.headers);
          headers.set("x-oid-staging-token", env.OID_STAGING_ACCESS_TOKEN);
          return oid.fetch(new Request(upstream, { headers }));
        },
      },
    });
  },
};
