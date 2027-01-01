// No network-capable Stripe code is imported by the disposable API fixture.
export const paymentFixtures = new Map();
export default class Stripe {
  paymentIntents = {
    retrieve: async id => {
      if (!paymentFixtures.has(id)) throw new Error('Fixture intent missing');
      return structuredClone(paymentFixtures.get(id));
    },
    create: async () => { throw new Error('Unexpected payment creation in logging audit'); },
  };
  webhooks = {
    constructEvent: (body, signature) => {
      if (!Buffer.isBuffer(body) || signature !== 'fixture-signature') throw new Error('Invalid fixture webhook');
      return JSON.parse(body.toString('utf8'));
    },
  };
}
