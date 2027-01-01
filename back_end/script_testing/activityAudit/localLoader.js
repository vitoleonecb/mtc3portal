// Explicit opt-in local audit: real local MySQL, no live payment/delivery/Redis.
const replacements = { 'mysql2/promise': './localMysql.js', stripe: './localStripe.js',
  bullmq: '../notificationAudit/mockQueue.js', ioredis: '../notificationAudit/mockRedis.js',
  postmark: './providers.js', twilio: './providers.js' };
export async function resolve(specifier, context, nextResolve) {
  if (replacements[specifier]) return { url: new URL(replacements[specifier], import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
