import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const Redis=require('ioredis');
export default class IsolatedRedis extends Redis {
 constructor(options={}) {if(!process.env.N010_REDIS_SOCKET)throw new Error('Isolated Redis socket required');super({...options,path:process.env.N010_REDIS_SOCKET});}
}
