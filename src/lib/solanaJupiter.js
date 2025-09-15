// src/lib/solanaJupiter.js
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
// ⛔️ DO NOT import from "@solana/spl-token" here — we lazy-import it below.

/* ───────────────────────── Config / constants ───────────────────────── */
export const PROJECT_NAME = "Poop Scoop";
export const TAGLINE = "Scoop your junk tokens. Flush into $POOPSCOOP — or anything on Jupiter.";

export const FEE_BPS_OTHER = 25; // 0.25%
export const FEE_BPS_POOP  = 0;  // 0%
export const POOPSCOOP_MINT = "POOPSc00pPOOPSc00pPOOPSc00pPOOPSc00pPOOP";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzyoJb6vNgoDo4gXkXWXLg";
export const SOL_MINT  = "So11111111111111111111111111111111111111112";

export const TOKEN_PROGRAM_ID      = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

/** Prefer a private RPC in .env, else public mainnet so you always see something. */
const RPCS = [
  import.meta.env?.VITE_RPC_1,
  "https://api.mainnet-beta.solana.com",
].filter(Boolean);

/* Jupiter official endpoints */
export const PRICE_V3         = (idsCsv) => `https://lite-api.jup.ag/price/v3?ids=${encodeURIComponent(idsCsv)}`; // data[mint].usdPrice
export const TOKENS_SEARCH_V2 = (q)      => `https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`;
export const JUP_IMG          = (mint, px=64) => `https://img.jup.ag/${px}/${mint}.png`;

/* ───────────────────────── utils ───────────────────────── */
export async function rpcCall(payload) {
  for (const url of RPCS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) continue;
      const j = await res.json();
      if (j?.result !== undefined) return j.result;
    } catch { /* try next */ }
  }
  throw new Error("All RPC endpoints failed");
}

export const formatUsd = (v) =>
  v == null ? "—" : new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(v);
export const formatAmt = (v, d = 6) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: d }).format(v);

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function fetchJsonWithTimeout(url, ms = 8000) {
  if (!url) throw new Error("Bad URL");
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
      mode: "cors",
      credentials: "omit",
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

export function normTokenV2(t) {
  const address = t?.id || t?.address || t?.mint;
  return {
    address,
    symbol: t?.symbol || "",
    name:   t?.name   || t?.symbol || address,
    decimals: Number(t?.decimals ?? 0),
    logoURI: t?.icon || t?.logoURI || (address ? JUP_IMG(address) : ""),
  };
}

/* “Popular” list (light stand-in) */
export async function fetchPopularTokens() {
  const staples = [SOL_MINT, USDC_MINT].filter(Boolean);
  const data = await fetchJsonWithTimeout(PRICE_V3(staples.join(","))).catch(()=>({}));
  const arr = Object.keys(data?.data||{}).map(m => ({
    address: m,
    symbol: m===SOL_MINT?"SOL":(m===USDC_MINT?"USDC":""),
    name: "",
    decimals: 9,
    logoURI: JUP_IMG(m)
  }));
  return [
    { address: SOL_MINT, symbol: "SOL", name: "Solana", decimals: 9, logoURI: JUP_IMG(SOL_MINT) },
    ...arr.filter(a => a.address !== SOL_MINT)
  ];
}

/* token image component uses this provider check */
export const getProvider = () => (window?.phantom?.solana ?? window?.solana)?.isPhantom ? (window?.phantom?.solana ?? window?.solana) : null;

function* chunk(arr, n) { for (let i = 0; i < arr.length; i += n) yield arr.slice(i, i + n); }

/* balances + meta + price (used by App) */
export async function fetchTokenAccounts(owner) {
  const byProg = async (programId) => {
    const res = await rpcCall({
      jsonrpc: "2.0",
      id: 1,
      method: "getTokenAccountsByOwner",
      params: [ owner, { programId }, { commitment: "confirmed", encoding: "jsonParsed" } ],
    });
    return res?.value || [];
  };
  const accounts = [ ...(await byProg(TOKEN_PROGRAM_ID)), ...(await byProg(TOKEN_2022_PROGRAM_ID)) ];
  const out = [];
  for (const a of accounts) {
    const info = a?.account?.data?.parsed?.info; if (!info) continue;
    const mint = info.mint;
    const ta   = info.tokenAmount;
    const raw  = ta?.amount ?? "0";
    if (raw === "0") continue;
    const decimals = ta?.decimals ?? 0;
    const amount   = Number(raw) / 10 ** decimals;
    out.push({ mint, amount, decimals });
  }
  return out;
}

export async function fetchMetaForMints(mints) {
  const ids = [...new Set(mints)].filter(Boolean);
  const out = new Map();
  const CONCURRENCY = 6;
  let next = 0;

  async function worker() {
    while (next < ids.length) {
      const i = next++; const mint = ids[i];
      try {
        const j = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(mint));
        const arr = Array.isArray(j) ? j : (j?.tokens || j?.data || []);
        const rec = arr.find(t => (t?.id || t?.address || t?.mint) === mint) || arr[0];
        if (rec) out.set(mint, normTokenV2(rec));
      } catch {}
      await sleep(60);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));
  return out; // Map<mint, meta>
}

