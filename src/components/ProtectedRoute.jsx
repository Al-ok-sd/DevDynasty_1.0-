import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_HOME } from '../data/authData.js';
import RouteLoader from './RouteLoader.jsx';

// Requires a signed-in user. Pass `roles` to restrict by role.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;

  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: returnTo }} />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }
  return children;
}
