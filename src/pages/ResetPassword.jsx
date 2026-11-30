import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell.jsx';
import FormAlert from '../components/auth/FormAlert.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import PasswordStrength from '../components/auth/PasswordStrength.jsx';
import Spinner from '../components/auth/Spinner.jsx';
import { Button } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApp } from '../context/AppContext.jsx';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { resetPassword } = useAuth();
  const { addToast } = useApp();
  const [token] = useState(() => params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (params.has('token')) navigate('/reset-password', { replace: true });
  }, [navigate, params]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!token) return setError('This reset link is invalid or has expired. Request a new one.');
    if (password !== confirm) return setError('Passwords do not match.');
    setLoading(true);
    const result = await resetPassword({ token, password });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    addToast({ title: 'Password reset', message: 'Sign in with your new password.', tone: 'success' });
    navigate('/login', { replace: true });
  };

  return (
    <AuthShell
      eyebrow="ACCOUNT RECOVERY"
      title="SET A NEW PASSWORD"
      footer={<>Remembered your password? <Link to="/login" className="font-semibold text-crimson hover:underline">Login</Link></>}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <FormAlert>{error}</FormAlert>
        {Boolean(token) && (
          <>
            <PasswordInput label="New password" autoComplete="new-password" value={password}
              onChange={(event) => setPassword(event.target.value)} />
            <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm}
              onChange={(event) => setConfirm(event.target.value)} />
            <PasswordStrength password={password} />
          </>
        )}
        {!token ? (
          <Button to="/login" size="lg" className="w-full">REQUEST A NEW LINK</Button>
        ) : (
          <Button type="submit" size="lg" className="w-full" disabled={loading} icon={loading ? Spinner : KeyRound}>
            {loading ? 'UPDATING PASSWORD...' : 'UPDATE PASSWORD'}
          </Button>
        )}
      </form>
    </AuthShell>
  );
}
