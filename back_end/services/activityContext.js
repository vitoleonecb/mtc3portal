import { AsyncLocalStorage } from 'node:async_hooks';
const storage = new AsyncLocalStorage();
export const activityContext = () => storage.getStore() || {};
export const withActivityContext = (context, action) => storage.run(context, action);
