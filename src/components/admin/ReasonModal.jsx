import { useEffect, useState } from 'react';
import { Button, Modal } from '../ui/index.js';

// Confirmation dialog with an optional reason shown to the affected user.
export default function ReasonModal({ open, title, message, confirmLabel = 'CONFIRM', placeholder = 'Reason (optional)', onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} label={title}>
      <h2 className="text-xl sm:text-2xl">{title}</h2>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <label className="hud-label mb-2 mt-5 block" htmlFor="reason-field">Reason</label>
      <textarea
        id="reason-field"
        rows={3}
        maxLength={160}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-md border border-line bg-panel px-3.5 py-2.5 text-sm text-ink placeholder:text-mute/60 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson"
      />
      <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
        <Button className="flex-1" onClick={() => onConfirm(reason.trim())}>{confirmLabel}</Button>
        <Button className="flex-1" variant="secondary" onClick={onClose}>BACK</Button>
      </div>
    </Modal>
  );
}
