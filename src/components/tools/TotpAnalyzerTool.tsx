import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Copy,
  Check,
  Download,
  Eraser,
  FlaskConical,
  Eye,
  EyeOff,
  QrCode,
  Clock,
  Sliders,
  ExternalLink,
  RefreshCw,
  Shuffle,
  BookmarkPlus,
  Trash2,
  Upload,
  Shield,
} from 'lucide-react';
import {
  buildOtpAuthUri,
  DEMO_TEST_OTP_URI,
  generateOtpCode,
  OtpAlgorithm,
  OtpAuthType,
  parse2faInput,
  Parsed2faConfig,
} from '../../lib/totpAnalyzer';
import { renderQrToCanvas } from '../../lib/qrEncoder';

interface TotpAnalyzerToolProps {
  onNotify: (msg: string) => void;
  onRecordRun?: (summary: string) => Promise<void>;
  guardRun?: <T>(fn: () => Promise<T>) => Promise<T>;
}

interface LocalVaultEntry {
  id: string;
  issuer: string;
  accountName: string;
  secret: string;
  type: OtpAuthType;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
  period: number;
  counter: number;
  savedAt: string;
}

const AUTHOR_COPYRIGHT_URL = 'https://www.linkedin.com/in/bikash-ahammed-b351b7443';
const VAULT_STORAGE_KEY = 'tk_totp_local_vault_v1';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const TEST_PRESETS: Array<{ label: string; uri: string }> = [
  { label: 'GitHub (Demo)', uri: 'otpauth://totp/GitHub:dev-demo@example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA1&digits=6&period=30' },
  { label: 'Google (Demo)', uri: 'otpauth://totp/Google:research@example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Google&algorithm=SHA1&digits=6&period=30' },
  { label: 'Cloudflare (Demo)', uri: 'otpauth://totp/Cloudflare:ops@example.com?secret=MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U&issuer=Cloudflare&algorithm=SHA256&digits=6&period=30' },
  { label: 'AWS (8-Digit Demo)', uri: 'otpauth://totp/AWS:admin-test@example.com?secret=KRUGS4ZANFZSAYJAON2XEZJO&issuer=AWS&algorithm=SHA1&digits=8&period=30' },
];

function generateRandomBase32(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function cleanMessy2faInput(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const uriMatch = s.match(/otpauth:\/\/[^\s"'<>]+/i);
  if (uriMatch) return uriMatch[0].trim();
  // Strip common labels, spaces, hyphens, and non-Base32 noise
  const stripped = s
    .replace(/^(?:secret|key|2fa|totp|code)\s*[:=]\s*/i, '')
    .replace(/[\s\-_]+/g, '')
    .toUpperCase();
  const b32Only = stripped.replace(/[^A-Z2-7=]/g, '');
  return b32Only.length >= 8 ? b32Only : s;
}

function loadLocalVault(): LocalVaultEntry[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.secret === 'string' && x.id) : [];
  } catch {
    return [];
  }
}

function persistLocalVault(entries: LocalVaultEntry[]) {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota issues
  }
}

