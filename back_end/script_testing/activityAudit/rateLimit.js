// Only the disposable HTTP fixture uses this larger request budget.
import { rateLimit as actualRateLimit } from '../../node_modules/express-rate-limit/dist/index.mjs';
export * from '../../node_modules/express-rate-limit/dist/index.mjs';
export const rateLimit = options => actualRateLimit({ ...options, max: 1000, limit: 1000 });
export default rateLimit;