export async function fetchUsdPricesV3(mints) {
  const ids = [...new Set(mints)].filter(Boolean);
  if (ids.length === 0) return {};
  const out = {};
  for (const group of chunk(ids, 50)) {
    try {
      const j = await fetchJsonWithTimeout(PRICE_V3(group.join(",")));
      const data = j?.data || j || {};
      for (const [mint, rec] of Object.entries(data)) {
        const usd = Number(rec?.usdPrice);
        if (Number.isFinite(usd)) out[mint] = usd;
      }
    } catch {}
    await sleep(120);
  }
  return out; // { mint: usdPrice }
}

/* ───────────────────────── Jupiter swap helpers ───────────────────────── */
function b64ToU8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function decodeSwapTx(b64) {
  const bytes = b64ToU8(b64);
  try { return { v0: VersionedTransaction.deserialize(bytes) }; } catch {}
  try { return { legacy: Transaction.from(bytes) }; } catch {}
  throw new Error("Failed to decode Jupiter swapTransaction");
}
function atomicFromFloat(n, decimals) {
  const s = String(n);
  const [i, f=""] = s.split(".");
  const padded = (i + f.padEnd(decimals, "0")).replace(/[^\d]/g,"");
  return BigInt(padded.slice(0, i.length + decimals) || "0").toString();
}

/**
 * Build + sign + SEND via wallet RPC.
 * Accepts swapMode ('ExactIn'|'ExactOut') and destinationTokenAccount for swap-and-send.
 */
