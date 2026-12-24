/**
 * Standards-Compliant 2FA Secret Key Analyzer & TOTP/HOTP Generator (Chrome Extension Engine)
 * Follows RFC 4648 (Base32), RFC 4226 (HOTP), and RFC 6238 (TOTP) using Web Crypto API.
 * STRICT PRIVACY: Volatile browser memory only. Zero storage, zero logging, zero external calls.
 * © 2026 Bikash Ahammed.
 */

export const DEMO_TEST_OTP_URI =
  'otpauth://totp/AdvanceToolkit%20Demo:security-test%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=AdvanceToolkit%20Demo&algorithm=SHA1&digits=6&period=30';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function normalizeBase32Secret(rawSecret) {
  return String(rawSecret || '').replace(/[\s\-_]+/g, '').replace(/=+$/g, '').toUpperCase();
}

export function decodeBase32(rawInput) {
  const cleanedWhitespace = String(rawInput || '').replace(/[\s\-]+/g, '').toUpperCase();
  if (!cleanedWhitespace) {
    throw new Error('Secret key is empty. Paste a Base32 secret key or otpauth:// URI.');
  }

  const padMatch = cleanedWhitespace.match(/=+$/);
  const padLen = padMatch ? padMatch[0].length : 0;
  const body = padLen ? cleanedWhitespace.slice(0, -padLen) : cleanedWhitespace;

  if (!body) {
    throw new Error('Secret key contains only padding characters.');
  }
  if (body.includes('=')) {
    throw new Error('Invalid Base32 padding: "=" characters are only allowed at the end.');
  }

  for (let i = 0; i < body.length; i++) {
    if (BASE32_ALPHABET.indexOf(body[i]) === -1) {
      throw new Error(
        `Invalid Base32 character "${body[i]}" at position ${i + 1}. Valid Base32 keys use A-Z and 2-7 only.`
      );
    }
  }

  let buffer = 0;
  let bitsLeft = 0;
  const out = [];

  for (let i = 0; i < body.length; i++) {
    const val = BASE32_ALPHABET.indexOf(body[i]);
    buffer = (buffer << 5) | val;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bitsLeft -= 8;
      out.push((buffer >>> bitsLeft) & 0xff);
    }
  }

  if (out.length === 0) {
    throw new Error('Base32 secret is too short to contain at least 1 byte of key material.');
  }

  return {
    normalizedSecret: body,
    bytes: new Uint8Array(out),
  };
}

export function classifyKeyStrength(byteLen) {
  const bits = byteLen * 8;
  if (bits >= 160) return 'Strong (160+ bits)';
  if (bits >= 128) return 'Standard (128+ bits)';
  return 'Short (< 128 bits)';
}

