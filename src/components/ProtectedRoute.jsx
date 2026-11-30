import { useEffect, useRef } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useAudit } from '../context/AuditContext.jsx';
import { ROLE_HOME, ROLE_LABELS } from '../data/authData.js';
import RouteLoader from './RouteLoader.jsx';

// Redirects and records the attempt in the (mock) security log.
function Deny({ to, state, entry }) {
  const { log } = useAudit();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    log(entry);
  }, [log, entry]);
  return <Navigate to={to} replace state={state} />;
}

// Requires a signed-in user. Pass `roles` to restrict by role.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const path = location.pathname;
  const returnTo = `${location.pathname}${location.search}`;

  if (loading) return <RouteLoader />;
  if (!user) {
    return (
      <Deny to="/login" state={{ from: returnTo }}
        entry={{ type: 'security', tag: 'unauthorized', severity: 'warning', actor: 'guest', message: `Unauthenticated request for ${path}` }} />
    );
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <Deny to={ROLE_HOME[user.role]}
        entry={{
          type: 'security', tag: 'unauthorized', actor: user.email,
          severity: path.startsWith('/admin') ? 'critical' : 'warning',
          message: `Unauthorized access attempt: ${path} by ${ROLE_LABELS[user.role].toLowerCase()} role`,
        }} />
    );
  }
  return children;
}
