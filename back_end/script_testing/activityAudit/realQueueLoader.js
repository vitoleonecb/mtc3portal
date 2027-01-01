const replacements = { 'mysql2/promise': './mysql.js', ioredis: './realRedis.js', postmark: './providers.js', twilio: './providers.js' };
export async function resolve(specifier, context, nextResolve) {
  if (replacements[specifier]) return { url: new URL(replacements[specifier], import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
