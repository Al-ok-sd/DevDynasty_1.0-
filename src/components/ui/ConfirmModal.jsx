import Modal from './Modal.jsx';
import Button from './Button.jsx';

export default function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel = 'CONFIRM', cancelLabel = 'CANCEL', children }) {
  return (
    <Modal open={open} onClose={onClose} label={title}>
      <h2 className="text-xl sm:text-2xl">{title}</h2>
      {message && <p className="mt-2 text-sm">{message}</p>}
      {children}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
        <Button className="flex-1" onClick={onConfirm}>{confirmLabel}</Button>
        <Button className="flex-1" variant="secondary" onClick={onClose}>{cancelLabel}</Button>
      </div>
    </Modal>
  );
}
