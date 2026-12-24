const ZIP_FILENAME = 'bikash-ultimate-research-toolkit-v1.0.0.zip';
export const STATIC_ZIP_PATH = '/bikash-ultimate-research-toolkit-v1.0.0.zip';
export const API_ZIP_PATH = '/api/download-extension-zip';
export const EXTENSION_ZIP_FILENAME = ZIP_FILENAME;

export interface ZipDownloadProgress {
  loaded: number;
  total: number;
  percent: number;
}

const ZIP_CANDIDATE_URLS = [API_ZIP_PATH, '/api/extension-zip', STATIC_ZIP_PATH];
const MIN_VALID_ZIP_BYTES = 500_000;

function isValidZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= MIN_VALID_ZIP_BYTES &&
    bytes[0] === 0x50 && // 'P'
    bytes[1] === 0x4b && // 'K'
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08)
  );
}

async function fetchVerifiedZip(
  url: string,
  onProgress?: (p: ZipDownloadProgress) => void
): Promise<Uint8Array> {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/zip, application/octet-stream' },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error('Server returned an HTML auth/cookie page instead of the ZIP file.');
  }

  const totalHeader = Number(res.headers.get('x-zip-size') || res.headers.get('content-length') || 0);
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;

  let bytes: Uint8Array;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.({
          loaded,
          total,
          percent: total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0,
        });
      }
    }
    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    const ab = await res.arrayBuffer();
    bytes = new Uint8Array(ab);
  }

  if (!isValidZipBytes(bytes)) {
    throw new Error(
      `Invalid ZIP payload (${Math.round(bytes.byteLength / 1024)} KB received). Please retry from inside the app.`
    );
  }

  onProgress?.({ loaded: bytes.byteLength, total: bytes.byteLength, percent: 100 });
  return bytes;
}

export async function downloadExtensionZipNow(
  onProgress?: (p: ZipDownloadProgress) => void
): Promise<{ sizeBytes: number }> {
  let lastErr: unknown = null;

  for (const url of ZIP_CANDIDATE_URLS) {
    try {
      const bytes = await fetchVerifiedZip(url, onProgress);
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const blobUrl = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = ZIP_FILENAME;
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60_000);

      return { sizeBytes: bytes.byteLength };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Could not download the extension ZIP file.');
}
