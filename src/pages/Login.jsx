import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, LogIn, Mail, Send } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import FormAlert from '../components/auth/FormAlert.jsx';
import Spinner from '../components/auth/Spinner.jsx';
import { Button, Checkbox, Input } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApp } from '../context/AppContext.jsx';
import { MOCK_USERS, ROLE_HOME, ROLE_LABELS } from '../data/authData.js';
import { EMAIL_RE } from '../utils/validators.js';

const fade = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.2 } };

export default function Login() {
  const { user, login } = useAuth();
  const { addToast } = useApp();
  const location = useLocation();

  const [view, setView] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Already signed in (or just signed in): go to the page they wanted, else their role home.
  if (user) return <Navigate to={location.state?.from ?? ROLE_HOME[user.role]} replace />;

  const validateEmail = () => {
    if (!email.trim()) return 'University email is required.';
    if (!EMAIL_RE.test(email.trim())) return 'Enter a valid email address.';
    return '';
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const errs = {};
    const emailErr = validateEmail();
    if (emailErr) errs.email = emailErr;
    if (!password) errs.password = 'Password is required.';
    setErrors(errs);
    setFormError('');
    if (Object.keys(errs).length) return;

    setLoading(true);
    const res = await login({ email, password, remember });
    if (res.ok) {
      addToast({ title: 'Access granted', message: `Welcome back, ${res.user.name}.`, tone: 'success' });
    } else {
      setFormError(res.error);
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    const emailErr = validateEmail();
    setErrors(emailErr ? { email: emailErr } : {});
    if (emailErr) return;
    setLoading(true);
    await new Promise((r) => setTimeout(r, 800));
    setLoading(false);
    setResetSent(true);
  };

  const fillDemo = (u) => {
    setEmail(u.email);
    setPassword(u.password);
    setErrors({});
    setFormError('');
  };

  const switchView = (v) => {
    setView(v);
    setErrors({});
    setFormError('');
    setResetSent(false);
  };

  return (
    <AuthShell
      eyebrow="IDENTITY VERIFICATION REQUIRED"
      title={view === 'login' ? 'SYSTEM LOGIN' : 'ACCOUNT RECOVERY'}
      footer={
        view === 'login' ? (
          <>
            No access profile yet?{' '}
            <Link to="/register" className="font-semibold text-crimson hover:underline">Register here</Link>
          </>
        ) : null
      }
    >
      <AnimatePresence mode="wait">
        {view === 'login' ? (
          <motion.form key="login" {...fade} onSubmit={handleLogin} noValidate className="space-y-5">
            <FormAlert>{formError}</FormAlert>
            <Input
              label="University Email"
              icon={Mail}
              type="email"
              autoComplete="username"
              placeholder="you@presidency.edu.bd"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <PasswordInput
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Checkbox label="Remember me" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <button type="button" onClick={() => switchView('forgot')} className="text-sm text-mute transition-colors hover:text-crimson">
                Forgot password?
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={loading} icon={loading ? Spinner : LogIn}>
              {loading ? 'VERIFYING IDENTITY...' : 'LOGIN'}
            </Button>

            <div className="rounded-md border border-dashed border-line p-3">
              <p className="hud-label mb-2">DEMO ACCESS // MOCK USERS</p>
              <div className="flex flex-wrap gap-2">
                {MOCK_USERS.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => fillDemo(u)}
                    className="rounded border border-line px-2.5 py-1 font-display text-xs text-mute transition-colors hover:border-crimson/60 hover:text-ink"
                  >
                    {ROLE_LABELS[u.role]}
                  </button>
                ))}
              </div>
            </div>
          </motion.form>
        ) : (
          <motion.form key="forgot" {...fade} onSubmit={handleReset} noValidate className="space-y-5">
            {resetSent ? (
              <div role="status" className="rounded-md border border-ok/40 bg-ok/10 p-4 text-sm text-ink">
                If an account exists for <span className="font-semibold">{email}</span>, a reset link has been sent. Check your university inbox.
              </div>
            ) : (
              <>
                <p className="text-center text-sm">Enter your university email and we will send a password reset link.</p>
                <Input
                  label="University Email"
                  icon={Mail}
                  type="email"
                  autoComplete="email"
                  placeholder="you@presidency.edu.bd"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={errors.email}
                />
                <Button type="submit" size="lg" className="w-full" disabled={loading} icon={loading ? Spinner : Send}>
                  {loading ? 'SENDING...' : 'SEND RESET LINK'}
                </Button>
              </>
            )}
            <button type="button" onClick={() => switchView('login')} className="mx-auto flex items-center gap-1.5 text-sm text-mute transition-colors hover:text-ink">
              <ArrowLeft size={15} /> Back to login
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
