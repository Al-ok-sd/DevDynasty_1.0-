import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, RefreshCw, ShieldOff, ShieldCheck } from 'lucide-react';
import { Button, Modal } from '../ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { getRoomQr, generateRoomQr, setRoomQrStatus } from '../../api/admin.js';

export default function RoomQRModal({ room, onClose }) {
  const wrap = useRef(null);
  const { addToast } = useApp();
  const [qr, setQr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setQr(null);
    setError('');
    if (!room) return undefined;

    setLoading(true);
    getRoomQr(room.id)
      .then((response) => { if (active) setQr(response.data.qr); })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.code !== 'QR_NOT_GENERATED') setError(requestError.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [room]);

  const perform = async (action, successMessage) => {
    setBusy(true);
    setError('');
    try {
      const response = await action();
      setQr(response.data.qr);
      addToast({ title: 'Door QR updated', message: successMessage, tone: 'success' });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    const canvas = wrap.current?.querySelector('canvas');
    if (!canvas || !room) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${room.roomId || room.id}-door-qr.png`;
    link.click();
  };

  const copy = async () => {
    if (!qr?.destinationUrl) return;
    try {
      await navigator.clipboard.writeText(qr.destinationUrl);
      addToast({ title: 'Link copied', message: 'The protected door QR URL was copied.', tone: 'success' });
    } catch {
      addToast({ title: 'Copy failed', message: 'Copy the link manually.', tone: 'warning' });
    }
  };

  const regenerate = () => {
    if (!window.confirm('Regenerate this door QR? The existing printed QR will stop working and must be replaced.')) return;
    perform(() => generateRoomQr(room.id, true), 'The previous printed QR is now invalid. Print and replace it.');
  };

  return (
    <Modal open={!!room} onClose={onClose} label="Door QR code" width="max-w-xl">
      {room && (
        <div className="text-center">
          <h2 className="text-xl sm:text-2xl">DOOR QR // {room.roomId || room.id}</h2>
          <p className="mt-1 text-sm">{room.name}</p>
          {loading && <p className="mt-6 text-sm">Loading QR status...</p>}
          {!loading && !qr && !error && (
            <div className="mt-5">
              <p className="text-sm">This room does not have a door QR yet.</p>
              <Button className="mt-4" disabled={busy} onClick={() => perform(() => generateRoomQr(room.id), 'A secure room QR has been generated.')}>
                {busy ? 'GENERATING...' : 'GENERATE DOOR QR'}
              </Button>
            </div>
          )}
          {error && <p role="alert" className="mt-5 rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm text-ink">{error}</p>}
          {qr && (
            <>
              <div ref={wrap} className="mx-auto mt-5 w-fit rounded-md bg-[#F5F5F5] p-4 shadow-glow">
                <QRCodeCanvas value={qr.destinationUrl} size={220} level="M" fgColor="#08090C" bgColor="#F5F5F5" />
              </div>
              <p className={`mt-3 text-xs ${qr.active ? 'text-ok' : 'text-warn'}`}>{qr.active ? 'ACTIVE' : 'DEACTIVATED'}</p>
              <p className="mt-2 break-all text-xs">{qr.destinationUrl}</p>
              <p className="mt-3 text-xs">This QR contains an opaque, revocable room token. Check-in still requires a signed-in user with an eligible booking.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Button icon={Download} onClick={download}>DOWNLOAD PNG</Button>
                <Button variant="secondary" icon={Copy} onClick={copy}>COPY URL</Button>
                <Button variant="secondary" icon={qr.active ? ShieldOff : ShieldCheck} disabled={busy}
                  onClick={() => perform(() => setRoomQrStatus(room.id, !qr.active), qr.active ? 'Scans of this QR will be refused.' : 'This QR is active again.')}>
                  {qr.active ? 'DEACTIVATE' : 'ACTIVATE'}
                </Button>
                <Button variant="secondary" icon={RefreshCw} disabled={busy} onClick={regenerate}>REGENERATE</Button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
