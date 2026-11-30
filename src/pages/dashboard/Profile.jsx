import { useState } from 'react';
import { KeyRound, Save, User } from 'lucide-react';
import Panel from '../../components/dashboard/Panel.jsx';
import PasswordInput from '../../components/auth/PasswordInput.jsx';
import PasswordStrength from '../../components/auth/PasswordStrength.jsx';
import FormAlert from '../../components/auth/FormAlert.jsx';
import { RoleBadge, UserStatusBadge } from '../../components/admin/badges.jsx';
import { Button, Card, Input, SectionHeading } from '../../components/ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { initials } from '../../utils/format.js';
import { scorePassword } from '../../utils/validators.js';

export default function Profile() {
  const { user, directory, updateProfile, changePassword } = useAuth();
  const { myBookings } = useBookings();
  const { addToast } = useApp();
  const me = directory.find((u) => u.id === user.id) ?? user;

  const [name, setName] = useState(user.name);
  const [nameError, setNameError] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwFormError, setPwFormError] = useState('');

  const saveName = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 3) return setNameError('Enter your full name (min 3 characters).');
    if (!/^[\p{L}][\p{L} .'-]*$/u.test(n)) return setNameError('Name can only contain letters and spaces.');
    setNameError('');
    const result = await updateProfile({ name: n });
    if (result.ok) addToast({ title: 'Profile updated', message: 'Your name was saved.', tone: 'success' });
    else setNameError(result.error);
  };

  const savePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!pw.current) errs.current = 'Enter your current password.';
    if (pw.next.length < 8) errs.next = 'Use at least 8 characters.';
    else if (scorePassword(pw.next) < 3) errs.next = 'Too weak. Mix case, numbers or symbols.';
    if (pw.confirm !== pw.next) errs.confirm = 'Passwords do not match.';
    setPwErrors(errs);
    setPwFormError('');
    if (Object.keys(errs).length) return;
    const res = await changePassword({ current: pw.current, next: pw.next });
    if (res.ok) {
      setPw({ current: '', next: '', confirm: '' });
      addToast({ title: 'Password changed', message: 'Use your new password next time you sign in.', tone: 'success' });
    } else setPwFormError(res.error);
  };

  const rows = [
    ['University email', user.email],
    [user.role === 'teacher' ? 'Staff ID' : 'Student ID', user.studentId],
    ['Member since', me.joinedAt ? new Date(me.joinedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'],
    ['Total bookings', myBookings.length],
  ];

  return (
    <div className="space-y-6">
      <SectionHeading as="h1" title="PROFILE" subtitle="Your account details and security settings." className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card variant="glass" hud glow>
          <div className="flex flex-col items-center text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-crimson bg-crimson-soft font-display text-3xl font-bold text-ink shadow-glow">{initials(user.name)}</span>
            <h2 className="mt-4 text-xl">{user.name}</h2>
            <div className="mt-2 flex flex-wrap justify-center gap-2"><RoleBadge role={user.role} />{me && <UserStatusBadge status={me.status} />}</div>
          </div>
          <dl className="mt-6 divide-y divide-white/5 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3"><dt>{k}</dt><dd className="break-all text-right text-ink">{v}</dd></div>
            ))}
          </dl>
        </Card>

        <div className="space-y-6">
          <Panel title="DISPLAY NAME" icon={User}>
            <form onSubmit={saveName} noValidate className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <Input className="flex-1" label="Full name" icon={User} value={name} onChange={(e) => setName(e.target.value)} error={nameError} />
              <Button type="submit" icon={Save} className="sm:mt-7">SAVE</Button>
            </form>
          </Panel>

          <Panel title="CHANGE PASSWORD" icon={KeyRound}>
            <form onSubmit={savePassword} noValidate className="space-y-5">
              <FormAlert>{pwFormError}</FormAlert>
              <PasswordInput label="Current password" autoComplete="current-password" value={pw.current}
                onChange={(e) => setPw((s) => ({ ...s, current: e.target.value }))} error={pwErrors.current} />
              <div className="grid gap-5 sm:grid-cols-2">
                <PasswordInput label="New password" autoComplete="new-password" value={pw.next}
                  onChange={(e) => setPw((s) => ({ ...s, next: e.target.value }))} error={pwErrors.next} />
                <PasswordInput label="Confirm new password" autoComplete="new-password" value={pw.confirm}
                  onChange={(e) => setPw((s) => ({ ...s, confirm: e.target.value }))} error={pwErrors.confirm} />
              </div>
              <PasswordStrength password={pw.next} />
              <Button type="submit">UPDATE PASSWORD</Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
