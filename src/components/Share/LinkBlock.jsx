import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Button } from '../UI/Button';

// One link of a share, with Copy, a QR code and Save QR. Each share has two:
// the No frills link (/?read=) and the App link (/?share=).
export function LinkBlock({ label, hint, url, highlighted, onSaveQr }) {
  const canvasRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (url && canvasRef.current) {
      Promise.resolve(QRCode.toCanvas(canvasRef.current, url, { width: 180, margin: 2 })).catch(() => {});
    }
  }, [url]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — the URL can still be selected and copied by hand
    }
  }

  return (
    <div className={`rounded-lg p-3 ${highlighted
      ? 'border-2 border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20'
      : 'border border-gray-200 dark:border-gray-700'}`}>
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{label}</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">{hint}</p>
      <div className="flex gap-2">
        <input readOnly value={url} aria-label={label}
          className="flex-1 min-w-0 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm" />
        <Button variant="secondary" onClick={handleCopy}>{copied ? 'Copied!' : 'Copy'}</Button>
      </div>
      <div className="flex flex-col items-center gap-2 mt-2">
        <canvas ref={canvasRef} className="rounded-lg border border-gray-200 dark:border-gray-700" />
        <Button variant="secondary" onClick={() => onSaveQr(canvasRef)}>Save QR</Button>
      </div>
    </div>
  );
}

export const NO_FRILLS_HINT = 'For your audience: tap and read, nothing to install';
export const APP_HINT = 'For musicians: opens in the app so they can keep the songs';
