> V1.1.8: historical contributor notes. Follow INSTALL_V1.1.8_KO.md for current Discord authentication and limiter deployment; do not restore the old API independently.

# Intranet security hardening patch (review build)

## What this package changes

This package preserves the existing HTML/CSS/JS pages and does not modify Supabase tables, SQL functions, RLS policies, user records, or stored data. It replaces only `functions/api/[[path]].js` and adds a separate Durable Object rate-limiter Worker under `security-limiter/`.

### Pages Functions changes

- Adds `Permissions-Policy` and `X-Permitted-Cross-Domain-Policies` to API responses.
- Adds a 12-second timeout to Supabase REST/RPC requests and a 30-second timeout to binary storage requests.
- Enforces bounded streaming reads for JSON request bodies (64 KiB normally, 1.5 MB for the existing `intranet` route) and for multipart bodies in the existing upload handler (11 MB).
- Measures body limits in bytes and rejects invalid UTF-8 JSON bodies.
- Adds optional Durable Object-backed request limits:
  - All `/api/*`: 600 requests / minute / client IP.
  - Login: 10 attempts / 10 minutes / IP + normalized username.
  - Registration: 5 attempts / hour / IP.
  - Authenticated APIs: 180 requests / minute / server-validated profile ID.
- Hashes limiter identities before using them as Durable Object names.
- Existing database-backed login and registration limits remain in place.

The ZIP sets no Cloudflare account bindings and does not deploy anything. Until the Durable Object is deployed and bound, the new limiter is skipped unless `REQUIRE_SECURITY_LIMITER=true` is set. Do not set that variable before the binding is ready.

## Deploying the request limiter

1. From the `security-limiter/` directory, deploy the Worker using Wrangler (`npx wrangler deploy`). The Worker name is `intranet-security-limiter`.
2. In Cloudflare Dashboard, open Workers & Pages > your Pages project > Settings > Bindings > Add > Durable Object.
3. Add a Durable Object binding:
   - Variable name: `SECURITY_LIMITER`
   - Durable Object namespace/class: `SecurityRateLimiter`
   - Script: `intranet-security-limiter`
4. Add `REQUIRE_SECURITY_LIMITER=true` to both Production and Preview environment variables after the binding exists.
5. Redeploy Pages.
6. Test `/api/health`, login, registration, Roblox OAuth start/callback/link, public content, authenticated workflows, and document operations before promoting.

The Pages project must bind to the external Durable Object Worker; Pages cannot create/deploy that Durable Object class inside the Pages project itself.

## DDoS and plan notes

- Cloudflare documents standard L3/L4 and HTTP L7 DDoS mitigation on all plans. This is the first defense layer and is handled at Cloudflare's network edge.
- The new Durable Object limiter runs after a Pages Function starts. It protects application/API and Supabase workloads, but it does not stop requests before they invoke Pages Functions and is not a substitute for edge DDoS mitigation.
- Fine-grained zone WAF and custom edge rate-limit rules are available when a custom domain is configured as a Cloudflare zone and routed through it. With only a `*.pages.dev` hostname, the project does not control a zone's full custom WAF/rate-limit configuration.
- Durable Objects have a Free allowance (including 100,000 requests/day and daily SQLite-backed storage quotas); usage beyond Free limits can require Workers Paid or can fail on Free. Each Pages API request that checks the limiter invokes a Durable Object. Monitor usage before enabling on a high-traffic site.

## Important review findings not changed

- The handler uses `SUPABASE_SERVICE_ROLE_KEY` for generic REST and RPC helpers. This key bypasses RLS. It was intentionally not removed or swapped because doing so without reviewing all RPCs, policies, and intended workflows can break the existing site or expose data in a different way.
- Supabase RLS, table GRANTs, RPC `SECURITY DEFINER`, function ownership, and EXECUTE grants cannot be verified because the ZIP contains no SQL schema/migrations or RPC definitions.
- `APP='fad'` is hard-coded in this uploaded build. The `APP==='nis'` document-management branch is therefore inactive in this copy; this patch does not claim to add an active upload rate limit to the current FAD build.
- CSP was not changed because the static site has multiple pages and scripts; tightening CSP without testing actual inline/external resources can break existing features.
- The current `_routes.json` includes `/api/*`; confirm the deployed Pages project uses this exact file and the same source revision.

## Suggested rollout

1. Deploy to a Preview environment first.
2. Bind the Durable Object in Preview and set `REQUIRE_SECURITY_LIMITER=true` there.
3. Verify existing functionality and observe 429 responses under normal usage.
4. Adjust thresholds based on legitimate traffic and shared-network behavior.
5. Only then apply the same binding and variable to Production.

## Rollback

Restore the original `functions/api/[[path]].js` from the original uploaded archive or Git history, remove the Pages Durable Object binding, and unset `REQUIRE_SECURITY_LIMITER`. No database rollback is required because this patch makes no database changes.