export async function swapToken({
  inMint, amount, outMint, slippageBps, pubkey,
  platformFeeBps,
  swapMode = "ExactIn",
  destinationTokenAccount = undefined
}) {
  // 1) Quote
  const quoteUrl = new URL("https://quote-api.jup.ag/v6/quote");
  quoteUrl.searchParams.set("inputMint", inMint);
  quoteUrl.searchParams.set("outputMint", outMint);
  quoteUrl.searchParams.set("amount", amount);
  quoteUrl.searchParams.set("slippageBps", String(slippageBps));
  quoteUrl.searchParams.set("onlyDirectRoutes", "false");
  if (swapMode) quoteUrl.searchParams.set("swapMode", swapMode);

  const quote = await fetchJsonWithTimeout(quoteUrl.toString(), 15000);
  if (!quote?.routePlan?.length) throw new Error("No route");

  // 2) Build swap tx
  const body = {
    quoteResponse: quote,
    userPublicKey: pubkey,
    wrapAndUnwrapSol: true,
    platformFeeBps,
  };
  if (destinationTokenAccount) body.destinationTokenAccount = destinationTokenAccount;

  const swapRes = await (await fetch("https://quote-api.jup.ag/v6/swap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })).json();

  const swapTxB64 = swapRes?.swapTransaction;
  if (!swapTxB64) throw new Error("swapTransaction missing");

  // 3) Decode
  const decoded = decodeSwapTx(swapTxB64);

  // 4) Sign + SEND via wallet
  const wallet = getProvider();
  if (!wallet) throw new Error("Wallet not found");
  if (wallet.signAndSendTransaction) {
    const res = await wallet.signAndSendTransaction(decoded.v0 ?? decoded.legacy, { preflightCommitment: "confirmed" });
    return typeof res === "string" ? res : res?.signature;
  } else {
    const signed = await wallet.signTransaction(decoded.v0 ?? decoded.legacy);
    const sig = await wallet.sendRawTransaction(signed.serialize(), { skipPreflight: false, preflightCommitment: "confirmed" });
    return sig;
  }
}

/* ───────────────────────── Multi-buy ───────────────────────── */
export async function buyMany({ payMint, payDecimals, perTokenAmount, outMints, pubkey, slippageBps }) {
  const results = [];
  const amountIn = atomicFromFloat(perTokenAmount, payDecimals);
  for (const outMint of outMints) {
    try {
      const sig = await swapToken({
        inMint: payMint,
        amount: amountIn,
        outMint,
        slippageBps,
        pubkey,
        platformFeeBps: outMint === POOPSCOOP_MINT ? FEE_BPS_POOP : FEE_BPS_OTHER,
        swapMode: "ExactIn",
      });
      results.push({ outMint, signature: sig });
    } catch (e) {
      results.push({ outMint, error: e?.message || String(e) });
    }
    await sleep(250);
  }
  return results;
}

/* ───────────────────────── Multi-send ───────────────────────── */
async function getMintProgramIdStr(mint) {
  const info = await rpcCall({
    jsonrpc: "2.0",
    id: 1,
    method: "getAccountInfo",
    params: [ mint, { commitment: "confirmed", encoding: "jsonParsed" } ],
  });
  const owner = info?.value?.owner || TOKEN_PROGRAM_ID;
  return owner;
}

/** ensure recipient ATA exists (idempotent tx; succeeds if already exists) */
async function ensureRecipientAtaTx({ payer, recipient, mint, programIdStr }) {
  // Lazy-load @solana/spl-token so Buffer/polyfills are ready
  let getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction;
  try {
    const m = await import("@solana/spl-token");
    getAssociatedTokenAddressSync = m.getAssociatedTokenAddressSync;
    createAssociatedTokenAccountIdempotentInstruction = m.createAssociatedTokenAccountIdempotentInstruction;
  } catch {
    throw new Error("The Send feature needs '@solana/spl-token'. Run: npm i @solana/spl-token");
  }

  const mintPk  = new PublicKey(mint);
  const ownerPk = new PublicKey(recipient);
  const payerPk = new PublicKey(payer);
  const programId = new PublicKey(programIdStr);

  const ata = getAssociatedTokenAddressSync(mintPk, ownerPk, false, programId);

  const ix = createAssociatedTokenAccountIdempotentInstruction(
    payerPk, ata, ownerPk, mintPk, programId
  );

  const bh = await rpcCall({
    jsonrpc: "2.0",
    id: 1,
    method: "getLatestBlockhash",
    params: [{ commitment: "confirmed" }],
  });

  const tx = new Transaction({ feePayer: payerPk, recentBlockhash: bh?.value?.blockhash });
  tx.add(ix);
  return { tx, ata: ata.toBase58() };
}

/** swap-and-send ExactOut to each recipient’s ATA */
export async function sendMany({
  recipients,
  payMint,
  outMint,
  outDecimals,
  perRecipientOut,
  pubkey,
  slippageBps = 50,
}) {
  const results = [];
  const outAtomic = atomicFromFloat(perRecipientOut, outDecimals);

  const programIdStr = await getMintProgramIdStr(outMint).catch(()=>TOKEN_PROGRAM_ID);

  for (const recipient of recipients) {
    try {
      // 1) ensure ATA
      const { tx, ata } = await ensureRecipientAtaTx({
        payer: pubkey,
        recipient,
        mint: outMint,
        programIdStr,
      });

      const wallet = getProvider();
      if (!wallet) throw new Error("Wallet not found");
      const sig1 = await wallet.signAndSendTransaction ? (
        await wallet.signAndSendTransaction(tx, { preflightCommitment: "confirmed" })
      ) : (
        await (async () => {
          const signed = await wallet.signTransaction(tx);
          return await wallet.sendRawTransaction(signed.serialize(), { skipPreflight: false, preflightCommitment: "confirmed" });
        })()
      );
      if (!sig1) console.warn("ATA ensure tx missing sig (maybe wallet returned void)");

      // 2) swap → destination ATA
      const sig2 = await swapToken({
        inMint: payMint,
        amount: outAtomic,              // with ExactOut this is desired OUTPUT
        outMint,
        slippageBps,
        pubkey,
        platformFeeBps: outMint === POOPSCOOP_MINT ? FEE_BPS_POOP : FEE_BPS_OTHER,
        swapMode: "ExactOut",
        destinationTokenAccount: ata,
      });

      results.push({ recipient, signature: sig2 });
    } catch (e) {
      results.push({ recipient, error: e?.message || String(e) });
    }
    await sleep(250);
  }

  return results;
}
