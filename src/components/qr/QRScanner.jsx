import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import jsQR from 'jsqr';
import { Camera, CameraOff } from 'lucide-react';
import { Button, HudCorners } from '../ui/index.js';

// Live camera QR scanner. Calls onResult(text) once with the decoded QR contents.
// The camera needs HTTPS (or localhost) and the user's permission.
export default function QRScanner({ onResult }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const [state, setState] = useState('idle'); // idle | starting | scanning | error
  const [error, setError] = useState('');

  const release = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stop = useCallback(() => {
    release();
    setState('idle');
  }, [release]);

  useEffect(() => release, [release]);

  const tick = () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth) {
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(v, 0, 0);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code?.data) {
        stop();
        onResult(code.data);
        return;
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  };

  const start = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is not available here. It needs HTTPS (or localhost) and a supported browser. Use the room code instead.');
      setState('error');
      return;
    }
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      streamRef.current = stream;
      const v = videoRef.current;
      v.srcObject = stream;
      v.setAttribute('playsinline', 'true');
      await v.play();
      setState('scanning');
      tick();
    } catch (e) {
      release();
      setError(
        e?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings, or use the room code instead.'
          : 'Could not start the camera. Use the room code instead.'
      );
      setState('error');
    }
  };

  const live = state === 'scanning' || state === 'starting';

  return (
    <div>
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg border border-crimson/50 bg-void shadow-glow">
        <video ref={videoRef} muted playsInline className={`h-full w-full object-cover ${live ? '' : 'hidden'}`} />
        <canvas ref={canvasRef} className="hidden" />
        {!live && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            {state === 'error' ? <CameraOff size={42} className="text-crimson" /> : <Camera size={42} className="text-mute" />}
            <p className="text-sm">{state === 'error' ? error : 'Point your camera at the QR code on the room door.'}</p>
          </div>
        )}
        <HudCorners size={22} />
        {state === 'scanning' && (
          <motion.span
            className="absolute inset-x-6 h-0.5 bg-crimson shadow-[0_0_14px_3px_rgba(230,57,70,0.8)]"
            initial={{ top: '12%' }}
            animate={{ top: ['12%', '88%', '12%'] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
          />
        )}
      </div>
      <div className="mt-4 flex justify-center">
        {live ? (
          <Button variant="secondary" onClick={stop}>STOP CAMERA</Button>
        ) : (
          <Button icon={Camera} onClick={start}>{state === 'error' ? 'TRY CAMERA AGAIN' : 'START CAMERA SCAN'}</Button>
        )}
      </div>
    </div>
  );
}
