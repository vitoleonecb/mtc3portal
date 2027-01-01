import { state } from '../notificationAudit/state.js';
export class ServerClient {
  async sendEmail(message) {
    if (state.failEmail) throw new Error('PRIVATE provider failure');
    state.emails.push(message);
    return { ErrorCode: 0 };
  }
}
export default function Twilio() {
  return { messages: { async create(message) { state.texts.push(message); return { sid: 'fixture' }; } } };
}
