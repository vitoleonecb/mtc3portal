import { Link, useParams } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';

function hasRegisteredSession() {
  const token = localStorage.getItem('accessToken');
  if (!token) return false;

  try {
    const session = jwtDecode(token);
    return Number(session.user_id) > 0
      && session.user_type !== 'guest'
      && (session.exp == null || session.exp * 1000 > Date.now());
  } catch {
    return false;
  }
}

export function WorkshopAccessGate({ children }) {
  const { workshopId, moduleId, promptId } = useParams();
  if (hasRegisteredSession()) return children;

  const previewParams = new URLSearchParams({ workshopId });
  if (moduleId) previewParams.set('moduleId', moduleId);
  if (promptId) previewParams.set('promptId', promptId);
  const previewPath = `/?${previewParams}#workshop-preview`;

  return (
    <section className="workshopAccessGate" aria-labelledby="workshopAccessGateTitle">
      <h1 id="workshopAccessGateTitle">Sign in to open this workshop</h1>
      <p>The full workshop page requires an account. Its public preview may include approved responses and results when the module is ready for review.</p>
      <div className="workshopAccessGateActions">
        <Link className="workshopAccessGateButton" to="/login">Log in</Link>
        <Link className="workshopAccessGateButton" to="/register">Sign up</Link>
        <Link className="workshopAccessGatePreview" to={previewPath}>View this workshop’s public preview</Link>
      </div>
    </section>
  );
}
