import { useState } from 'react';
import Modal from './Modal.jsx';
import Button from './Button.jsx';

export default function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel = 'CONFIRM', cancelLabel = 'CANCEL', children }) {
  const [saving, setSaving] = useState(false);
  const confirm = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label={title}>
      <h2 className="text-xl sm:text-2xl">{title}</h2>
      {message && <p className="mt-2 text-sm">{message}</p>}
      {children}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
        <Button className="flex-1" onClick={confirm} disabled={saving}>{saving ? 'SAVING...' : confirmLabel}</Button>
        <Button className="flex-1" variant="secondary" onClick={onClose} disabled={saving}>{cancelLabel}</Button>
      </div>
    </Modal>
  );
}
