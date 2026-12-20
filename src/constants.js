export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export const AD_DOMAINS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google',
  'outbrain.com', 'taboola.com', 'popads.net', 'propellerads.com', 'adnxs.com',
  'moatads.com', 'scorecardresearch.com', 'adsrvr.org', 'criteo.com', 'pubmatic.com',
  'rubiconproject.com', 'mgid.com', 'exoclick.com', 'media.net', 'adroll.com',
  'yandex.ru/ads', 'bidswitch.net', 'casalemedia.com', 'smartadserver.com',
];

export function isAdDomain(url) {
  try {
    const host = new URL(url).hostname;
    return AD_DOMAINS.some((d) => host.includes(d));
  } catch (e) {
    return false;
  }
}

// Optional: set a Google Safe Browsing v4 API key to get real-time phishing/malware
// lookups (https://developers.google.com/safe-browsing). Without a key, Marin falls
// back to local heuristics only — these catch common patterns but are NOT a substitute
// for a real threat database.
export const SAFE_BROWSING_API_KEY = ''; // <-- put your key here (optional)

const RISKY_TLDS = ['.tk', '.ml', '.ga', '.cf', '.gq', '.top', '.xyz'];

// Lightweight, local, heuristic-only check. Returns a human-readable reason string
// if the URL looks suspicious, or null if nothing obvious is wrong.
export function heuristicPhishingCheck(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      return 'Ye site ek raw IP address par hosted hai, normal domain ke bajaye — phishing sites mein ye common hai.';
    }
    if (host.includes('xn--')) {
      return 'Ye ek internationalized (punycode) domain hai — kabhi-kabhi popular brand names ko nakal karne ke liye use hota hai.';
    }
    if ((host.match(/-/g) || []).length >= 4) {
      return 'Domain mein bahut zyada hyphens hain, jo aksar fake/copycat sites mein dikhta hai.';
    }
    if (host.split('.').length >= 5) {
      return 'Domain mein bahut zyada subdomains hain.';
    }
    if (RISKY_TLDS.some((t) => host.endsWith(t))) {
      return 'Ye domain extension free/high-abuse category mein aata hai, extra savdhani rakhein.';
    }
    return null;
  } catch (e) {
    return null;
  }
}

export async function checkUrlSafety(urlStr) {
  // 1) Real check via Google Safe Browsing, if an API key is configured.
  if (SAFE_BROWSING_API_KEY) {
    try {
      const res = await fetch(
        `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${SAFE_BROWSING_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { clientId: 'marin-browser', clientVersion: '1.0.0' },
            threatInfo: {
              threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
              platformTypes: ['ANY_PLATFORM'],
              threatEntryTypes: ['URL'],
              threatEntries: [{ url: urlStr }],
            },
          }),
        }
      );
      const data = await res.json();
      if (data.matches && data.matches.length > 0) {
        return { unsafe: true, reason: `Google Safe Browsing: ${data.matches[0].threatType}` };
      }
      return { unsafe: false, reason: null };
    } catch (e) {
      // network/API failure — fall through to heuristic
    }
  }
  // 2) Local heuristic fallback.
  const reason = heuristicPhishingCheck(urlStr);
  return { unsafe: !!reason, reason };
}

export const THEMES = {
  system: { key: 'system', label: 'System default', bg: null, accent: '#007AFF' },
  light: { key: 'light', label: 'Light', bg: '#f2f2f7', barBg: '#f8f8f8', text: '#000', accent: '#007AFF' },
  dark: { key: 'dark', label: 'Dark', bg: '#1c1c1e', barBg: '#121214', text: '#fff', accent: '#0a84ff' },
  rose: { key: 'rose', label: 'Rose', bg: '#fff0f3', barBg: '#ffe4ea', text: '#3a0d18', accent: '#ff4d6d' },
  mint: { key: 'mint', label: 'Mint', bg: '#eafff4', barBg: '#d7ffe9', text: '#06351f', accent: '#00b37a' },
};
