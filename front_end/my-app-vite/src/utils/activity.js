export function activityLabel(value = '') {
  return value.replaceAll('.', ' · ').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
}
export const emptyActivityFilters = () => ({ range: '7', from: '', to: '', eventType: '', outcome: '', userId: '', actorUserId: '', workshopId: '', showcaseId: '', ticketId: '', requestId: '', jobId: '' });
export function activityQuery(filters, now = new Date()) {
  const to = filters.range === 'custom' && filters.to ? new Date(filters.to) : now;
  const from = filters.range === 'custom' ? new Date(filters.from) : new Date(to.getTime() - Number(filters.range) * 86400000);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to) throw new Error('Choose a start time before the end time.');
  if (to > now) throw new Error('The end time cannot be in the future.');
  if (to - from > 90 * 86400000) throw new Error('Choose a date range of 90 days or less.');
  const query = { from: from.toISOString(), to: to.toISOString(), limit: '50' };
  for (const key of ['eventType', 'outcome', 'userId', 'actorUserId', 'workshopId', 'showcaseId', 'ticketId', 'requestId', 'jobId']) {
    const value = filters[key]?.trim();
    if (!value) continue;
    if (['userId', 'actorUserId', 'workshopId', 'showcaseId', 'ticketId'].includes(key) && (!/^[1-9]\d{0,19}$/.test(value) || BigInt(value) > 18446744073709551615n)) throw new Error('IDs must be positive whole numbers.');
    if (key === 'requestId' && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('Enter a valid request UUID.');
    if (key === 'jobId' && !/^[a-zA-Z0-9:_-]{1,100}$/.test(value)) throw new Error('Enter a job ID using letters, numbers, colons, underscores or hyphens.');
    query[key] = value;
  }
  return query;
}
