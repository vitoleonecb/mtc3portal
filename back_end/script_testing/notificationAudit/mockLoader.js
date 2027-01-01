// Used only by runGuestAudit.js; production entry points never register this loader.
const replacements = {
  bullmq: './mockQueue.js',
  ioredis: './mockRedis.js',
  postmark: './mockProviders.js',
  twilio: './mockProviders.js',
};
export async function resolve(specifier, context, nextResolve) {
  if (replacements[specifier]) {
    return { url: new URL(replacements[specifier], import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
