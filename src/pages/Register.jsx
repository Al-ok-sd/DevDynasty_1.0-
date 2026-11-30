import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, IdCard, Mail, MailCheck, ShieldCheck, User, UserPlus } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import PasswordStrength from '../components/auth/PasswordStrength.jsx';
import OtpInput from '../components/auth/OtpInput.jsx';
import FormAlert from '../components/auth/FormAlert.jsx';
import Spinner from '../components/auth/Spinner.jsx';
import { Button, Input } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApp } from '../context/AppContext.jsx';
import { ROLE_HOME } from '../data/authData.js';
import { validateRegister } from '../utils/validators.js';

const fade = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.2 } };
export default function Register() {
  const { user, register, verifyEmail, resendOtp } = useAuth();
  const { addToast } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [form, setForm] = useState({ name: '', studentId: '', email: '', password: '', confirm: '' });
  const [touched, setTouched] = useState({});
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [formError, setFormError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const errors = useMemo(
    () => validateRegister(form, {}),
    [form]
  );

  useEffect(() => {
    if (step !== 'verify' || cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, cooldown]);

  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k) => (touched[k] ? errors[k] : undefined);

  const sendCode = async () => {
    setSending(true);
    setFormError('');
    const res = await register(form);
    setSending(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    if (!res.emailVerificationRequired) {
      addToast({
        title: 'Account created',
        message: 'You can now sign in with your new account.',
        tone: 'success',
      });
      navigate('/login', { replace: true, state: { verifiedEmail: form.email } });
      return;
    }
    setCode('');
    setCodeError('');
    setCooldown(60);
    setStep('verify');
    if (!res.emailSent) {
      setCodeError('Your account was created, but the code could not be emailed. Use Resend code after a short wait.');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setTouched({ name: true, studentId: true, email: true, password: true, confirm: true });
    if (Object.keys(errors).length) return;
    sendCode();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (code.length < 6) return setCodeError('Enter the 6-digit code.');
    setVerifying(true);
    const res = await verifyEmail({ email: form.email, otp: code });
    if (res.ok) {
      addToast({ title: 'Email verified', message: 'Your account is ready. Sign in to continue.', tone: 'success' });
      navigate('/login', { replace: true, state: { verifiedEmail: form.email } });
    } else {
      setCodeError(res.error);
      setVerifying(false);
    }
  };
  const resendCode = async () => {
    setSending(true);
    const res = await resendOtp(form.email);
    setSending(false);
    if (!res.ok) {
      setCodeError(res.error);
      return;
    }
    setCodeError('If the account exists and is not yet verified, a new code has been sent.');
    setCooldown(60);
  };

  return (
    <AuthShell
      wide
      eyebrow={step === 'form' ? 'ACCOUNT DETAILS' : 'EMAIL VERIFICATION PENDING'}
      title={step === 'form' ? 'CREATE ACCESS PROFILE' : 'VERIFY YOUR EMAIL'}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-crimson hover:underline">Login here</Link>
        </>
      }
    >
      {step === 'verify' && (
        <div className="mb-6 flex items-center gap-2" aria-label="Step 2 of 2">
          {['01 IDENTITY', '02 VERIFY'].map((s) => (
            <div key={s} className="flex-1">
              <span className="block h-1 rounded-full bg-crimson shadow-[0_0_8px_#E63946]" />
              <span className="mt-1.5 block font-display text-[0.68rem] tracking-[0.18em] text-ink">{s}</span>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 'form' ? (
          <motion.form key="form" {...fade} onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Full Name" icon={User} autoComplete="name" placeholder="Your full name"
                value={form.name} onChange={set('name')} onBlur={blur('name')} error={show('name')} />
              <Input label={form.role === 'teacher' ? 'Staff ID' : 'Student ID'} icon={IdCard} placeholder="e.g. 2024-1001"
                value={form.studentId} onChange={set('studentId')} onBlur={blur('studentId')} error={show('studentId')} />
            </div>

            <Input label="Email" icon={Mail} type="email" autoComplete="email"
            placeholder="you@university.edu"
              value={form.email} onChange={set('email')} onBlur={blur('email')}
            error={show('email')} />

            <div className="grid gap-5 sm:grid-cols-2">
              <PasswordInput autoComplete="new-password" placeholder="Create a password"
                value={form.password} onChange={set('password')} onBlur={blur('password')} error={show('password')} />
              <PasswordInput label="Confirm Password" autoComplete="new-password" placeholder="Repeat password"
                value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={show('confirm')} />
            </div>
            <PasswordStrength password={form.password} />

            <FormAlert>{formError}</FormAlert>
            <p className="text-xs text-mute">New registrations receive student access. Administrators assign staff roles.</p>
            <Button type="submit" size="lg" className="w-full" disabled={sending} icon={sending ? Spinner : UserPlus}>
              {sending ? 'SENDING VERIFICATION CODE...' : 'CREATE ACCOUNT'}
            </Button>
          </motion.form>
        ) : (
          <motion.form key="verify" {...fade} onSubmit={handleVerify} noValidate className="space-y-6">
            <div className="text-center">
              <MailCheck size={30} className="mx-auto text-ok" />
              <p className="mt-3 text-sm">
                We sent a 6-digit code to <span className="font-semibold text-ink">{form.email}</span>.
              </p>
              <p className="mt-1 text-xs text-mute">Enter the 6-digit code sent to your email.</p>
            </div>

            <OtpInput value={code} onChange={(v) => { setCode(v); setCodeError(''); }} error={!!codeError} />
            <FormAlert>{codeError}</FormAlert>

            <Button type="submit" size="lg" className="w-full" disabled={verifying} icon={verifying ? Spinner : ShieldCheck}>
              {verifying ? 'CREATING PROFILE...' : 'VERIFY AND CONTINUE'}
            </Button>

            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => setStep('form')} className="flex items-center gap-1.5 text-mute transition-colors hover:text-ink">
                <ArrowLeft size={15} /> Edit details
              </button>
              <button
                type="button"
                onClick={resendCode}
                disabled={cooldown > 0 || sending}
                className="text-mute transition-colors hover:text-crimson disabled:pointer-events-none disabled:opacity-50"
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