export function TotpAnalyzerTool({ onNotify, onRecordRun, guardRun }: TotpAnalyzerToolProps) {
  const [rawInput, setRawInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [parsed, setParsed] = useState<Parsed2faConfig | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Editable configuration state (derived after Analyze Key)
  const [authType, setAuthType] = useState<OtpAuthType>('TOTP');
  const [issuer, setIssuer] = useState('');
  const [accountName, setAccountName] = useState('');
  const [algorithm, setAlgorithm] = useState<OtpAlgorithm>('SHA1');
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period, setPeriod] = useState<number>(30);
  const [periodDraft, setPeriodDraft] = useState<string>('30');
  const [counter, setCounter] = useState<number>(0);

  // Volatile live OTP & drift window state
  const [otpCode, setOtpCode] = useState('');
  const [prevOtpCode, setPrevOtpCode] = useState('');
  const [nextOtpCode, setNextOtpCode] = useState('');
  const [remainingSec, setRemainingSec] = useState(30);
  const [timeStepCounter, setTimeStepCounter] = useState(0);
  const [revealSecret, setRevealSecret] = useState(false);
  const [autoCopyOnAnalyze, setAutoCopyOnAnalyze] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [qrError, setQrError] = useState('');

  // Optional browser-local multi-account vault
  const [vault, setVault] = useState<LocalVaultEntry[]>(() => loadLocalVault());
  const [vaultCodes, setVaultCodes] = useState<Record<string, string>>({});

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vaultFileRef = useRef<HTMLInputElement | null>(null);

  const setupUri = useMemo(() => {
    if (!parsed) return '';
    return buildOtpAuthUri({
      type: authType,
      issuer,
      accountName,
      secret: parsed.secret,
      algorithm,
      digits,
      period,
      counter,
    });
  }, [parsed, authType, issuer, accountName, algorithm, digits, period, counter]);

  const clearCanvas = useCallback(() => {
    const canvas = qrCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const handleClearAll = useCallback(() => {
    setRawInput('');
    setErrorMsg('');
    setParsed(null);
    setIsDemoMode(false);
    setAuthType('TOTP');
    setIssuer('');
    setAccountName('');
    setAlgorithm('SHA1');
    setDigits(6);
    setPeriod(30);
    setPeriodDraft('30');
    setCounter(0);
    setOtpCode('');
    setPrevOtpCode('');
    setNextOtpCode('');
    setRemainingSec(30);
    setTimeStepCounter(0);
    setRevealSecret(false);
    setCopiedField(null);
    setQrError('');
    clearCanvas();
    onNotify('Cleared all sensitive keys, QR code, and OTP output from memory.');
  }, [clearCanvas, onNotify]);

  const executeAnalyze = useCallback(
    async (inputValue: string, demoFlag = false) => {
      const runCore = async () => {
        setErrorMsg('');
        setQrError('');
        try {
          const cleaned = cleanMessy2faInput(inputValue);
          const cfg = parse2faInput(cleaned);
          setParsed(cfg);
          setIsDemoMode(demoFlag);
          setAuthType(cfg.type);
          setIssuer(cfg.issuer);
          setAccountName(cfg.accountName);
          setAlgorithm(cfg.algorithm);
          setDigits(cfg.digits);
          setPeriod(cfg.period);
          setPeriodDraft(String(cfg.period));
          setCounter(cfg.counter);
          setRevealSecret(false);

          const nowMs = Date.now();
          const generated = await generateOtpCode({
            secret: cfg.secret,
            type: cfg.type,
            algorithm: cfg.algorithm,
            digits: cfg.digits,
            period: cfg.period,
            counter: cfg.counter,
            timestampMs: nowMs,
          });
          setOtpCode(generated.code);
          setRemainingSec(generated.remainingSeconds);
          setTimeStepCounter(generated.timeStepCounter);

          if (cfg.type === 'TOTP') {
            const [prevRes, nextRes] = await Promise.all([
              generateOtpCode({
                secret: cfg.secret,
                type: cfg.type,
                algorithm: cfg.algorithm,
                digits: cfg.digits,
                period: cfg.period,
                counter: cfg.counter,
                timestampMs: nowMs - cfg.period * 1000,
              }),
              generateOtpCode({
                secret: cfg.secret,
                type: cfg.type,
                algorithm: cfg.algorithm,
                digits: cfg.digits,
                period: cfg.period,
                counter: cfg.counter,
                timestampMs: nowMs + cfg.period * 1000,
              }),
            ]);
            setPrevOtpCode(prevRes.code);
            setNextOtpCode(nextRes.code);
          } else {
            const nextHotp = await generateOtpCode({
              secret: cfg.secret,
              type: cfg.type,
              algorithm: cfg.algorithm,
              digits: cfg.digits,
              period: cfg.period,
              counter: cfg.counter + 1,
            });
            setPrevOtpCode('');
            setNextOtpCode(nextHotp.code);
          }

          if (autoCopyOnAnalyze && generated.code) {
            try {
              await navigator.clipboard.writeText(generated.code);
              setCopiedField('OTP Code');
              window.setTimeout(() => setCopiedField((c) => (c === 'OTP Code' ? null : c)), 1600);
            } catch { /* ignore clipboard permission */ }
          }

          if (onRecordRun) {
            await onRecordRun(
              `Analyzed ${cfg.type} configuration (${cfg.algorithm}, ${cfg.digits}-digit) locally`
            );
          }
          onNotify(autoCopyOnAnalyze ? 'Secret analyzed & OTP auto-copied!' : 'Secret analyzed locally in browser memory.');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to parse 2FA key.';
          setErrorMsg(msg);
          setParsed(null);
          setOtpCode('');
          setPrevOtpCode('');
          setNextOtpCode('');
          clearCanvas();
        }
      };

      if (guardRun) {
        try {
          await guardRun(runCore);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Tool is disabled in Settings.');
        }
      } else {
        await runCore();
      }
    },
    [autoCopyOnAnalyze, clearCanvas, guardRun, onNotify, onRecordRun]
  );

  // Live TOTP countdown & auto-refresh (+ Prev/Next drift window)
  useEffect(() => {
    if (!parsed) return;
    let active = true;

    const refreshOtp = async () => {
      try {
        const nowMs = Date.now();
        const safeP = Math.max(5, Math.min(300, Math.floor(period || 30)));
        const res = await generateOtpCode({
          secret: parsed.secret,
          type: authType,
          algorithm,
          digits,
          period: safeP,
          counter,
          timestampMs: nowMs,
        });
        if (!active) return;
        setOtpCode(res.code);
        setRemainingSec(res.remainingSeconds);
        setTimeStepCounter(res.timeStepCounter);

        if (authType === 'TOTP') {
          const [prevRes, nextRes] = await Promise.all([
            generateOtpCode({ secret: parsed.secret, type: authType, algorithm, digits, period: safeP, counter, timestampMs: nowMs - safeP * 1000 }),
            generateOtpCode({ secret: parsed.secret, type: authType, algorithm, digits, period: safeP, counter, timestampMs: nowMs + safeP * 1000 }),
          ]);
          if (active) {
            setPrevOtpCode(prevRes.code);
            setNextOtpCode(nextRes.code);
          }
        } else {
          const nextHotp = await generateOtpCode({ secret: parsed.secret, type: authType, algorithm, digits, period: safeP, counter: counter + 1 });
          if (active) {
            setPrevOtpCode('');
            setNextOtpCode(nextHotp.code);
          }
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'OTP generation failed.');
      }
    };

    refreshOtp();

    if (authType !== 'TOTP') {
      return () => {
        active = false;
      };
    }

    const timer = window.setInterval(() => {
      const safeP = Math.max(5, Math.min(300, Math.floor(period || 30)));
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = safeP - (nowSec % safeP);
      const step = Math.floor(nowSec / safeP);
      setRemainingSec(rem);
      if (step !== timeStepCounter) {
        refreshOtp();
      }
    }, 250);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [parsed, authType, algorithm, digits, period, counter, timeStepCounter]);

  // Refresh live codes for saved local vault accounts
  useEffect(() => {
    if (!vault.length) {
      setVaultCodes({});
      return;
    }
    let alive = true;
    const tick = async () => {
      const map: Record<string, string> = {};
      await Promise.all(
        vault.map(async (entry) => {
          try {
            const res = await generateOtpCode({
              secret: entry.secret,
              type: entry.type,
              algorithm: entry.algorithm,
              digits: entry.digits,
              period: entry.period,
              counter: entry.counter,
            });
            map[entry.id] = res.code;
          } catch {
            map[entry.id] = '------';
          }
        })
      );
      if (alive) setVaultCodes(map);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [vault]);

  // Render local QR code onto canvas whenever setupUri updates
  useEffect(() => {
    if (!setupUri || !qrCanvasRef.current) return;
    try {
      setQrError('');
      renderQrToCanvas(qrCanvasRef.current, setupUri, 240, 3);
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Failed to render QR code.');
    }
  }, [setupUri]);

  const handleCopy = async (label: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      onNotify(`${label} copied to clipboard.`);
      window.setTimeout(() => {
        setCopiedField((cur) => (cur === label ? null : cur));
      }, 1800);
    } catch {
      onNotify('Clipboard copy failed. Please copy manually.');
    }
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !setupUri) return;
    const dataUrl = canvas.toDataURL('image/png');
    const safeName = (issuer || '2fa-setup').toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeName}-totp-qr.png`;
    a.click();
    onNotify('QR code PNG downloaded.');
  };

  const formatCode = (code: string) => {
    if (!code) return '--- ---';
    if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
    if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
    return code;
  };

  const handleGenerateRandomSecret = () => {
    const rand = generateRandomBase32(20);
    const uri = `otpauth://totp/Workspace:account@example.com?secret=${rand}&issuer=Workspace&algorithm=SHA1&digits=6&period=30`;
    setRawInput(uri);
    void executeAnalyze(uri, false);
  };

  const handleSaveToVault = () => {
    if (!parsed) return;
    const entry: LocalVaultEntry = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      issuer: issuer.trim() || '2FA Account',
      accountName: accountName.trim() || 'default',
      secret: parsed.secret,
      type: authType,
      algorithm,
      digits,
      period: safePeriod,
      counter,
      savedAt: new Date().toISOString(),
    };
    const next = [entry, ...vault.filter((x) => x.secret !== parsed.secret || x.issuer !== entry.issuer)].slice(0, 50);
    setVault(next);
    persistLocalVault(next);
    onNotify(`Saved "${entry.issuer}" to browser-local vault.`);
  };

  const handleRemoveFromVault = (id: string) => {
    const next = vault.filter((x) => x.id !== id);
    setVault(next);
    persistLocalVault(next);
    onNotify('Removed account from local vault.');
  };

  const handleExportVault = () => {
    if (!vault.length) return onNotify('Local vault is empty.');
    const blob = new Blob([JSON.stringify({ version: 1, entries: vault }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2fa-local-vault-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Exported ${vault.length} vault account(s) as JSON.`);
  };

  const handleImportVault = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedJson = JSON.parse(await file.text());
      const arr = Array.isArray(parsedJson?.entries) ? parsedJson.entries : Array.isArray(parsedJson) ? parsedJson : [];
      const valid: LocalVaultEntry[] = arr
        .filter((x: LocalVaultEntry) => x && typeof x.secret === 'string' && x.secret.length >= 8)
        .map((x: LocalVaultEntry) => ({
          id: x.id || `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          issuer: String(x.issuer || 'Imported'),
          accountName: String(x.accountName || 'account'),
          secret: String(x.secret).toUpperCase(),
          type: x.type === 'HOTP' ? 'HOTP' : 'TOTP',
          algorithm: x.algorithm === 'SHA256' || x.algorithm === 'SHA512' ? x.algorithm : 'SHA1',
          digits: Number(x.digits) === 8 ? 8 : 6,
          period: Math.max(5, Math.min(300, Number(x.period) || 30)),
          counter: Math.max(0, Number(x.counter) || 0),
          savedAt: x.savedAt || new Date().toISOString(),
        }));
      if (!valid.length) return onNotify('No valid vault entries found in JSON file.');
      const merged = [...valid, ...vault.filter((v) => !valid.some((nv) => nv.secret === v.secret))].slice(0, 50);
      setVault(merged);
      persistLocalVault(merged);
      onNotify(`Imported ${valid.length} account(s) into local vault.`);
    } catch {
      onNotify('Invalid vault JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const formattedOtp = useMemo(() => formatCode(otpCode), [otpCode]);

  const safePeriod = Math.max(5, Math.min(300, Math.floor(period || 30)));
  const progressRatio = authType === 'TOTP' ? Math.max(0, Math.min(1, remainingSec / safePeriod)) : 1;
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);
  const isExpiringSoon = authType === 'TOTP' && remainingSec <= 5;

  const maskedSecret = useMemo(() => {
    if (!parsed) return '';
    if (revealSecret) return parsed.secret;
    if (parsed.secret.length <= 8) return '•'.repeat(parsed.secret.length);
    return `${parsed.secret.slice(0, 4)}${'•'.repeat(Math.max(4, parsed.secret.length - 8))}${parsed.secret.slice(-4)}`;
  }, [parsed, revealSecret]);

  return (
    <div className="rounded-2xl bg-[#070B14] text-slate-100 border border-slate-800/90 p-5 sm:p-6 space-y-5 shadow-xl relative overflow-hidden">
      {/* Subtle Ambient Security Mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl"
      />

      {/* 1. Tool Header */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/90">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyan-500/35 flex items-center justify-center text-cyan-300 shrink-0 shadow-[0_0_20px_rgba(6,182,212,0.18)]">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              2FA Secret Key Analyzer
            </h2>
            <p className="text-xs text-slate-400">
              Standards-compliant Base32 / otpauth:// inspector, QR generator &amp; live RFC 6238 TOTP / RFC 4226 HOTP engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-lg shrink-0 self-start sm:self-center">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>100% Local Web Crypto</span>
        </div>
      </div>

      {/* 2. Input Area + 3. Action Buttons */}
      <div className="relative rounded-xl bg-slate-900/75 backdrop-blur-md border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label
            htmlFor="totp-secret-input"
            className="text-xs font-bold text-slate-200 flex items-center gap-2"
          >
            <span>Enter 2FA Secret Key or otpauth:// URI</span>
            {isDemoMode && (
              <span className="text-[11px] font-semibold text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                Test Demo Secret Active
              </span>
            )}
          </label>
          <span className="text-[11px] text-slate-400">
            Supports RFC 4648 Base32 &amp; Google Authenticator URIs
          </span>
        </div>

        <textarea
          id="totp-secret-input"
          value={rawInput}
          onChange={(e) => {
            setRawInput(e.target.value);
            if (isDemoMode) setIsDemoMode(false);
          }}
          rows={3}
          spellCheck={false}
          autoComplete="off"
          placeholder="Paste a Base32 secret (e.g. JBSWY3DPEHPK3PXP) or full otpauth://totp/... URI..."
          className="w-full rounded-xl bg-[#050811] border border-slate-700/80 px-3.5 py-2.5 text-xs font-mono text-cyan-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/25 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => executeAnalyze(rawInput, false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 shadow-[0_4px_18px_rgba(34,211,238,0.28)] transition-all cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Analyze Key
            </button>

            <button
              type="button"
              onClick={handleGenerateRandomSecret}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-indigo-200 bg-indigo-500/15 border border-indigo-400/35 hover:bg-indigo-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Generate Random Secret
            </button>

            <button
              type="button"
              onClick={() => {
                setRawInput(DEMO_TEST_OTP_URI);
                executeAnalyze(DEMO_TEST_OTP_URI, true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-cyan-200 bg-cyan-500/12 border border-cyan-500/30 hover:bg-cyan-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Demo Key
            </button>

            <select
              aria-label="Load RFC test preset"
              defaultValue=""
              onChange={(e) => {
                const uri = e.target.value;
                if (!uri) return;
                setRawInput(uri);
                void executeAnalyze(uri, true);
                e.target.value = '';
              }}
              className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-[#050811] border border-slate-700/80 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="">Load Test Preset...</option>
              {TEST_PRESETS.map((p) => (
                <option key={p.label} value={p.uri}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoCopyOnAnalyze}
                onChange={(e) => setAutoCopyOnAnalyze(e.target.checked)}
                className="accent-emerald-400"
              />
              <span>Auto-Copy OTP</span>
            </label>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eraser className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {parsed && parsed.warnings.length > 0 && (
          <div className="rounded-lg bg-amber-500/12 border border-amber-500/30 px-3.5 py-2 text-[11px] text-amber-200 space-y-1">
            {parsed.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}
      </div>

      {/* Results Dashboard */}
      {!parsed ? (
        <div className="relative rounded-xl border border-dashed border-slate-700/80 bg-slate-900/40 p-8 text-center space-y-2">
          <QrCode className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-bold text-slate-200">
            Local 2FA Secret Inspector
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
            Paste any Base32 secret key or <span className="font-mono text-cyan-300">otpauth://</span> setup URI above and click <strong>Analyze Key</strong>, or click <strong>Load Test Demo Secret</strong> to preview live TOTP rotation and QR generation.
          </p>
        </div>
      ) : (
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Live OTP + Extracted Key + Config + Setup URI */}
          <div className="lg:col-span-7 space-y-4">
            {/* 9. Live OTP Code & 10. Animated Circular Countdown */}
            <div className="rounded-xl bg-gradient-to-br from-slate-900/95 via-[#0B1426] to-slate-900/95 backdrop-blur-md border border-cyan-500/30 p-5 space-y-4 shadow-[0_0_28px_rgba(6,182,212,0.12)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {authType === 'TOTP'
                        ? `Live ${digits}-Digit TOTP Code (${algorithm} · ${safePeriod}s)`
                        : `Counter-Based ${digits}-Digit HOTP Code (${algorithm} · #${counter})`}
                    </span>
                  </div>
                  <div
                    className={`text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-[0.14em] transition-colors ${
                      isExpiringSoon ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {formattedOtp}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {authType === 'TOTP'
                      ? `Interval step: ${timeStepCounter} · Auto-refreshes at expiry`
                      : `RFC 4226 Counter: ${counter}`}
                  </div>
                </div>

                {/* Animated Circular Countdown Ring */}
                <div className="flex items-center gap-4 self-start sm:self-center">
                  {authType === 'TOTP' ? (
                    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
                      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="rgba(148, 163, 184, 0.16)"
                          strokeWidth="7"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke={isExpiringSoon ? '#F59E0B' : '#22D3EE'}
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.2s ease' }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span
                          className={`text-xl font-extrabold font-mono tabular-nums ${
                            isExpiringSoon ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          {remainingSec}s
                        </span>
                        <span className="text-[10px] text-slate-400">remaining</span>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCounter((c) => c + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-cyan-200 bg-cyan-500/15 border border-cyan-500/35 hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Next Counter (+1)
                    </button>
                  )}
                </div>
              </div>

              {/* Linear Validity Progress Indicator */}
              {authType === 'TOTP' && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        isExpiringSoon
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                          : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                      }`}
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopy('OTP Code', otpCode)}
                  disabled={!otpCode}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedField === 'OTP Code' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Current OTP
                </button>
                <button
                  type="button"
                  onClick={handleSaveToVault}
                  disabled={!parsed}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-indigo-100 bg-indigo-500/20 border border-indigo-400/35 hover:bg-indigo-500/30 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save to Local Vault
                </button>
              </div>

              {/* Prev / Current / Next Drift Window */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  disabled={!prevOtpCode}
                  onClick={() => handleCopy('Prev OTP', prevOtpCode)}
                  className="rounded-lg bg-[#050811] border border-slate-800 hover:border-cyan-500/40 px-2.5 py-2 text-center transition-colors cursor-pointer disabled:opacity-45"
                  title="Copy previous time-step OTP (clock drift check)"
                >
                  <div className="text-[10px] font-semibold text-slate-400">Prev (-{safePeriod}s)</div>
                  <div className="text-sm font-mono font-bold text-slate-200 tabular-nums">{formatCode(prevOtpCode)}</div>
                </button>
                <button
                  type="button"
                  disabled={!otpCode}
                  onClick={() => handleCopy('OTP Code', otpCode)}
                  className="rounded-lg bg-cyan-500/10 border border-cyan-400/45 hover:bg-cyan-500/20 px-2.5 py-2 text-center transition-colors cursor-pointer"
                  title="Copy current OTP"
                >
                  <div className="text-[10px] font-semibold text-cyan-300">Current</div>
                  <div className="text-sm font-mono font-extrabold text-white tabular-nums">{formattedOtp}</div>
                </button>
                <button
                  type="button"
                  disabled={!nextOtpCode}
                  onClick={() => handleCopy('Next OTP', nextOtpCode)}
                  className="rounded-lg bg-[#050811] border border-slate-800 hover:border-cyan-500/40 px-2.5 py-2 text-center transition-colors cursor-pointer disabled:opacity-45"
                  title={authType === 'TOTP' ? 'Copy next time-step OTP' : 'Copy next counter OTP'}
                >
                  <div className="text-[10px] font-semibold text-slate-400">{authType === 'TOTP' ? `Next (+${safePeriod}s)` : 'Next (+1)'}</div>
                  <div className="text-sm font-mono font-bold text-slate-200 tabular-nums">{formatCode(nextOtpCode)}</div>
                </button>
              </div>
            </div>

            {/* 4. Extracted Secret Key Display */}
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-bold text-slate-200">
                  Extracted Base32 Secret Key
                </div>
                <div className="text-[11px] font-mono tabular-nums text-emerald-300">
                  {parsed.secretBytesLength} bytes ({parsed.secretBytesLength * 8} bits) · {parsed.keyStrengthLabel}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <div className="flex-1 min-w-0 rounded-lg bg-[#050811] border border-slate-800 px-3 py-2 text-xs font-mono text-cyan-200 truncate select-all">
                  {maskedSecret}
                </div>
                <button
                  type="button"
                  onClick={() => setRevealSecret((r) => !r)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {revealSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {revealSecret ? 'Mask' : 'Reveal'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('Secret Key', parsed.secret)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/35 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedField === 'Secret Key' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Secret Key
                </button>
              </div>
            </div>

            {/* 5. Account Name & Issuer + 6. Authentication Configuration Panel */}
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Account Metadata &amp; Authentication Configuration</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  Source: {parsed.inputKind === 'uri' ? 'otpauth:// URI' : 'Raw Base32 Secret'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Issuer Name</label>
                  <input
                    type="text"
                    value={issuer}
                    onChange={(e) => setIssuer(e.target.value)}
                    placeholder="e.g. GitHub, Cloudflare"
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Account Name</label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="e.g. user@company.com"
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Auth Type</label>
                  <select
                    value={authType}
                    onChange={(e) => setAuthType(e.target.value as OtpAuthType)}
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="TOTP">TOTP (RFC 6238)</option>
                    <option value="HOTP">HOTP (RFC 4226)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">Algorithm</label>
                  <select
                    value={algorithm}
                    onChange={(e) => setAlgorithm(e.target.value as OtpAlgorithm)}
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="SHA1">SHA1 (Default)</option>
                    <option value="SHA256">SHA256</option>
                    <option value="SHA512">SHA512</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">OTP Digits</label>
                  <select
                    value={digits}
                    onChange={(e) => setDigits(Number(e.target.value) === 8 ? 8 : 6)}
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value={6}>6 Digits</option>
                    <option value={8}>8 Digits</option>
                  </select>
                </div>

                {authType === 'TOTP' ? (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-400">Interval (sec)</label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={periodDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPeriodDraft(raw);
                        const val = Number(raw);
                        if (Number.isFinite(val) && val >= 5 && val <= 300) {
                          setPeriod(Math.floor(val));
                        }
                      }}
                      onBlur={() => {
                        const val = Number(periodDraft);
                        const clamped = Number.isFinite(val) && periodDraft.trim() !== ''
                          ? Math.max(5, Math.min(300, Math.floor(val)))
                          : 30;
                        setPeriod(clamped);
                        setPeriodDraft(String(clamped));
                      }}
                      className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-2.5 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                    />
                    <div className="flex items-center gap-1 pt-1">
                      {[15, 30, 60].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            setPeriod(sec);
                            setPeriodDraft(String(sec));
                          }}
                          className={`flex-1 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                            safePeriod === sec
                              ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                              : 'bg-[#050811] border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-400">HOTP Counter</label>
                    <input
                      type="number"
                      min={0}
                      value={counter}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCounter(Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
                      }}
                      className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-2.5 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 7. Generated Setup URI */}
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200">
                  Generated Authenticator Setup URI (otpauth://)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('Setup URI', setupUri)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/35 cursor-pointer whitespace-nowrap"
                >
                  {copiedField === 'Setup URI' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Setup URI
                </button>
              </div>
              <div className="rounded-lg bg-[#050811] border border-slate-800 p-2.5 text-[11px] font-mono text-indigo-200 break-all select-all">
                {setupUri}
              </div>
            </div>
          </div>

          {/* Right Column: 8. QR Code Preview Panel & 11. Download Control */}
          <div className="lg:col-span-5 rounded-xl bg-slate-900/75 backdrop-blur-md border border-slate-800 p-5 flex flex-col items-center text-center space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white flex items-center justify-center gap-2">
                <QrCode className="w-4 h-4 text-cyan-400" />
                <span>Authenticator QR Code Preview</span>
              </h3>
              <p className="text-xs text-slate-400">
                Scan directly with Google Authenticator, Authy, 1Password, or Microsoft Authenticator
              </p>
            </div>

            {qrError ? (
              <div className="rounded-lg bg-rose-500/15 border border-rose-500/35 p-3 text-xs text-rose-200">
                {qrError}
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-white shadow-[0_12px_32px_rgba(0,0,0,0.45)] border-4 border-slate-100">
                <canvas
                  ref={qrCanvasRef}
                  aria-label="2FA Setup QR Code"
                  className="block w-52 h-52 sm:w-56 sm:h-56"
                />
              </div>
            )}

            <div className="w-full pt-2 border-t border-slate-800 space-y-2 text-xs text-slate-300">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Issuer</span>
                <span className="font-semibold text-white truncate max-w-[180px]">{issuer || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Account</span>
                <span className="font-semibold text-white truncate max-w-[180px]">{accountName || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Profile</span>
                <span className="font-mono text-cyan-300">
                  {authType} · {algorithm} · {digits}d{authType === 'TOTP' ? ` · ${safePeriod}s` : ''}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!setupUri || Boolean(qrError)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50 shadow-md transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR Code (PNG)
            </button>
          </div>
        </div>
      )}

      {/* Optional Browser-Local Multi-Account Vault */}
      <div className="relative rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-300" />
            <h3 className="text-xs font-bold text-white">Local Multi-Account Vault ({vault.length})</h3>
            <span className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
              Saved only in this browser
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportVault}
              disabled={!vault.length}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Export JSON
            </button>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border border-indigo-400/35 cursor-pointer">
              <Upload className="w-3 h-3" />
              Import JSON
              <input ref={vaultFileRef} type="file" accept=".json" onChange={handleImportVault} className="hidden" />
            </label>
          </div>
        </div>

        {vault.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            No accounts saved yet. Analyze any key and click <strong>Save to Local Vault</strong> to track multiple rotating 2FA codes locally and export a JSON backup when switching devices.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {vault.map((entry) => {
              const code = vaultCodes[entry.id] || '------';
              return (
                <div
                  key={entry.id}
                  className="rounded-xl bg-[#050811] border border-slate-800 hover:border-cyan-500/40 p-3 flex flex-col justify-between gap-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{entry.issuer}</div>
                      <div className="text-[10.5px] text-slate-400 truncate">{entry.accountName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromVault(entry.id)}
                      className="p-1 rounded-md text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      title="Delete from local vault"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.issuer, code)}
                      className="text-lg font-mono font-extrabold text-cyan-300 hover:text-emerald-300 tabular-nums tracking-wider cursor-pointer"
                      title="Click to copy OTP"
                    >
                      {formatCode(code)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const uri = buildOtpAuthUri(entry);
                        setRawInput(uri);
                        void executeAnalyze(uri, false);
                      }}
                      className="px-2 py-1 rounded-md text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Required Clickable Copyright Footer */}
      <div className="relative pt-3 border-t border-slate-800/90 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-400">
        <span>100% Client-Side Web Crypto Processing</span>
        <a
          href={AUTHOR_COPYRIGHT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
        >
          <span>© 2026 Bikash Ahammed</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Security & Privacy Warning Notice */}
      <div className="relative rounded-xl bg-amber-500/8 border border-amber-500/25 px-4 py-3 flex items-start gap-3 text-xs text-amber-200/90">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-amber-300 font-semibold">Security Notice: </strong>
          Anyone possessing a valid 2FA secret key can generate authentication codes for that account. All key parsing, QR rendering, and OTP calculations happen strictly inside your browser. Secrets are never sent to any server — only accounts you explicitly save are stored in your local browser vault.
        </div>
      </div>
    </div>
  );
}
