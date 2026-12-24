import { toExcelTsv } from './processors';
import { ToolkitSettings } from '../types/toolkit';

export interface CanonicalAiExport {
  orientation: 'horizontal' | 'vertical-kv' | 'vertical-table';
  tsvHeaders: string[] | null;
  tsvRows: string[][];
  csvHeaders: string[];
  csvRows: string[][];
  tableHeaders: string[];
  tableRows: string[][];
  cardFields: Array<{ key: string; label: string; value: string; isUrl?: boolean }>;
}

function cleanStr(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.map((v) => String(v ?? '').trim()).filter(Boolean).join(' | ');
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val).trim();
}

function shouldStripPhone(settings?: ToolkitSettings): boolean {
  if (settings?.featureToggles && settings.featureToggles.stripPlusFromPhoneCopy === false) {
    return false;
  }
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.stripPlusPhone === 'false') {
    return false;
  }
  return true;
}

function formatPhone(val: unknown, stripPlus: boolean): string {
  const s = cleanStr(val);
  if (!s || s === 'Not Found') return s;
  return stripPlus ? s.replace(/\+/g, '').trim() : s;
}

function composeAddressParts(parts: Array<unknown>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const s = cleanStr(p);
    if (!s) continue;
    const low = s.toLowerCase();
    if (seen.has(low)) continue;
    if (out.some((existing) => existing.toLowerCase().includes(low))) continue;
    seen.add(low);
    out.push(s);
  }
  return out.join(', ');
}

