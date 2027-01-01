// In-memory provider only; never imports the Stripe SDK or makes network calls.
import FixtureStripe, { paymentFixtures } from './stripe.js';
export { paymentFixtures };
export const createdPayments = [];
const keys = new Map();
export default class LocalFixtureStripe extends FixtureStripe {
  customers = { create: async () => ({ id: 'cus_localfixture' }) };
  constructor() {
    super();
    this.paymentIntents.create = async (params, { idempotencyKey }) => {
      if (keys.has(idempotencyKey)) return structuredClone(keys.get(idempotencyKey));
      const id = `pi_localfixture${createdPayments.length + 1}`;
      const intent = { ...params, id, status: 'requires_payment_method', amount_received: 0, client_secret: `${id}_secret_fixture` };
      createdPayments.push(intent); keys.set(idempotencyKey, intent); paymentFixtures.set(id, intent);
      return structuredClone(intent);
    };
  }
}
