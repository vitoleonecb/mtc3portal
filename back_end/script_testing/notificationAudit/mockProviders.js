import { state } from './state.js';
export class ServerClient {
  async sendEmail(message) {
    if (state.failEmail) throw new Error('Simulated provider failure');
    state.emails.push(message);
    return { ErrorCode: 0, MessageID: `mock-email-${state.emails.length}` };
  }
}
export default function Twilio() {
  return { messages: { async create(message) {
    state.texts.push(message);
    return { sid: `mock-sms-${state.texts.length}` };
  } } };
}