function deriveHost(url: string): string {
  if (!url) return '';
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function buildCanonicalAiExport(
  toolId: string,
  rows: Array<Record<string, unknown>>,
  rawData?: Record<string, unknown> | null,
  settings?: ToolkitSettings
): CanonicalAiExport {
  const stripPlus = shouldStripPhone(settings);
  const safeRows = Array.isArray(rows) ? rows : [];
  const primary = (rawData && typeof rawData === 'object' ? rawData : safeRows[0]) || {};

  if (toolId === 'business-info-collector') {
    const buildCollectorDefs = (rec: Record<string, unknown>) => {
      const addr = composeAddressParts([
        rec.streetAddress,
        rec.city,
        rec.state,
        rec.postalCode,
        rec.country,
      ]);
      return [
        { key: 'firstName', label: 'First Name', value: cleanStr(rec.firstName) },
        { key: 'lastName', label: 'Last Name', value: cleanStr(rec.lastName) },
        { key: 'jobTitle', label: 'Job Title', value: cleanStr(rec.jobTitle) },
        { key: 'personalEmail', label: 'Personal Email Address', value: cleanStr(rec.personalEmail) },
        { key: 'personalLinkedIn', label: 'Personal LinkedIn URL', value: cleanStr(rec.personalLinkedIn), isUrl: true },
        { key: 'personalPhone', label: 'Personal Phone Number', value: formatPhone(rec.personalPhone, stripPlus) },
        { key: 'companyName', label: 'Company Name', value: cleanStr(rec.companyName) },
        { key: 'website', label: 'Company Website URL', value: cleanStr(rec.website), isUrl: true },
        { key: 'email', label: 'Company Email', value: cleanStr(rec.email) },
        { key: 'fullAddress', label: 'Company Address', value: addr },
        { key: 'phone', label: 'Company Phone Number', value: formatPhone(rec.phone, stripPlus) },
        { key: 'linkedinUrl', label: 'Company LinkedIn URL', value: cleanStr(rec.linkedinUrl), isUrl: true },
        { key: 'facebookUrl', label: 'Company Facebook URL', value: cleanStr(rec.facebookUrl), isUrl: true },
        { key: 'instagramUrl', label: 'Company Instagram URL', value: cleanStr(rec.instagramUrl), isUrl: true },
        { key: 'twitterXUrl', label: 'Company Twitter URL', value: cleanStr(rec.twitterXUrl), isUrl: true },
        { key: 'industry', label: 'Business Category', value: cleanStr(rec.industry) },
        { key: 'googleMapsUrl', label: 'Google Maps Location', value: cleanStr(rec.googleMapsUrl), isUrl: true },
        { key: 'summary', label: 'Business Description', value: cleanStr(rec.summary) },
        { key: 'hours', label: 'Operating Hours', value: cleanStr(rec.hours) },
      ];
    };

    const records = safeRows.length > 1 ? safeRows : [primary];
    const firstDefs = buildCollectorDefs(records[0] || {});
    const headers = firstDefs.map((d) => d.label);
    const dataRows = records.map((rec) => buildCollectorDefs(rec || {}).map((d) => d.value || 'Not Found'));
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: safeRows.length > 1 ? [] : firstDefs,
    };
  }

  if (toolId === 'business-info-extractor') {
    const buildExtractorDefs = (rec: Record<string, unknown>) => {
      const primaryEmail = cleanStr(rec.email);
      const emailList = Array.isArray(rec.allEmails)
        ? rec.allEmails.map((e) => cleanStr(e)).filter(Boolean)
        : [];
      const secondEmail = emailList.find((e) => e.toLowerCase() !== primaryEmail.toLowerCase()) || '';
      const addr = composeAddressParts([
        rec.streetAddress,
        rec.city,
        rec.state,
        rec.zipCode,
        rec.country,
      ]);
      return [
        { key: 'businessName', label: 'Company Name', value: cleanStr(rec.businessName) },
        { key: 'businessWebsite', label: 'Website', value: cleanStr(rec.businessWebsite), isUrl: true },
        { key: 'address', label: 'Address', value: addr },
        { key: 'phoneNumber', label: 'Phone', value: formatPhone(rec.phoneNumber, stripPlus) },
        { key: 'email', label: 'Business Email', value: primaryEmail },
        { key: 'professionalEmail', label: 'Public Professional Email', value: secondEmail },
        { key: 'linkedin', label: 'Business LinkedIn', value: cleanStr(rec.linkedin), isUrl: true },
        { key: 'personalLinkedIn', label: 'Professional LinkedIn', value: cleanStr(rec.personalLinkedIn), isUrl: true },
        { key: 'facebook', label: 'Facebook', value: cleanStr(rec.facebook), isUrl: true },
        { key: 'instagram', label: 'Instagram', value: cleanStr(rec.instagram), isUrl: true },
        { key: 'twitter', label: 'Twitter / X', value: cleanStr(rec.twitter), isUrl: true },
      ];
    };

    if (safeRows.length > 1) {
      const firstDefs = buildExtractorDefs(safeRows[0] || {});
      const headers = firstDefs.map((d) => d.label);
      const dataRows = safeRows.map((rec) => buildExtractorDefs(rec || {}).map((d) => d.value || 'Not Found'));
      return {
        orientation: 'horizontal',
        tsvHeaders: headers,
        tsvRows: dataRows,
        csvHeaders: headers,
        csvRows: dataRows,
        tableHeaders: headers,
        tableRows: dataRows,
        cardFields: [],
      };
    }

    const defs = buildExtractorDefs(primary);
    const kvRows = defs.map((d) => [d.label, d.value || 'Not Found']);
    return {
      orientation: 'vertical-kv',
      tsvHeaders: null, // exact match to formatBizCopyAllText (11 two-column rows)
      tsvRows: kvRows,
      csvHeaders: ['Field', 'Value'],
      csvRows: kvRows,
      tableHeaders: ['Field', 'Value'],
      tableRows: kvRows,
      cardFields: defs,
    };
  }

  if (toolId === 'business-website-finder') {
    const headers = ['#', 'Input Query', 'Business Name', 'Website URL', 'Page Title', 'Confidence', 'Matched Phone', 'Matched Address', 'Source'];
    const dataRows = safeRows.map((r, idx) => [
      String(idx + 1),
      cleanStr(r.inputLine),
      cleanStr(r.businessName),
      cleanStr(r.officialWebsite),
      cleanStr(r.notes),
      cleanStr(r.confidence),
      formatPhone(r.matchedPhone, stripPlus),
      cleanStr(r.matchedAddress),
      'Google AI Grounding',
    ]);
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'business-contact-research') {
    const headers = [
      'Serial Number',
      'Business Name',
      'Business Profile URL',
      'Source Listing Page',
      'Detection Method',
      'Confidence Level',
      'Extraction Status',
    ];
    const dataRows = safeRows.map((r, idx) => {
      const profileUrl = cleanStr(r.profileOrListingUrl) || cleanStr(r.officialWebsite);
      const sourceListing = cleanStr(r.officialWebsite) || cleanStr(r.source);
      const methodParts = [cleanStr(r.category), cleanStr(r.location), formatPhone(r.phone, stripPlus)].filter(Boolean);
      return [
        String(idx + 1),
        cleanStr(r.businessName) || 'Not Detected',
        profileUrl,
        sourceListing,
        methodParts.length ? methodParts.join(' · ') : 'Google AI Grounding',
        'High',
        'Discovered (AI)',
      ];
    });
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'b2b-lead-enrichment') {
    const headers = [
      'Company Name',
      'Official Website',
      'Business Email',
      'Business Phone',
      'Full Address',
      'City',
      'State / Province',
      'Country',
      'Industry',
      'Business Category',
      'Company Description',
      'Company Size / Employees',
      'Year Founded',
      'LinkedIn Company URL',
      'Facebook URL',
      'Instagram URL',
      'Twitter / X URL',
      'Other Social Profiles',
      'Contact Person Name',
      'Job Title / Role',
      'Professional Email',
      'Contact LinkedIn Profile',
      'Primary Source URL',
      'Verification Status',
      'Completeness %',
    ];
    const dataRows = safeRows.map((r) => {
      const website = cleanStr(r.officialWebsite);
      const email = cleanStr(r.publicEmail);
      const phone = formatPhone(r.phone, stripPlus);
      const hq = cleanStr(r.headquarters);
      const country = cleanStr(r.country);
      const industry = cleanStr(r.industry);
      const notes = cleanStr(r.notes);
      const size = cleanStr(r.companySize);
      const li = cleanStr(r.linkedinUrl);
      const dm = cleanStr(r.decisionMaker);
      const role = cleanStr(r.jobTitle);
      const sourceUrl = website || li;
      const coreSignals = [cleanStr(r.companyName), website, email, phone, hq, country, industry, size, li, dm];
      const filled = coreSignals.filter(Boolean).length;
      const pct = Math.round((filled / coreSignals.length) * 100);
      const verif = website && (email || li) ? 'Verified' : filled > 0 ? 'Partially Verified' : 'Not Found';
      return [
        cleanStr(r.companyName) || cleanStr(r.companyInput),
        website,
        email,
        phone,
        hq,
        '',
        '',
        country,
        industry,
        industry,
        notes,
        size,
        '',
        li,
        '',
        '',
        '',
        '',
        dm,
        role,
        email,
        '',
        sourceUrl,
        verif,
        `${pct}%`,
      ];
    });
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'linkedin-mail-hunter') {
    const headers = [
      'Name',
      'Website',
      'Business Email',
      'Phone Number',
      'Address',
      'City, State, Country',
      'Industry',
      'Company Size',
      'LinkedIn URL',
      'Facebook URL',
      'Contact Person',
      'Job Title',
      'Personal Business Email',
      'Source URL',
    ];
    const dataRows = safeRows.map((r) => [
      cleanStr(r.fullNameOrCompany),
      cleanStr(r.officialWebsite),
      cleanStr(r.allEmails) || cleanStr(r.primaryEmail),
      formatPhone(r.phone, stripPlus),
      '',
      cleanStr(r.location),
      cleanStr(r.headlineOrRole),
      '',
      cleanStr(r.linkedinUrl),
      cleanStr(r.facebookUrl),
      cleanStr(r.organization),
      cleanStr(r.headlineOrRole),
      cleanStr(r.primaryEmail),
      cleanStr(r.inputUrl),
    ]);
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'mail-hunter') {
    const tsvHeaders = ['Email', 'City', 'Niche'];
    const tsvRows = safeRows.map((r) => [
      cleanStr(r.email),
      cleanStr(r.location),
      cleanStr(r.niche),
    ]);
    const csvHeaders = ['Email', 'City', 'Niche', 'Domain', 'Business', 'Source URL'];
    const csvRows = safeRows.map((r) => [
      cleanStr(r.email),
      cleanStr(r.location),
      cleanStr(r.niche),
      cleanStr(r.domain),
      cleanStr(r.ownerOrCompany),
      cleanStr(r.sourceUrl),
    ]);
    return {
      orientation: 'horizontal',
      tsvHeaders,
      tsvRows,
      csvHeaders,
      csvRows,
      tableHeaders: csvHeaders,
      tableRows: csvRows,
      cardFields: [],
    };
  }

  if (toolId === 'advanced-email-finder') {
    const headers = ['Email Address', 'Email Type', 'Domain', 'Source URL', 'Extraction Method', 'Verification Status'];
    const dataRows = safeRows.map((r) => [
      cleanStr(r.email),
      cleanStr(r.emailType) || 'Business',
      cleanStr(r.domain),
      cleanStr(r.sourceUrl),
      cleanStr(r.roleOrDepartment) ? `Google AI (${cleanStr(r.roleOrDepartment)})` : 'Google AI Grounding',
      cleanStr(r.verificationHint) || 'Public web match',
    ]);
    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'social-profile-organizer') {
    const coreCols = ['LinkedIn', 'Facebook', 'Instagram', 'Twitter', 'YouTube'];
    const detectCol = (urlOrName: string): string => {
      const low = urlOrName.toLowerCase();
      if (low.includes('linkedin')) return 'LinkedIn';
      if (low.includes('facebook') || low.includes('fb.com') || low.includes('fb.me')) return 'Facebook';
      if (low.includes('instagram') || low.includes('instagr.am')) return 'Instagram';
      if (low.includes('twitter') || low.includes('x.com') || low === 'x') return 'Twitter';
      if (low.includes('youtube') || low.includes('youtu.be')) return 'YouTube';
      if (low.includes('tiktok')) return 'TikTok';
      if (low.includes('pinterest') || low.includes('pin.it')) return 'Pinterest';
      if (low.includes('whatsapp') || low.includes('wa.me')) return 'WhatsApp';
      if (low.includes('t.me') || low.includes('telegram')) return 'Telegram';
      if (low.includes('threads.')) return 'Threads';
      if (low.includes('github')) return 'GitHub';
      return 'Other Social';
    };

    const allExtraCols: string[] = [];
    const perTargetEntries: Array<{ siteLabel: string; buckets: Map<string, string[]>; totalUrls: number }> = [];

    const canonicalSocialKey = (rawUrl: string): string => {
      try {
        const u = new URL(rawUrl);
        let h = u.hostname.toLowerCase().replace(/^(www|m|mobile|l|lm)\./, '');
        if (h === 'twitter.com') h = 'x.com';
        else if (h === 'fb.com' || h === 'fb.me') h = 'facebook.com';
        else if (h.endsWith('.linkedin.com')) h = 'linkedin.com';
        else if (h === 'instagr.am') h = 'instagram.com';
        let p = (u.pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
        if (h === 'youtu.be') {
          const vid = p.replace(/^\//, '');
          return vid ? `youtube.com/watch?v=${vid}` : 'youtube.com';
        }
        p = p.replace(/\/(about|posts|reels|videos|photos|reviews|community|featured|streams|shorts|media|likes|with_replies)$/i, '') || '/';
        const idP = u.searchParams.get('id') || u.searchParams.get('phone') || '';
        const vP = u.searchParams.get('v') || '';
        return `${h}${p}${idP ? `?id=${idP}` : vP ? `?v=${vP}` : ''}`;
      } catch {
        return rawUrl.toLowerCase().replace(/\/+$/, '');
      }
    };

    const normalizeSiteLabel = (rawSite: string): string => {
      const s = cleanStr(rawSite);
      if (!s) return 'Target';
      if (/^(?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(s)) {
        return deriveHost(s).replace(/^www\./i, '').toLowerCase() || s;
      }
      return s;
    };

    const mergedBySiteKey = new Map<string, { siteLabel: string; buckets: Map<string, string[]>; seenKeys: Map<string, Set<string>>; totalUrls: number }>();

    for (const r of safeRows) {
      const siteLabel =
        normalizeSiteLabel(
          cleanStr(r.target) ||
            deriveHost(cleanStr(r.officialWebsite)) ||
            cleanStr(r.sourceWebsite) ||
            cleanStr(r.companyName) ||
            'Target'
        );
      const siteKey = siteLabel.toLowerCase();
      if (!mergedBySiteKey.has(siteKey)) {
        const initBuckets = new Map<string, string[]>();
        const initSeen = new Map<string, Set<string>>();
        coreCols.forEach((c) => {
          initBuckets.set(c, []);
          initSeen.set(c, new Set<string>());
        });
        mergedBySiteKey.set(siteKey, {
          siteLabel,
          buckets: initBuckets,
          seenKeys: initSeen,
          totalUrls: 0,
        });
      }
      const entry = mergedBySiteKey.get(siteKey)!;

      const pushSiteLinks = (colName: string, rawVal: unknown) => {
        const text = cleanStr(rawVal);
        if (!text || /^(?:not\s*found|n\/?a|none|null|—|-)$/i.test(text)) return;
        if (!entry.buckets.has(colName)) {
          entry.buckets.set(colName, []);
          entry.seenKeys.set(colName, new Set<string>());
        }
        if (!coreCols.includes(colName) && !allExtraCols.includes(colName)) {
          allExtraCols.push(colName);
        }
        const list = entry.buckets.get(colName)!;
        const seen = entry.seenKeys.get(colName)!;
        const parts = text
          .split(/[\s|,\n;]+/)
          .map((s) => s.trim())
          .filter((s) => /^https?:\/\//i.test(s) || /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(s));
        for (const u of parts) {
          const cleanU = /^https?:\/\//i.test(u) ? u : `https://${u}`;
          const cKey = canonicalSocialKey(cleanU);
          if (!seen.has(cKey)) {
            seen.add(cKey);
            list.push(cleanU);
            entry.totalUrls++;
          }
        }
      };

      pushSiteLinks('LinkedIn', r.linkedin);
      pushSiteLinks('Facebook', r.facebook);
      pushSiteLinks('Instagram', r.instagram);
      pushSiteLinks('Twitter', r.twitterX || r.twitter);
      pushSiteLinks('YouTube', r.youtube);
      pushSiteLinks('TikTok', r.tiktok);
      pushSiteLinks('Pinterest', r.pinterest);
      pushSiteLinks('GitHub', r.github);

      const singleUrl = cleanStr(r.profileUrl);
      if (singleUrl && !/^(?:not\s*found|n\/?a|none)$/i.test(singleUrl)) {
        const col = r.platform ? detectCol(cleanStr(r.platform)) : detectCol(singleUrl);
        pushSiteLinks(col, singleUrl);
      }

      const otherText = cleanStr(r.otherSocials);
      if (otherText) {
        const parts = otherText.split(/[\s|,\n;]+/).map((s) => s.trim()).filter(Boolean);
        for (const p of parts) {
          if (/^https?:\/\//i.test(p) || p.includes('.')) {
            pushSiteLinks(detectCol(p), p);
          }
        }
      }
    }

    perTargetEntries.push(...mergedBySiteKey.values());

    const platformCols = [...coreCols, ...allExtraCols];
    const headers = ['Website', ...platformCols];
    const dataRows: string[][] = [];

    for (const entry of perTargetEntries) {
      if (entry.totalUrls === 0) {
        dataRows.push([entry.siteLabel, ...platformCols.map(() => 'Not Found')]);
      } else {
        dataRows.push([
          entry.siteLabel,
          ...platformCols.map((h) => (entry.buckets.get(h) || []).join(' | ')),
        ]);
      }
    }

    return {
      orientation: 'horizontal',
      tsvHeaders: headers,
      tsvRows: dataRows,
      csvHeaders: headers,
      csvRows: dataRows,
      tableHeaders: headers,
      tableRows: dataRows,
      cardFields: [],
    };
  }

  if (toolId === 'website-analyzer') {
    const urlStr = cleanStr(primary.url);
    const domain = deriveHost(urlStr) || cleanStr(primary.title);
    const metricRows: string[][] = [
      ['Target URL', urlStr, 'Summary'],
      ['Domain', domain, 'Summary'],
      ['Overall Score', `${Number(primary.overallScore) || 0}/100`, 'Scores'],
      ['Industry / Niche', cleanStr(primary.industry), 'SEO'],
      ['SEO Summary', cleanStr(primary.seoSummary), 'SEO'],
      ['Strengths', cleanStr(primary.strengths), 'SEO'],
      ['Gaps', cleanStr(primary.gaps), 'SEO'],
      ['Technologies', cleanStr(primary.techSignals), 'Technologies'],
      ['Competitor Insights', cleanStr(primary.competitorInsights), 'Competitors'],
      ['Recommendations', cleanStr(primary.recommendations), 'Recommendations'],
    ];
    const cardDefs = metricRows.map(([label, value], i) => ({
      key: `metric_${i}`,
      label,
      value,
      isUrl: i === 0 && /^https?:\/\//i.test(value),
    }));
    const headers = ['Metric', 'Value', 'Category'];
    return {
      orientation: 'vertical-table',
      tsvHeaders: headers,
      tsvRows: metricRows,
      csvHeaders: headers,
      csvRows: metricRows,
      tableHeaders: headers,
      tableRows: metricRows,
      cardFields: cardDefs,
    };
  }

  // Fallback for any future tool
  const colSet = new Set<string>();
  safeRows.forEach((r) => {
    if (r && typeof r === 'object') Object.keys(r).forEach((k) => colSet.add(k));
  });
  const cols = Array.from(colSet);
  const rowsOut = safeRows.map((r) => cols.map((c) => cleanStr(r[c])));
  return {
    orientation: 'horizontal',
    tsvHeaders: cols,
    tsvRows: rowsOut,
    csvHeaders: cols,
    csvRows: rowsOut,
    tableHeaders: cols,
    tableRows: rowsOut,
    cardFields: Object.entries(primary).map(([k, v]) => ({ key: k, label: k, value: cleanStr(v) })),
  };
}

export function formatCanonicalAiTsv(exp: CanonicalAiExport): string {
  if (!exp.tsvRows.length) return '';
  if (!exp.tsvHeaders) {
    return exp.tsvRows
      .map((row) =>
        row
          .map((c) => String(c ?? '').replace(/[\r\n\t]+/g, ' ').trim())
          .join('\t')
      )
      .join('\n');
  }
  return toExcelTsv(exp.tsvHeaders, exp.tsvRows);
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatCanonicalAiCsv(exp: CanonicalAiExport): string {
  if (!exp.csvHeaders.length || !exp.csvRows.length) return '';
  return [
    exp.csvHeaders.map((h) => escapeCsvCell(h)).join(','),
    ...exp.csvRows.map((r) => r.map((v) => escapeCsvCell(v)).join(',')),
  ].join('\n');
}
