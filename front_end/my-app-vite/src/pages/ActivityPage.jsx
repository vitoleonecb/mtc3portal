import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ActivityParticipantSearch } from '../components/ActivityParticipantSearch.jsx';
import { activityLabel, activityQuery, emptyActivityFilters } from '../utils/activity.js';

const references = [['userId', 'Participant ID'], ['actorUserId', 'Actor ID'], ['workshopId', 'Workshop ID'], ['moduleId', 'Module ID'], ['promptId', 'Prompt ID'], ['responseId', 'Response ID'], ['showcaseId', 'Showcase ID'], ['ticketId', 'Ticket ID'], ['requestId', 'Request ID'], ['jobId', 'Job ID']];
const timeLabel = value => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
function ActivityEvent({ event }) {
  return <details className="activityEvent">
    <summary>
      <span className="activityEventMain"><strong>{activityLabel(event.eventType)}</strong><time dateTime={event.occurredAt}>{timeLabel(event.occurredAt)}</time></span>
      <span className={`activityOutcome activityOutcome--${event.outcome}`}>{activityLabel(event.outcome)}</span>
      <span className="activityChevron" aria-hidden="true">⌄</span>
      <span className="activityEventContext">{activityLabel(event.actorKind)}{event.actorUserId ? ` #${event.actorUserId}` : ''}{event.userId ? ` · Participant #${event.userId}` : ''}</span>
    </summary>
    <div className="activityEventDetails">
      <dl className="activityReferences"><div><dt>Event ID</dt><dd>{event.id}</dd></div><div><dt>Timestamp (UTC)</dt><dd><time dateTime={event.occurredAt}>{event.occurredAt}</time></dd></div>
        {references.filter(([key]) => event[key] != null).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{event[key]}</dd></div>)}
      </dl>
      <h3>Event details</h3>
      {Object.keys(event.metadata || {}).length ? <dl className="activityReferences">{Object.entries(event.metadata).map(([key, value]) => <div key={key}><dt>{activityLabel(key.replace(/([a-z])([A-Z])/g, '$1 $2'))}</dt><dd>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd></div>)}</dl> : <p>No additional details recorded.</p>}
    </div>
  </details>;
}

