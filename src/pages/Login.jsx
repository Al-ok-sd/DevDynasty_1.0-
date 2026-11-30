import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, LogIn, Mail, Send } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import FormAlert from '../components/auth/FormAlert.jsx';
import Spinner from '../components/auth/Spinner.jsx';
import { Button, Input } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApp } from '../context/AppContext.jsx';
import { ROLE_HOME } from '../data/authData.js';
import { EMAIL_RE } from '../utils/validators.js';

const fade = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.2 } };

export default function Login() {
  const { user, login, requestPasswordReset } = useAuth();
  const { addToast } = useApp();
  const location = useLocation();

  const [view, setView] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState(location.state?.verifiedEmail ?? '');
  const [password, setPassword] = useState('');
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
    const res = await login({ email, password });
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
    const res = await requestPasswordReset(email);
    setLoading(false);
    if (res.ok) setResetSent(true);
    else setFormError(res.error);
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
            <div className="flex justify-end">
              <button type="button" onClick={() => switchView('forgot')} className="text-sm text-mute transition-colors hover:text-crimson">
                Forgot password?
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={loading} icon={loading ? Spinner : LogIn}>
              {loading ? 'VERIFYING IDENTITY...' : 'LOGIN'}
            </Button>

          </motion.form>
        ) : (
          <motion.form key="forgot" {...fade} onSubmit={handleReset} noValidate className="space-y-5">
            {resetSent ? (
              <div role="status" className="rounded-md border border-ok/40 bg-ok/10 p-4 text-sm text-ink">
                If an account exists for <span className="font-semibold">{email}</span>, a reset link has been sent. Check your university inbox.
              </div>
            ) : (
              <>
                <FormAlert>{formError}</FormAlert>
                <p className="text-center text-sm">Enter your email and we will send a password reset link if an account exists.</p>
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
