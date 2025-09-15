// src/lib/useJupiterTokens.js
import * as React from "react";

// ---- Core mints
const SOL  = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const JUP  = "JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoYw8PPV8sxDp8gY4pPB7qWj";
const WETH = "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs";
const WBTC = "BTCuMQkcyVbQUL1L68huZt4JdeNeY8aK981ZxC6B8Zx";

// ---- Endpoints
const PRIMARY   = "https://quote-api.jup.ag/v6/tokens";
const FALLBACKS = [
  "https://tokens.jup.ag/tokens?tags=verified,community",
  "https://cache.jup.ag/tokens",
];

// ---- Minimal offline list
const OFFLINE = [
  { address: SOL,  symbol: "SOL",  name: "Solana", decimals: 9, logoURI: "" },
  { address: USDC, symbol: "USDC", name: "USD Coin", decimals: 6, logoURI: "" },
  { address: USDT, symbol: "USDT", name: "Tether USD", decimals: 6, logoURI: "" },
  { address: JUP,  symbol: "JUP",  name: "Jupiter", decimals: 6, logoURI: "" },
  { address: BONK, symbol: "BONK", name: "Bonk", decimals: 5, logoURI: "" },
  { address: WETH, symbol: "WETH", name: "Wrapped Ether (Wormhole)", decimals: 8, logoURI: "" },
  { address: WBTC, symbol: "WBTC", name: "Wrapped BTC (Wormhole)", decimals: 8, logoURI: "" },
];

// normalize various shapes to a common token object
function normalize(raw) {
  return (Array.isArray(raw) ? raw : Object.values(raw || {}))
    .map((t) => ({
      address: t.address || t.mint || t.mintAddress,
      symbol:  t.symbol  || t.ticker || "",
      name:    t.name    || t.symbol || "",
      decimals: typeof t.decimals === "number"
        ? t.decimals
        : (t.tokenProgram?.decimals ?? 9),
      logoURI: t.logoURI || t.logo || t.logoUrl || "",
    }))
    .filter((t) => t.address && t.symbol);
}

// ======================= module-level cache =======================
const TTL = 5 * 60 * 1000; // 5 minutes
let cache = { tokens: [], usingOffline: false, loading: false, error: null, ts: 0 };
let inflight = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

async function fetchWithFallbacks() {
  const urls = [PRIMARY, ...FALLBACKS];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const tokens = normalize(data);
      if (tokens.length) return { tokens, usingOffline: false };
    } catch { /* try next */ }
  }
  return { tokens: OFFLINE, usingOffline: true };
}

async function ensureData(force = false) {
  const fresh = Date.now() - cache.ts < TTL && cache.tokens.length > 0;
  if (!force && (fresh || inflight)) return inflight || cache;

  cache.loading = true;
  notify();

  inflight = (async () => {
    try {
      const { tokens, usingOffline } = await fetchWithFallbacks();

      // ensure SOL present
      if (!tokens.find((x) => x.address === SOL)) {
        tokens.unshift({ address: SOL, symbol: "SOL", name: "Solana", decimals: 9, logoURI: "" });
      }

      cache = { tokens, usingOffline, loading: false, error: null, ts: Date.now() };
    } catch (e) {
      cache = { tokens: OFFLINE, usingOffline: true, loading: false, error: e, ts: Date.now() };
    } finally {
      inflight = null;
      notify();
    }
    return cache;
  })();

  return inflight;
}

// ======================= public hook =======================
export function useJupiterTokens({ force = false } = {}) {
  // subscribe plumbing
  const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
  const getSnapshot = () => cache;
  const getServerSnapshot = () => cache;

  // React 18 safe store; fallback if not present
  const useSync = React.useSyncExternalStore || ((sub, get) => {
    const [snap, setSnap] = React.useState(get());
    React.useEffect(() => sub(() => setSnap(get())), []);
    return snap;
  });

  const snap = useSync(subscribe, getSnapshot, getServerSnapshot);

  React.useEffect(() => { ensureData(force); }, [force]);

  return snap; // { tokens, usingOffline, loading, error, ts }
}

// optional manual refresh
export async function refreshJupiterTokens() {
  await ensureData(true);
  return cache;
}