export function ActivityPage() {
  const token = localStorage.getItem('accessToken');
  const [draft, setDraft] = useState(emptyActivityFilters);
  const [request, setRequest] = useState(() => ({ query: activityQuery(emptyActivityFilters()), cursors: [null], page: 0 }));
  const [result, setResult] = useState(null);
  const [eventTypes, setEventTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [access, setAccess] = useState('checking');
  const [validation, setValidation] = useState('');
  const [lookupKey, setLookupKey] = useState(0);
  const accessRevoked = useRef(false);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const params = new URLSearchParams(request.query);
    if (request.cursors[request.page]) params.set('cursor', request.cursors[request.page]);
    fetch(`${import.meta.env.VITE_API_URL}/admin/activity?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          accessRevoked.current = true;
          setAccess(response.status === 401 ? 'signin' : 'denied'); setResult(null); return;
        }
        const data = await response.json().catch(() => ({}));
        if (controller.signal.aborted || accessRevoked.current) return;
        if (!response.ok) throw new Error(response.status === 429 ? 'Too many requests. Wait a minute and try again.' : response.status === 400 ? 'These filters could not be applied. Check the values and try again.' : `Activity could not be loaded. Try again.${data.requestId ? ` Support reference: ${data.requestId}` : ''}`);
        setAccess('allowed'); setResult(data); setEventTypes(data.recordedEventTypes || []);
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message === 'Failed to fetch' ? 'Could not connect. Check your connection and try again.' : failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, token]);
  function apply(filters) {
    try {
      const query = activityQuery(filters);
      setValidation(''); setError(''); setLoading(true); setResult(null);
      setRequest({ query, cursors: [null], page: 0 });
    } catch (failure) { setValidation(failure.message); }
  }
  function changePage(page) {
    setLoading(true); setError(''); setResult(null);
    setRequest(previous => ({ ...previous, page, cursors: page > previous.page ? [...previous.cursors.slice(0, page), result.nextCursor] : previous.cursors }));
  }
  function retry() { setLoading(true); setError(''); setRequest(previous => ({ ...previous })); }
  const field = (key, label, type = 'text') => <label key={key}>{label}<input type={type} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} inputMode={key.endsWith('Id') && !['requestId', 'jobId'].includes(key) ? 'numeric' : undefined} autoComplete="off" /></label>;
  return <main className="activityPage">
    <header className="activityHeader"><p className="activityEyebrow">Admin tools</p><h1>Activity log</h1><p>Follow participant actions and notification outcomes.</p></header>
    {!token || access === 'signin' ? <section className="activityPanel"><h2>Sign in to continue</h2><p>An administrator account is required to view activity.</p><Link className="activityButton" to="/login">Log in</Link></section>
      : access === 'denied' ? <section className="activityPanel" role="alert"><h2>Admin access required</h2><p>Your account cannot view activity history.</p><Link className="activityButton" to="/nav">Back to menu</Link></section>
      : <>
        {access === 'allowed' && <form className="activityPanel" onSubmit={e => { e.preventDefault(); apply(draft); }}>
          <h2>Filter activity</h2>
          <div className="activityFilterGrid">
            <label>Date range<select value={draft.range} onChange={e => setDraft({ ...draft, range: e.target.value })}><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom range</option></select></label>
            <label>Event type<select value={draft.eventType} onChange={e => setDraft({ ...draft, eventType: e.target.value })}><option value="">All events</option>{eventTypes.map(type => <option key={type} value={type}>{activityLabel(type)}</option>)}</select></label>
            <label>Outcome<select value={draft.outcome} onChange={e => setDraft({ ...draft, outcome: e.target.value })}><option value="">All outcomes</option>{['succeeded','failed','rejected','skipped'].map(value => <option key={value} value={value}>{activityLabel(value)}</option>)}</select></label>
            {draft.range === 'custom' && <>{field('from', 'From (local time)', 'datetime-local')}{field('to', 'To (local time; blank = now)', 'datetime-local')}</>}
          </div>
          <ActivityParticipantSearch key={lookupKey} token={token} value={draft.userId}
            onSelect={userId => setDraft(previous => ({ ...previous, userId }))}
            onAccessDenied={status => { accessRevoked.current = true; setAccess(status === 401 ? 'signin' : 'denied'); setResult(null); }} />
          <details className="activityMoreFilters"><summary>More filters</summary><div className="activityFilterGrid">{references.filter(([key]) => ['userId','actorUserId','workshopId','showcaseId','ticketId','requestId','jobId'].includes(key)).map(([key,label]) => field(key,label))}</div><p>IDs and request/job references use exact matches.</p></details>
          {validation && <p className="activityError" role="alert">{validation}</p>}
          <div className="activityActions"><button className="activityButton activityButton--primary" disabled={loading}>Apply filters</button><button type="button" className="activityButton" disabled={loading} onClick={() => { const filters = emptyActivityFilters(); setDraft(filters); setLookupKey(key => key + 1); apply(filters); }}>Reset</button></div>
        </form>}
        {error && <div className="activityPanel activityError" role="alert"><p>{error}</p><button type="button" className="activityButton" onClick={retry} disabled={loading}>Try again</button></div>}
        <section className="activityResults" aria-label="Activity events" aria-busy={loading}>
          <div role="status" aria-live="polite">{loading ? <p className="activityPanel">Loading activity…</p> : result && <div className="activityResultsHeading"><h2>{result.events.length} {result.events.length === 1 ? 'event' : 'events'} on this page</h2><p>{timeLabel(result.window.from)} – {timeLabel(result.window.to)} · Local time</p></div>}</div>
          {!loading && result && <>
            {result.events.length ? <div className="activityEventList">{result.events.map(event => <ActivityEvent key={event.id} event={event} />)}</div> : <div className="activityPanel"><h3>No matching activity</h3><p>Try a wider date range or fewer filters.</p></div>}
            <nav className="activityPagination" aria-label="Activity pages"><button className="activityButton" disabled={!request.page} onClick={() => changePage(request.page - 1)}>Newer</button><span>Page {request.page + 1}</span><button className="activityButton" disabled={!result.nextCursor} onClick={() => changePage(request.page + 1)}>Older</button></nav>
            <p className="activityNote">History is kept for {result.retentionDays} days. Provider acceptance does not confirm delivery. Missing events do not prove an action never happened.</p>
          </>}
        </section>
      </>}
  </main>;
}
