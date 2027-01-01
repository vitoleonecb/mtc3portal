// Only explicitly registered by the disposable journey verifier.
const replacements = {
  'express-rate-limit': './rateLimit.js', 'mysql2/promise': './mysql.js', bullmq: '../notificationAudit/mockQueue.js',
  ioredis: '../notificationAudit/mockRedis.js', postmark: '../notificationAudit/mockProviders.js',
  twilio: '../notificationAudit/mockProviders.js', stripe: './stripe.js',
};
export async function resolve(specifier, context, nextResolve) {
  if (replacements[specifier]) return { url: new URL(replacements[specifier], import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
