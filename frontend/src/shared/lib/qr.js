import QRCode from 'qrcode';

// A product sticker opens <this site>/p/<code>; Google Lens / any camera app can read it.
export const qrUrl = (code) => `${window.location.origin}/p/${code}`;

/** The sticker code inside whatever a scanner read: our /p/<code> link, or a code typed by hand. */
export function codeFromScan(text) {
  const raw = String(text || '').trim();
  const fromLink = raw.match(/\/p\/([0-9A-Za-z-]+)/);
  const code = (fromLink ? fromLink[1] : raw).toUpperCase().replace(/[^0-9A-Z]/g, '');
  return code.length >= 6 && code.length <= 16 ? code : null;
}

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Opens a print-ready sheet of stickers (50 × 62 mm each): QR, "Scan for service" and the code printed under it so an
 * engineer can type it if the QR is scratched. The window is opened before any await so popup blockers allow it.
 */
export async function printStickers(codes, { brand = 'Service', title = 'QR stickers' } = {}) {
  const win = window.open('', '_blank');
  if (!win) throw new Error('Allow pop-ups for this site to print stickers');
  win.document.write('<p style="font-family:sans-serif;padding:24px">Preparing stickers…</p>');
  const images = await Promise.all(codes.map((c) => QRCode.toDataURL(qrUrl(c), { margin: 1, width: 360, errorCorrectionLevel: 'M' })));
  const cells = codes.map((c, i) => `
    <div class="s">
      <p class="b">${escapeHtml(brand)}</p>
      <img src="${images[i]}" alt="" />
      <p class="t">Scan for service</p>
      <p class="c">${c.slice(0, 4)} ${c.slice(4)}</p>
    </div>`).join('');
  win.document.open();
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>
      @page { size: A4; margin: 8mm; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #0b1324; }
      .g { display: grid; grid-template-columns: repeat(auto-fill, 50mm); gap: 4mm; justify-content: center; }
      .s { width: 50mm; height: 62mm; border: 0.3mm dashed #b8c2d6; border-radius: 3mm; padding: 2.5mm; text-align: center; break-inside: avoid; }
      .s img { width: 40mm; height: 40mm; display: block; margin: 1mm auto; }
      .b { margin: 0; font-size: 9pt; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #1456d8; }
      .t { margin: 0; font-size: 8pt; font-weight: 700; }
      .c { margin: 0.5mm 0 0; font: 700 9pt ui-monospace, Menlo, Consolas, monospace; letter-spacing: 0.12em; }
    </style></head><body><div class="g">${cells}</div>
    <script>window.onload = () => setTimeout(() => window.print(), 300);<\/script></body></html>`);
  win.document.close();
}
