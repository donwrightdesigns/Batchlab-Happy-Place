/**
 * Reliable client-side media & ZIP download helpers.
 * Uses a DOM-attached <a download> click instead of detached synthetic events,
 * and decodes data: URLs directly without fetch() so CSP / revoked blob URLs
 * cannot silently break exports.
 */

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL');
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mimeType = mimeMatch?.[1] || 'application/octet-stream';
  const isBase64 = /;base64/i.test(header);

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mimeType });
  }

  const binary = atob(body);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function resolveMediaBlob(source?: string | null): Promise<Blob | null> {
  if (!source) return null;
  if (source.startsWith('data:')) {
    try {
      return dataUrlToBlob(source);
    } catch {
      // Fall through to fetch
    }
  }
  try {
    const res = await fetch(source);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

export function extensionFromMime(mimeType: string, fallbackExt: string): string {
  const clean = (mimeType || '').toLowerCase().split(';')[0].trim();
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/avif': '.avif',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov'
  };
  if (map[clean]) return map[clean];
  return fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.position = 'fixed';
  anchor.style.left = '-9999px';
  anchor.style.top = '-9999px';
  anchor.style.opacity = '0';

  document.body.appendChild(anchor);
  anchor.click();

  setTimeout(() => {
    try {
      document.body.removeChild(anchor);
    } catch {
      // Ignore if already removed
    }
    URL.revokeObjectURL(url);
  }, 60000);
}
