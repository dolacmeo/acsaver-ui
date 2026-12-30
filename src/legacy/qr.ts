import { makeQrDataUrl } from './util';

export function fillQrCodes(root: ParentNode | null | undefined, text: string): void {
  if (!root || !text) return;
  const dataUrl = makeQrDataUrl(text);
  if (!dataUrl) return;
  root.querySelectorAll<HTMLImageElement>('img[data-qr]').forEach((img) => {
    img.src = dataUrl;
    img.dataset.qrDone = '1';
  });
}
