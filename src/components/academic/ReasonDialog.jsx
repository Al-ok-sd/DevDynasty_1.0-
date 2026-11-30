import { useEffect, useState } from 'react';
import { Button, Modal, Textarea } from '../ui/index.js';
import FormAlert from '../auth/FormAlert.jsx';

// Confirmation dialog that REQUIRES a reason (optionally with extra details).
export default function ReasonDialog({ open, title, message, confirmLabel = 'CONFIRM', withDetails = false, error, onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) { setReason(''); setDetails(''); setTouched(false); setSaving(false); }
  }, [open]);
  const invalid = reason.trim().length < 3;
  const confirm = async () => {
    setTouched(true);
    if (invalid || saving) return;
    setSaving(true);
    try {
      await onConfirm({ reason: reason.trim(), details: details.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label={title}>
      <h2 className="text-xl sm:text-2xl">{title}</h2>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <div className="mt-5 space-y-4">
        <Textarea label="Reason (required)" maxLength={160} value={reason} onChange={(e) => setReason(e.target.value)}
          error={touched && invalid ? 'Enter a reason (min 3 characters).' : undefined} />
        {withDetails && <Textarea label="Additional details (optional)" maxLength={300} value={details} onChange={(e) => setDetails(e.target.value)} />}
        <FormAlert>{error}</FormAlert>
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
        <Button className="flex-1" onClick={confirm} disabled={saving}>{saving ? 'SAVING...' : confirmLabel}</Button>
        <Button className="flex-1" variant="secondary" onClick={onClose} disabled={saving}>BACK</Button>
      </div>
    </Modal>
  );
}