export function parse2faInput(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    throw new Error('Enter a 2FA Base32 secret key or an "otpauth://" setup URI.');
  }

  const warnings = [];

  if (/^otpauth:\/\//i.test(trimmed)) {
    let urlObj;
    try {
      urlObj = new URL(trimmed.replace(/^otpauth:\/\//i, 'https://'));
    } catch {
      throw new Error('Malformed otpauth:// URI format. Verify syntax and special characters.');
    }

    const hostType = urlObj.hostname.toUpperCase();
    if (hostType !== 'TOTP' && hostType !== 'HOTP') {
      throw new Error(
        `Unsupported OTP authentication type "${urlObj.hostname}". Expected "totp" or "hotp".`
      );
    }
    const type = hostType;

    const rawLabel = decodeURIComponent(urlObj.pathname.replace(/^\/+/, ''));
    let labelIssuer = '';
    let accountName = rawLabel || 'user@example.com';
    const colonIdx = rawLabel.indexOf(':');
    if (colonIdx !== -1) {
      labelIssuer = rawLabel.slice(0, colonIdx).trim();
      accountName = rawLabel.slice(colonIdx + 1).trim() || 'user@example.com';
    }

    const secretParam = urlObj.searchParams.get('secret') || '';
    if (!secretParam) {
      throw new Error('Missing required "secret" parameter in otpauth:// URI.');
    }
    const { normalizedSecret, bytes } = decodeBase32(secretParam);

    const queryIssuer = (urlObj.searchParams.get('issuer') || '').trim();
    const issuer = queryIssuer || labelIssuer || 'Custom Service';
    if (queryIssuer && labelIssuer && queryIssuer.toLowerCase() !== labelIssuer.toLowerCase()) {
      warnings.push(
        `URI label issuer ("${labelIssuer}") differs from issuer parameter ("${queryIssuer}"). Using "${queryIssuer}".`
      );
    }

    const algoRaw = (urlObj.searchParams.get('algorithm') || 'SHA1').toUpperCase().replace(/-/g, '');
    if (algoRaw !== 'SHA1' && algoRaw !== 'SHA256' && algoRaw !== 'SHA512') {
      throw new Error(
        `Unsupported hashing algorithm "${algoRaw}". Supported algorithms: SHA1, SHA256, SHA512.`
      );
    }

    const digitsRaw = urlObj.searchParams.get('digits');
    let digits = 6;
    if (digitsRaw !== null) {
      const parsedDigits = Number(digitsRaw);
      if (parsedDigits !== 6 && parsedDigits !== 8) {
        throw new Error(`Invalid digit length "${digitsRaw}". Supported OTP lengths are 6 or 8 digits.`);
      }
      digits = parsedDigits;
    }

    const periodRaw = urlObj.searchParams.get('period');
    let period = 30;
    if (periodRaw !== null) {
      const p = Number(periodRaw);
      if (!Number.isInteger(p) || p < 5 || p > 300) {
        throw new Error(`Invalid TOTP interval "${periodRaw}". Interval must be between 5 and 300 seconds.`);
      }
      period = p;
    }

    const counterRaw = urlObj.searchParams.get('counter');
    let counter = 0;
    if (counterRaw !== null) {
      const c = Number(counterRaw);
      if (!Number.isInteger(c) || c < 0) {
        throw new Error(`Invalid HOTP counter "${counterRaw}". Counter must be a non-negative integer.`);
      }
      counter = c;
    } else if (type === 'HOTP') {
      warnings.push('HOTP URI did not specify a counter parameter; defaulting counter to 0.');
    }

    if (bytes.length < 16) {
      warnings.push(`Key length is ${bytes.length * 8} bits (< 128 bits). Standard RFC 6238 recommends 160 bits.`);
    }

    return {
      inputKind: 'uri',
      secret: normalizedSecret,
      secretBytesLength: bytes.length,
      keyStrengthLabel: classifyKeyStrength(bytes.length),
      type,
      accountName,
      issuer,
      algorithm: algoRaw,
      digits,
      period,
      counter,
      warnings,
    };
  }

  const { normalizedSecret, bytes } = decodeBase32(trimmed);
  if (bytes.length < 16) {
    warnings.push(`Key length is ${bytes.length * 8} bits (< 128 bits). Standard RFC 6238 recommends 160 bits.`);
  }

  return {
    inputKind: 'base32',
    secret: normalizedSecret,
    secretBytesLength: bytes.length,
    keyStrengthLabel: classifyKeyStrength(bytes.length),
    type: 'TOTP',
    accountName: 'account@example.com',
    issuer: 'AdvanceToolkit',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    counter: 0,
    warnings,
  };
}

export function buildOtpAuthUri(config) {
  const cleanSecret = normalizeBase32Secret(config.secret);
  const safeIssuer = String(config.issuer || '').trim() || 'Service';
  const safeAccount = String(config.accountName || '').trim() || 'user@example.com';
  const label = `${encodeURIComponent(safeIssuer)}:${encodeURIComponent(safeAccount)}`;
  const typeSeg = String(config.type || 'TOTP').toLowerCase();
  const params = new URLSearchParams();
  params.set('secret', cleanSecret);
  params.set('issuer', safeIssuer);
  params.set('algorithm', config.algorithm || 'SHA1');
  params.set('digits', String(config.digits || 6));
  if (config.type === 'TOTP') {
    params.set('period', String(config.period || 30));
  } else {
    params.set('counter', String(config.counter || 0));
  }
  return `otpauth://${typeSeg}/${label}?${params.toString()}`;
}

export async function generateOtpCode(params) {
  const { bytes } = decodeBase32(params.secret);
  const safePeriod = Math.max(5, Math.min(300, Math.floor(params.period || 30)));
  const nowSec = Math.floor((params.timestampMs ?? Date.now()) / 1000);
  const counterValue =
    params.type === 'TOTP' ? Math.floor(nowSec / safePeriod) : Math.max(0, Math.floor(params.counter || 0));
  const remainingSeconds =
    params.type === 'TOTP' ? safePeriod - (nowSec % safePeriod) : safePeriod;

  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  const high = Math.floor(counterValue / 0x100000000);
  const low = counterValue >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const hashName =
    params.algorithm === 'SHA256'
      ? 'SHA-256'
      : params.algorithm === 'SHA512'
        ? 'SHA-512'
        : 'SHA-1';

  const keyCopy = new Uint8Array(bytes.length);
  keyCopy.set(bytes);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyCopy.buffer,
    { name: 'HMAC', hash: { name: hashName } },
    false,
    ['sign']
  );

  const hmacSig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = hmacSig[hmacSig.length - 1] & 0x0f;
  const binary =
    ((hmacSig[offset] & 0x7f) << 24) |
    ((hmacSig[offset + 1] & 0xff) << 16) |
    ((hmacSig[offset + 2] & 0xff) << 8) |
    (hmacSig[offset + 3] & 0xff);

  const mod = Math.pow(10, params.digits || 6);
  const code = String(binary % mod).padStart(params.digits || 6, '0');

  return {
    code,
    timeStepCounter: counterValue,
    remainingSeconds,
    period: safePeriod,
  };
}
