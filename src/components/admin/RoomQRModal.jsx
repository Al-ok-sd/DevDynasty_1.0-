import { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download } from 'lucide-react';
import { Button, Modal } from '../ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { roomQrUrl } from '../../utils/checkin.js';

// The fixed QR code to print and place on a room's door.
export default function RoomQRModal({ room, onClose }) {
  const wrap = useRef(null);
  const { addToast } = useApp();
  const url = room ? roomQrUrl(room.id) : '';

  const download = () => {
    const canvas = wrap.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${room.id}-door-qr.png`;
    a.click();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      addToast({ title: 'Link copied', message: url, tone: 'success' });
    } catch {
      addToast({ title: 'Copy failed', message: 'Copy the link manually.', tone: 'warning' });
    }
  };

  return (
    <Modal open={!!room} onClose={onClose} label="Door QR code">
      {room && (
        <div className="text-center">
          <h2 className="text-xl sm:text-2xl">DOOR QR // {room.id}</h2>
          <p className="mt-1 text-sm">{room.name}</p>
          <div ref={wrap} className="mx-auto mt-5 w-fit rounded-md bg-[#F5F5F5] p-4 shadow-glow">
            <QRCodeCanvas value={url} size={220} level="M" fgColor="#08090C" bgColor="#F5F5F5" />
          </div>
          <p className="mt-3 break-all text-xs">{url}</p>
          <p className="mt-3 text-xs">Print this and fix it to the door. It never changes, so students check in by scanning it and entering their booking ID.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button icon={Download} onClick={download}>DOWNLOAD PNG</Button>
            <Button variant="secondary" icon={Copy} onClick={copy}>COPY LINK</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
