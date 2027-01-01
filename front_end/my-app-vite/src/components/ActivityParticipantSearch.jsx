import { useEffect, useRef, useState } from 'react';

export function ActivityParticipantSearch({ token, value, onSelect, onAccessDenied }) {
  const [term, setTerm] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const pending = useRef(null);
  const input = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  function editTerm(next) {
    pending.current?.abort();
    setTerm(next); setAccounts([]); setStatus('idle'); setError(''); setHasMore(false);
  }
  async function search() {
    pending.current?.abort();
    const query = term.trim();
    if (query.length < 2 || query.length > 255) {
      setError('Enter at least 2 characters of an email or username.'); setStatus('idle'); return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setStatus('loading'); setAccounts([]); setError(''); setHasMore(false);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/admin/activity/accounts?${new URLSearchParams({ q: query })}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store',
      });
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        setAccounts([]); setSelected(null); onAccessDenied(response.status); return;
      }
      const data = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(response.status === 429 ? 'Too many searches. Wait a minute and try again.' : response.status === 400 ? 'Enter 2–255 characters without control characters.' : 'Account search is unavailable. Please try again.');
      setAccounts(data.accounts); setHasMore(data.hasMore); setStatus('done');
    } catch (failure) {
      if (!controller.signal.aborted) { setError(failure instanceof TypeError ? 'Could not connect. Please try again.' : failure.message); setStatus('idle'); }
    }
  }
  function choose(account) {
    setSelected(account); onSelect(account.id); setAccounts([]); setStatus('idle'); setHasMore(false);
    input.current?.focus();
  }
  return <section className="activityParticipantSearch" aria-label="Participant lookup">
    <label htmlFor="activityParticipantQuery">Find a participant</label>
    <p id="activityParticipantHelp">Search the start of an email or username, then select an account. Apply filters to view their activity.</p>
    <div className="activitySearchControls">
      <input id="activityParticipantQuery" ref={input} type="search" value={term} maxLength={255} autoComplete="off" spellCheck={false}
        aria-describedby="activityParticipantHelp" onChange={e => editTerm(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} />
      <button type="button" className="activityButton" onClick={search} disabled={status === 'loading' || term.trim().length < 2}>Search accounts</button>
    </div>
    {error && <p role="alert" className="activityError">{error}</p>}
    <div role="status" aria-live="polite">
      {status === 'loading' && <p>Searching accounts…</p>}
      {status === 'done' && <p>{accounts.length ? `${accounts.length} matching ${accounts.length === 1 ? 'account' : 'accounts'}.` : 'No matching accounts. Try another email or username.'}{hasMore ? ' Showing the first 10; type more characters to narrow the search.' : ''}</p>}
    </div>
    {accounts.length > 0 && <ul className="activityAccountResults" aria-label="Matching accounts">
      {accounts.map(account => <li key={account.id}><button type="button" className="activityAccountChoice" onClick={() => choose(account)}>
        <strong>{account.username}</strong><span>{account.email}</span><small>#{account.id} · {account.userType === 'guest' ? 'Guest' : account.userType === 'admin' ? 'Admin' : 'Account'}</small><span className="activityAccountChoose">Select</span>
      </button></li>)}
    </ul>}
    {value && <div className="activitySelectedAccount"><div><strong>Selected participant</strong>
      <p>{selected?.id === value ? <>{selected.username} · {selected.email}<br /></> : null}Participant #{value}</p></div>
      <button type="button" className="activityButton" onClick={() => { setSelected(null); onSelect(''); }}>Clear participant</button>
    </div>}
  </section>;
}
