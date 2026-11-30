import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, BadgeCheck, IdCard, Mail, MailCheck, ShieldCheck, User, UserPlus } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import PasswordStrength from '../components/auth/PasswordStrength.jsx';
import RoleSelector from '../components/auth/RoleSelector.jsx';
import OtpInput from '../components/auth/OtpInput.jsx';
import FormAlert from '../components/auth/FormAlert.jsx';
import Spinner from '../components/auth/Spinner.jsx';
import { Button, Input } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApp } from '../context/AppContext.jsx';
import { MOCK_OTP, ROLE_HOME, ROLE_LABELS, UNIVERSITY_DOMAIN } from '../data/authData.js';
import { emailStatus, validateRegister } from '../utils/validators.js';

const fade = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.2 } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function Register() {
  const { user, register, isEmailTaken } = useAuth();
  const { addToast } = useApp();

  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [form, setForm] = useState({ name: '', studentId: '', email: '', password: '', confirm: '', role: 'student' });
  const [touched, setTouched] = useState({});
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const errors = useMemo(
    () => validateRegister(form, { isEmailTaken, domain: UNIVERSITY_DOMAIN }),
    [form, isEmailTaken]
  );
  const emailState = emailStatus(form.email, UNIVERSITY_DOMAIN);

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
    await sleep(900);
    setSending(false);
    setCode('');
    setCodeError('');
    setCooldown(30);
    setStep('verify');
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
    if (code !== MOCK_OTP) return setCodeError('Invalid verification code. Try again.');
    setVerifying(true);
    const res = await register(form);
    if (res.ok) {
      addToast({ title: 'Profile created', message: `Signed in as ${ROLE_LABELS[res.user.role]}.`, tone: 'success' });
    } else {
      setCodeError(res.error);
      setVerifying(false);
    }
  };

  const emailRight =
    emailState === 'verified' ? <ShieldCheck size={18} className="mr-1.5 text-ok" /> :
    emailState === 'wrong-domain' ? <AlertTriangle size={18} className="mr-1.5 text-warn" /> : null;

  const emailHint =
    emailState === 'verified' ? (
      <span className="inline-flex items-center gap-1 font-medium text-ok"><BadgeCheck size={13} /> UNIVERSITY DOMAIN VERIFIED</span>
    ) : (
      `Must be a @${UNIVERSITY_DOMAIN} address.`
    );

  return (
    <AuthShell
      wide
      eyebrow={step === 'form' ? 'IDENTITY VERIFICATION REQUIRED' : 'EMAIL VERIFICATION PENDING'}
      title={step === 'form' ? 'CREATE ACCESS PROFILE' : 'VERIFY YOUR EMAIL'}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-crimson hover:underline">Login here</Link>
        </>
      }
    >
      <div className="mb-6 flex items-center gap-2" aria-label={`Step ${step === 'form' ? 1 : 2} of 2`}>
        {['01 IDENTITY', '02 VERIFY'].map((s, i) => {
          const active = (step === 'form' ? 0 : 1) >= i;
          return (
            <div key={s} className="flex-1">
              <span className={`block h-1 rounded-full transition-colors ${active ? 'bg-crimson shadow-[0_0_8px_#E63946]' : 'bg-line'}`} />
              <span className={`mt-1.5 block font-display text-[0.68rem] tracking-[0.18em] ${active ? 'text-ink' : 'text-mute'}`}>{s}</span>
            </div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {step === 'form' ? (
          <motion.form key="form" {...fade} onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Full Name" icon={User} autoComplete="name" placeholder="Your full name"
                value={form.name} onChange={set('name')} onBlur={blur('name')} error={show('name')} />
              <Input label={form.role === 'teacher' ? 'Staff ID' : 'Student ID'} icon={IdCard} placeholder="e.g. 2024-1001"
                value={form.studentId} onChange={set('studentId')} onBlur={blur('studentId')} error={show('studentId')} />
            </div>

            <Input label="University Email" icon={Mail} type="email" autoComplete="email"
              placeholder={`you@${UNIVERSITY_DOMAIN}`}
              value={form.email} onChange={set('email')} onBlur={blur('email')}
              error={show('email')} hint={emailHint} right={emailRight} />

            <div className="grid gap-5 sm:grid-cols-2">
              <PasswordInput autoComplete="new-password" placeholder="Create a password"
                value={form.password} onChange={set('password')} onBlur={blur('password')} error={show('password')} />
              <PasswordInput label="Confirm Password" autoComplete="new-password" placeholder="Repeat password"
                value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={show('confirm')} />
            </div>
            <PasswordStrength password={form.password} />

            <div>
              <span className="hud-label mb-2 block">Role</span>
              <RoleSelector value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} />
            </div>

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
              <p className="mt-1 text-xs text-warn">Demo mode: use code {MOCK_OTP}</p>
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
                onClick={sendCode}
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
