import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Loader2, Search, Sparkles, X } from 'lucide-react';
import { ToolDefinition } from '../types/toolkit';
import { ToolIcon } from './BrandLogo';
import { getToolGlowStyle } from '../lib/themes';

interface HomeAdvanceSearchBarProps {
  tools: ToolDefinition[];
  onOpenTool: (toolId: string) => void;
  language?: string;
}

const KEYWORD_SYNONYMS: Array<{ words: string[]; toolIds: string[] }> = [
  { words: ['map', 'maps', 'gmaps', 'google map', 'phone', 'restaurant', 'clinic', 'local business', 'ম্যাপ', 'ফোন', 'ব্যবসা'], toolIds: ['gmaps-business-extractor', 'business-info-extractor', 'business-info-collector'] },
  { words: ['email', 'mail', 'gmail', 'contact', 'inbox', 'ইমেইল', 'মেইল'], toolIds: ['mail-hunter', 'linkedin-mail-hunter', 'advanced-email-finder', 'email-verification-tool'] },
  { words: ['verify', 'bounce', 'mx', 'valid', 'invalid', 'smtp', 'যাচাই'], toolIds: ['email-verification-tool', 'bulk-url-checker', 'data-validator'] },
  { words: ['linkedin', 'facebook', 'instagram', 'youtube', 'twitter', 'social', 'profile', 'সোশ্যাল', 'লিঙ্কডইন', 'ফেসবুক'], toolIds: ['social-profile-organizer', 'profile-name-short-url', 'linkbridge-linkedin-launcher', 'linkedin-mail-hunter'] },
  { words: ['short url', 'shortlink', 'profile name', 'fb.com', 'handle', 'username', 'group', 'page', 'website name', 'শর্ট', 'নাম'], toolIds: ['profile-name-short-url', 'url-cleaner'] },
  { words: ['duplicate', 'dedupe', 'unique', 'repeat', 'excel', 'csv', 'sheet', 'ডুপ্লিকেট', 'এক্সেল'], toolIds: ['duplicate-url-remover', 'advanced-excel-duplicate-remover', 'excel-data-cleaner'] },
  { words: ['redirect', 'shortlink', 'bitly', 'expand', '301', '302', 'রিডাইরেক্ট'], toolIds: ['redirect-url-analyzer', 'url-cleaner'] },
  { words: ['clean', 'utm', 'tracking', 'strip', 'normalize', 'ক্লিন'], toolIds: ['url-cleaner', 'duplicate-url-remover'] },
  { words: ['review', 'yelp', 'bbb', 'rating', 'star', 'complaint', 'রিভিউ'], toolIds: ['review-finder'] },
  { words: ['fake', 'name', 'identity', 'address', 'profile', 'avatar', 'photo', 'নাম', 'আইডেন্টিটি'], toolIds: ['advanced-identity-generator'] },
  { words: ['2fa', 'totp', 'otp', 'authenticator', 'code', 'secret'], toolIds: ['totp-2fa-analyzer'] },
  { words: ['enrich', 'b2b', 'lead', 'company', 'domain', 'ceo', 'founder', 'লিড'], toolIds: ['b2b-lead-enrichment', 'business-info-extractor', 'website-analyzer'] },
  { words: ['directory', 'listing', 'hunt', 'scraper', 'crawler', 'ডিরেক্টরি'], toolIds: ['business-link-hunter', 'link-extractor', 'website-data-extractor'] },
  { words: ['bulk', 'google', 'search', 'tab', 'open', 'বাল্ক', 'সার্চ'], toolIds: ['bulk-search', 'bulk-url-checker'] },
  { words: ['tech', 'stack', 'wordpress', 'shopify', 'cms', 'plugin', 'pixel'], toolIds: ['technology-detector', 'website-analyzer'] },
  { words: ['whois', 'dns', 'ssl', 'domain age', 'hosting', 'ip'], toolIds: ['domain-info', 'website-analyzer'] },
];

function localRankTools(query: string, tools: ToolDefinition[]): ToolDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const scores = new Map<string, number>();

  for (const tool of tools) {
    const name = tool.name.toLowerCase();
    const cat = tool.category.toLowerCase();
    const desc = (tool.shortDesc || '').toLowerCase();
    let score = 0;

    if (name === q) score += 120;
    else if (name.startsWith(q)) score += 80;
    else if (name.includes(q)) score += 55;
    if (desc.includes(q)) score += 24;
    if (cat.includes(q)) score += 20;

    for (const tok of tokens) {
      if (name.includes(tok)) score += 18;
      if (desc.includes(tok)) score += 8;
      if (cat.includes(tok)) score += 7;
    }

    if (score > 0) scores.set(tool.id, score);
  }

  for (const rule of KEYWORD_SYNONYMS) {
    if (rule.words.some((w) => q.includes(w))) {
      rule.toolIds.forEach((id, idx) => {
        if (tools.some((t) => t.id === id)) {
          scores.set(id, (scores.get(id) || 0) + (34 - idx * 4));
        }
      });
    }
  }

  return tools
    .filter((t) => (scores.get(t.id) || 0) > 0)
    .sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0))
    .slice(0, 8);
}

