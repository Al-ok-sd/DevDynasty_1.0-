import { startTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

// Signs out and returns to the landing page.
export default function useLogout() {
  const { logout } = useAuth();
  const { addToast } = useApp();
  const navigate = useNavigate();
  return async () => {
    const result = await logout();
    startTransition(() => {
      navigate('/');
    });
    addToast(result.ok
      ? { title: 'Signed out', message: 'Your session has ended.', tone: 'info' }
      : { title: 'Signed out locally', message: result.error, tone: 'warning' });
  };
}
