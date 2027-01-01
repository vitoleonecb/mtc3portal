import { useEffect, useRef, useState } from 'react';
import axios from 'axios';

export function ManualAiAnalysis({ workshopId, moduleId, promptId, accessToken, hasApprovedResponses, onRefresh, refreshing }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function requestAnalysis() {
    if (pending.current || !hasApprovedResponses) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true); setMessage(''); setError('');
    try {
      await axios.post(
        `${import.meta.env.VITE_API_URL}/workshops/${workshopId}/modules/${moduleId}/prompts/${promptId}/ai-analysis`,
        {}, { headers: { Authorization: `Bearer ${accessToken}` }, signal: controller.signal }
      );
      if (!controller.signal.aborted) setMessage('Analysis requested. Refresh results shortly to see the latest analysis.');
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure?.response?.data?.error || 'Could not request analysis. Please try again.');
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setSaving(false); }
    }
  }

  return <section className="AdminAnalysisContainer" aria-label="Request AI analysis">
    <h2 className="AdminAnalysisHeading">AI analysis</h2>
    {!hasApprovedResponses && <p>Approve a response before requesting analysis.</p>}
    <div className="AdminAnalysisControls">
      <button type="button" className="logInButton" disabled={saving || !hasApprovedResponses} onClick={requestAnalysis}>
        {saving ? 'Requesting…' : 'Request AI analysis'}
      </button>
      <button type="button" className="logInButton" disabled={saving || refreshing} onClick={onRefresh}>Refresh results</button>
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="error-text">{error}</p>}
  </section>;
}
