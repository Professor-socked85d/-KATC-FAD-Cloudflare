/** Durable Object-backed global application/API rate limiter. */
export class SecurityRateLimiter {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }

  async fetch(request) {
    if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
    let input;
    try {
      const text = await request.text();
      if (text.length > 1024) return new Response('Payload Too Large', { status: 413 });
      input = JSON.parse(text);
    } catch { return new Response('Bad Request', { status: 400 }); }
    const limit = Number(input?.limit), windowSeconds = Number(input?.windowSeconds);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000 || !Number.isInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86400) return new Response('Invalid limiter configuration', { status: 400 });
    const now = Date.now(), windowMs = windowSeconds * 1000;
    const result = await this.ctx.storage.transaction(async (txn) => {
      let bucket = await txn.get('bucket');
      let scheduleAlarm = false;
      if (!bucket || now >= bucket.resetAt) {
        bucket = { count: 0, resetAt: now - (now % windowMs) + windowMs };
        scheduleAlarm = true;
      }
      if (bucket.count >= limit) {
        return { decision: { allowed: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) }, scheduleAlarm: false, resetAt: bucket.resetAt };
      }
      bucket.count += 1;
      await txn.put('bucket', bucket);
      return { decision: { allowed: true, remaining: Math.max(0, limit - bucket.count), retryAfter: 0 }, scheduleAlarm, resetAt: bucket.resetAt };
    });
    if (result.scheduleAlarm) await this.ctx.storage.setAlarm(result.resetAt + 60_000);
    return Response.json(result.decision, { headers: { 'Cache-Control': 'no-store' } });
  }

  async alarm() { const b=await this.ctx.storage.get('bucket');if(!b)return;if(Date.now()>=b.resetAt+60000)await this.ctx.storage.delete('bucket');else await this.ctx.storage.setAlarm(b.resetAt+60000); }
}

export default { async fetch() { return new Response('Not Found', { status: 404 }); } };
