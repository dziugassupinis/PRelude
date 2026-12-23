/** Hands things over for pasting. False when the browser refuses. */
export async function copyText(text: string): Promise<boolean> { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
export async function copyPicture(canvas: HTMLCanvasElement): Promise<boolean> {
  try {
    // Handing over the promise keeps the copy tied to the click, which Safari insists on.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png')) })]);
    return true;
  } catch { return false; }
}