export function HomeAdvanceSearchBar({
  tools,
  onOpenTool,
  language,
}: HomeAdvanceSearchBarProps) {
  const [query, setQuery] = useState('');
  const [aiMatchedIds, setAiMatchedIds] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastQueriedRef = useRef('');
  const effBn = language === 'bn';

  const toolById = useMemo(() => {
    const map = new Map<string, ToolDefinition>();
    tools.forEach((t) => map.set(t.id, t));
    return map;
  }, [tools]);

  const localResults = useMemo(() => localRankTools(query, tools), [query, tools]);

  const displayedTools = useMemo(() => {
    if (!query.trim()) return [];
    if (aiMatchedIds && aiMatchedIds.length > 0) {
      const merged: ToolDefinition[] = [];
      const seen = new Set<string>();
      for (const id of aiMatchedIds) {
        const found = toolById.get(id);
        if (found && !seen.has(found.id)) {
          seen.add(found.id);
          merged.push(found);
        }
      }
      for (const t of localResults) {
        if (!seen.has(t.id) && merged.length < 8) {
          seen.add(t.id);
          merged.push(t);
        }
      }
      return merged;
    }
    return localResults;
  }, [query, aiMatchedIds, localResults, toolById]);

  const runSmartSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setAiMatchedIds(null);
      return;
    }
    if (trimmed === lastQueriedRef.current) return;
    lastQueriedRef.current = trimmed;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);

    try {
      const resp = await fetch('/api/smart-tool-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          query: trimmed,
          catalog: tools.map((t) => ({
            id: t.id,
            name: t.name,
            category: t.category,
            description: t.shortDesc,
          })),
        }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data?.toolIds) && data.toolIds.length > 0) {
        setAiMatchedIds(data.toolIds.filter((id: unknown): id is string => typeof id === 'string'));
      }
    } catch {
      // Keep local matches seamlessly without showing error chatter
    } finally {
      if (abortRef.current === ctrl) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setAiMatchedIds(null);
      lastQueriedRef.current = '';
      setLoading(false);
      abortRef.current?.abort();
      return;
    }
    const wordCount = trimmed.split(/\s+/).length;
    if (wordCount < 2 && localResults.length >= 2) {
      setAiMatchedIds(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSmartSearch(trimmed);
    }, 520);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <section className="relative z-20 space-y-2.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSmartSearch(query);
        }}
        className="relative flex items-center gap-2 rounded-2xl p-1.5 border border-cyan-400/45 bg-gradient-to-r from-[#071234]/95 via-[#0f1747]/95 to-[#1a1045]/95 shadow-[0_10px_30px_-10px_rgba(34,211,238,0.45)] focus-within:border-cyan-300 focus-within:shadow-[0_12px_36px_-8px_rgba(56,189,248,0.62)] transition-all"
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br from-cyan-400 via-blue-600 to-purple-600 text-white shadow-[0_4px_14px_rgba(56,189,248,0.45)]">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setAiMatchedIds(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('');
              setAiMatchedIds(null);
            }
          }}
          placeholder={
            effBn
              ? 'টুলের নাম লিখুন বা আপনার সমস্যা লিখুন — সঠিক টুল সঙ্গে সঙ্গে চলে আসবে...'
              : 'Search any tool or describe what you need — matching tools appear instantly...'
          }
          aria-label="Advance Smart Tool Search"
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-xs sm:text-sm text-white placeholder:text-slate-300/80 px-1 py-1.5"
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setAiMatchedIds(null);
              lastQueriedRef.current = '';
            }}
            aria-label="Clear search"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white border-0 cursor-pointer shrink-0 bg-gradient-to-r from-cyan-500 via-blue-600 to-violet-600 hover:brightness-110 transition-all shadow-[0_4px_14px_rgba(37,99,235,0.45)]"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{effBn ? 'খুঁজুন' : 'Find'}</span>
        </button>
      </form>

      {query.trim() && (
        <div className="rounded-2xl border border-cyan-400/30 bg-[#07102e]/95 backdrop-blur-md p-2.5 sm:p-3 shadow-[0_18px_48px_rgba(2,6,23,0.65)]">
          {displayedTools.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {displayedTools.map((tool) => {
                const glow = getToolGlowStyle(tool.id, tool.accentColor);
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      onOpenTool(tool.id);
                      setQuery('');
                      setAiMatchedIds(null);
                    }}
                    className="group flex items-center gap-3 p-2.5 rounded-xl border border-blue-400/25 bg-[#0c1842]/90 hover:border-cyan-300/70 hover:bg-[#11225c] text-left cursor-pointer transition-all"
                  >
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
                      style={glow}
                    >
                      <ToolIcon toolId={tool.id} className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-cyan-300 truncate">
                        {tool.category}
                      </span>
                      <span className="block text-xs sm:text-[13px] font-extrabold text-white truncate">
                        {tool.name}
                      </span>
                      <span className="block text-[10.5px] text-slate-300 truncate">
                        {tool.shortDesc}
                      </span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-cyan-300 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-cyan-200">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{effBn ? 'টুল খোঁজা হচ্ছে...' : 'Finding matching tools...'}</span>
            </div>
          ) : (
            <div className="py-3 text-center text-xs text-slate-300">
              {effBn ? 'কোনো মিল থাকা টুল পাওয়া যায়নি।' : 'No matching tools found.'}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
