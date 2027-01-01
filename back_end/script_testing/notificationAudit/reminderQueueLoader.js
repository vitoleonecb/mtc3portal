// Disposable DB and isolated Redis; actual worker with recording providers.
export async function resolve(specifier,context,nextResolve){
 const real=process.env.N010_REAL_QUEUE==='true';
 const replacements={'mysql2/promise':'./reminderMysql.js',ioredis:real?'./reminderRedis.js':'./mockRedis.js',postmark:'./mockProviders.js',twilio:'./mockProviders.js',...(!real?{bullmq:'./mockQueue.js'}:{})};
 if(replacements[specifier])return {url:new URL(replacements[specifier],import.meta.url).href,shortCircuit:true};
 return nextResolve(specifier,context);
}
