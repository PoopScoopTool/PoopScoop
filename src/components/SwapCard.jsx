import React, { useEffect, useMemo, useRef, useState } from "react";
import TokenImg from "./TokenImg";
import {
  TAGLINE,
  TOKENS_SEARCH_V2,
  POOPSCOOP_MINT,
  FEE_BPS_OTHER,
  FEE_BPS_POOP,
  fetchJsonWithTimeout,
  formatUsd,
  swapToken,
  sleep,
  USDC_MINT,
  SOL_MINT,
  JUP_IMG,
  fetchPopularTokens,
} from "../lib/solanaJupiter";

const SOL_DEF  = { address: SOL_MINT,  symbol: "SOL",  name: "Solana", decimals: 9,  logoURI: JUP_IMG(SOL_MINT) };

export default function SwapCard({
  selectedList,
  pubkey,
  mode = "sell",                 // "sell" | "buy" | "send"
  onPrimary,                     // optional override action
  primaryLabel,                  // optional override label
  primaryDisabled,               // optional disabled state
  buyPlan,                       // used in BUY mode
  onBuyConfigChange,             // used in BUY mode
  sendPlan,                      // used in SEND mode
  onSendConfigChange,            // used in SEND mode
  onResults,                     // callback({mode, items})
}) {
  // ───────── Common helpers ─────────
  const [toPopular, setToPopular] = useState([]);
  useEffect(() => {
    let live = true;
    (async () => { try { const p = await fetchPopularTokens(); if (live) setToPopular(p); } catch {} })();
    return () => { live = false; };
  }, []);

  // ───────── SELL mode state ─────────
  const [toOpen, setToOpen] = useState(false);
  const [toQuery, setToQuery] = useState("");
  const [toToken, setToToken] = useState({ address: POOPSCOOP_MINT, symbol: "POOPSCOOP", name: "Poop Scoop", logoURI: "", _pinned: true });
  const [toFiltered, setToFiltered] = useState([]);
  const [gasAbstract, setGasAbstract] = useState(false);
  const [gasOpen, setGasOpen] = useState(false);
  const [gasQuery, setGasQuery] = useState("");
  const [gasFiltered, setGasFiltered] = useState([]);
  const [gasToken, setGasToken] = useState(null);

  const searchDebounce = useRef(null);
  const gasDebounce    = useRef(null);
  const toMint = toToken?.address || "";
  const feeBps = toMint === POOPSCOOP_MINT ? FEE_BPS_POOP : FEE_BPS_OTHER;

  const totalSelectedUsd = useMemo(
    () => selectedList.reduce((s,x)=> s + (x.usd||0), 0),
    [selectedList]
  );

  useEffect(() => {
    if (!toOpen) return;
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    const q = toQuery.trim();
    searchDebounce.current = setTimeout(async () => {
      if (!q) { setToFiltered([]); return; }
      try {
        const raw = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(q));
        const arr = Array.isArray(raw) ? raw : (raw?.tokens || raw?.data || []);
        setToFiltered(arr.map(t => ({
          address: t?.id || t?.address || t?.mint,
          symbol: t?.symbol || "",
          name: t?.name || t?.symbol,
          decimals: Number(t?.decimals ?? 0),
          logoURI: t?.icon || t?.logoURI || "",
        })).slice(0, 100));
      } catch { setToFiltered([]); }
    }, 200);
    return () => searchDebounce.current && clearTimeout(searchDebounce.current);
  }, [toQuery, toOpen]);

  useEffect(() => {
    if (!gasOpen) return;
    if (gasDebounce.current) clearTimeout(gasDebounce.current);
    const q = gasQuery.trim();
    gasDebounce.current = setTimeout(async () => {
      if (!q) { setGasFiltered([]); return; }
      try {
        const raw = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(q));
        const arr = Array.isArray(raw) ? raw : (raw?.tokens || raw?.data || []);
        setGasFiltered(arr.map(t => ({
          address: t?.id || t?.address || t?.mint,
          symbol: t?.symbol || "",
          name: t?.name || t?.symbol,
          decimals: Number(t?.decimals ?? 0),
          logoURI: t?.icon || t?.logoURI || ""
        })).slice(0, 100));
      } catch { setGasFiltered([]); }
    }, 200);
    return () => searchDebounce.current && clearTimeout(searchDebounce.current);
  }, [gasQuery, gasOpen]);

  const chooseToToken  = (tok) => { setToToken(tok); setToOpen(false); };
  const chooseGasToken = (tok) => { setGasToken(tok); setGasOpen(false); };

  const handleSwapClick = async () => {
    if (!pubkey) return alert("Connect your wallet first.");
    if (selectedList.length === 0) return alert("Select tokens to sell.");
    if (!toMint) { setToOpen(true); return; }

    const items = [];
    for (const t of selectedList) {
      if (t.mint === toMint) { console.warn(`Skip self-swap for ${t.symbol || t.mint}`); continue; }
      const decimals = Number(t.decimals || 0);
      const baseUnits = BigInt(Math.floor(Number(t.amount || 0) * (10 ** decimals))).toString();
      if (baseUnits === "0") { console.warn(`Skip 0 amount for ${t.symbol || t.mint}`); continue; }
      try {
        const sig = await swapToken({
          inMint: t.mint,
          amount: baseUnits,
          outMint: toMint,
          slippageBps: 50,
          pubkey,
          platformFeeBps: feeBps,
          swapMode: "ExactIn",
        });
        items.push({ label: `${t.symbol || t.mint.slice(0,4)} → ${toToken.symbol || toMint.slice(0,4)}`, ok: true, signature: sig });
      } catch (e) {
        items.push({ label: `${t.symbol || t.mint.slice(0,4)} → ${toToken.symbol || toMint.slice(0,4)}`, ok: false, error: e?.message || e });
      }
      await sleep(250);
    }
    onResults?.({ mode: "sell", items });
  };

  /* ───────── BUY mode state (AMM-style box) ───────── */
  const [payOpen, setPayOpen] = useState(false);
  const [payQuery, setPayQuery] = useState("");
  const [payFiltered, setPayFiltered] = useState([]);
  const [payPopular, setPayPopular] = useState([]);
  const [payToken, setPayToken] = useState(null); // explicit choice
  const [perAmount, setPerAmount] = useState("");

  useEffect(() => {
    if (mode !== "buy" && mode !== "send") return;
    let live = true;
    (async () => {
      try {
        const p = await fetchPopularTokens();
        if (!live) return;
        const solFirst = [SOL_DEF, ...p.filter(t => t.address !== SOL_MINT)];
        setPayPopular(solFirst);
      } catch {}
    })();
    return () => { live = false; };
  }, [mode]);

  useEffect(() => {
    if (mode !== "buy" && mode !== "send") return;
    const d = setTimeout(async () => {
      const q = payQuery.trim();
      if (!q) { setPayFiltered([]); return; }
      try {
        const raw = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(q));
        const arr = Array.isArray(raw) ? raw : (raw?.tokens || raw?.data || []);
        setPayFiltered(arr.map(t => ({
          address: t?.id || t?.address || t?.mint,
          symbol: t?.symbol || "",
          name: t?.name || t?.symbol,
          decimals: Number(t?.decimals ?? 0),
          logoURI: t?.icon || t?.logoURI || "",
        })).slice(0, 60));
      } catch { setPayFiltered([]); }
    }, 200);
    return () => clearTimeout(d);
  }, [payQuery, mode]);

  // PUSH up configs
  useEffect(() => {
    if (mode !== "buy") return;
    onBuyConfigChange?.({
      payMint: payToken?.address || null,
      paySymbol: payToken?.symbol || "",
      payDecimals: Number(payToken?.decimals ?? 0),
      perTokenAmount: Number(perAmount || 0),
    });
  }, [payToken, perAmount, mode, onBuyConfigChange]);

  // ───────── SEND mode state (AMM-style) ─────────
  const [recvOpen, setRecvOpen] = useState(false);
  const [recvQuery, setRecvQuery] = useState("");
  const [recvFiltered, setRecvFiltered] = useState([]);
  const [recvPopular, setRecvPopular] = useState([]);
  const [recvToken, setRecvToken] = useState(null); // recipients receive this token
  const [perRecv, setPerRecv] = useState("");

  useEffect(() => {
    if (mode !== "send") return;
    let live = true;
    (async () => { try { const p = await fetchPopularTokens(); if (live) setRecvPopular(p); } catch {} })();
    return () => { live = false; };
  }, [mode]);

  useEffect(() => {
    if (mode !== "send") return;
    const d = setTimeout(async () => {
      const q = recvQuery.trim();
      if (!q) { setRecvFiltered([]); return; }
      try {
        const raw = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(q));
        const arr = Array.isArray(raw) ? raw : (raw?.tokens || raw?.data || []);
        setRecvFiltered(arr.map(t => ({
          address: t?.id || t?.address || t?.mint,
          symbol: t?.symbol || "",
          name: t?.name || t?.symbol,
          decimals: Number(t?.decimals ?? 0),
          logoURI: t?.icon || t?.logoURI || "",
        })).slice(0, 60));
      } catch { setRecvFiltered([]); }
    }, 200);
    return () => clearTimeout(d);
  }, [recvQuery, mode]);

  useEffect(() => {
    if (mode !== "send") return;
    onSendConfigChange?.({
      payMint: payToken?.address || null,
      paySymbol: payToken?.symbol || "",
      payDecimals: Number(payToken?.decimals ?? 0),
      outMint: recvToken?.address || null,
      outSymbol: recvToken?.symbol || "",
      outDecimals: Number(recvToken?.decimals ?? 0),
      perRecipientOut: Number(perRecv || 0),
    });
  }, [payToken, recvToken, perRecv, mode, onSendConfigChange]);

  /* ───────── Render by mode ───────── */

  // BUY UI
  if (mode === "buy") {
    const n = buyPlan?.outMints?.length || 0;
    const spendSym = payToken?.symbol || (buyPlan?.paySymbol || "");
    const listPay = payQuery.trim() ? payFiltered : payPopular;

    return (
      <div className="panel">
        <div className="swap-card">
          <h2 className="headline">{TAGLINE}</h2>
          <div className="banner"><strong>Reminder:</strong> 0% on $POOPSCOOP, +0.25% on any other pair.</div>

          <div className="swap-row">
            <div className="swap-label">Pay with</div>
            <div className="swap-pill clickable" onClick={()=>setPayOpen(true)}>
              {payToken ? <TokenImg mint={payToken.address} src={payToken.logoURI} alt={payToken.symbol||"token"} /> : <span className="token-logo token-logo--blank" />}
              <div className="pill-text">{payToken?.symbol || "Select token"}</div>
            </div>
          </div>
          {payOpen && (
            <div className="dropdown dropdown-wide" style={{ marginTop: -4 }}>
              <div className="dropdown-menu">
                <div className="dropdown-search"><input className="input" placeholder="Search tokens" value={payQuery} onChange={(e)=>setPayQuery(e.target.value)} /></div>
                <div className="dropdown-list">
                  {(payQuery.trim()?payFiltered:payPopular).slice(0,80).map(tok=>(
                    <button key={tok.address} className="row row--button" onClick={()=>{ setPayToken(tok); setPayOpen(false); }}>
                      <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                      <div className="row-col"><div className="token-title">{tok.symbol||"—"} <span className="muted">· {tok.name||""}</span></div><div className="muted xs">{tok.address}</div></div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="swap-row" style={{marginTop:12}}>
            <div className="swap-label">Per token</div>
            <div className="swap-pill" style={{gap:8}}>
              <div className="pill-text" style={{display:"flex",alignItems:"center",gap:8}}>
                <input className="input input--xs" type="number" min="0" step="any" placeholder="0.0" value={perAmount} onChange={(e)=>setPerAmount(e.target.value)} style={{width:120}} />
                <div className="muted xs" style={{whiteSpace:"nowrap"}}>{spendSym || "token"}</div>
              </div>
            </div>
          </div>

          <div className="summary" style={{marginTop:8}}>
            Will buy <b>{n}</b> token{n===1?"":"s"}{perAmount ? <> at <b>{perAmount} {spendSym || "token"}</b> each</> : ""}.
          </div>

          <button className="btn btn-cta" disabled={primaryDisabled} onClick={onPrimary}>
            {primaryLabel || (n ? `Buy ${n} token${n===1?"":"s"}` : "Buy")}
          </button>
          <div className="note center">0% on $POOPSCOOP • +0.25% on others</div>
        </div>
      </div>
    );
  }

  // SEND UI
  if (mode === "send") {
    const n = sendPlan?.recipients?.length || 0;
    const paySym  = payToken?.symbol  || sendPlan?.paySymbol || "";
    const recvSym = recvToken?.symbol || sendPlan?.outSymbol || "";
    const listPay  = payQuery.trim()  ? payFiltered  : payPopular;
    const listRecv = recvQuery.trim() ? recvFiltered : recvPopular;

    return (
      <div className="panel">
        <div className="swap-card">
          <h2 className="headline">{TAGLINE}</h2>
          <div className="banner"><strong>Reminder:</strong> 0% on $POOPSCOOP, +0.25% on any other pair.</div>

          <div className="swap-row">
            <div className="swap-label">Pay with</div>
            <div className="swap-pill clickable" onClick={()=>setPayOpen(true)}>
              {payToken ? <TokenImg mint={payToken.address} src={payToken.logoURI} alt={payToken.symbol||"token"} /> : <span className="token-logo token-logo--blank" />}
              <div className="pill-text">{payToken?.symbol || "Select token"}</div>
            </div>
          </div>
          {payOpen && (
            <div className="dropdown dropdown-wide" style={{ marginTop: -4 }}>
              <div className="dropdown-menu">
                <div className="dropdown-search"><input className="input" placeholder="Search tokens" value={payQuery} onChange={(e)=>setPayQuery(e.target.value)} /></div>
                <div className="dropdown-list">
                  {listPay.slice(0,80).map(tok=>(
                    <button key={tok.address} className="row row--button" onClick={()=>{ setPayToken(tok); setPayOpen(false); }}>
                      <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                      <div className="row-col"><div className="token-title">{tok.symbol||"—"} <span className="muted">· {tok.name||""}</span></div><div className="muted xs">{tok.address}</div></div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="swap-row" style={{marginTop:12}}>
            <div className="swap-label">Recipient gets</div>
            <div className="swap-pill clickable" onClick={()=>setRecvOpen(true)}>
              {recvToken ? <TokenImg mint={recvToken.address} src={recvToken.logoURI} alt={recvToken.symbol||"token"} /> : <span className="token-logo token-logo--blank" />}
              <div className="pill-text">{recvToken?.symbol || "Select token"}</div>
            </div>
          </div>
          {recvOpen && (
            <div className="dropdown dropdown-wide" style={{ marginTop: -4 }}>
              <div className="dropdown-menu">
                <div className="dropdown-search"><input className="input" placeholder="Search tokens" value={recvQuery} onChange={(e)=>setRecvQuery(e.target.value)} /></div>
                <div className="dropdown-list">
                  {listRecv.slice(0,80).map(tok=>(
                    <button key={tok.address} className="row row--button" onClick={()=>{ setRecvToken(tok); setRecvOpen(false); }}>
                      <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                      <div className="row-col"><div className="token-title">{tok.symbol||"—"} <span className="muted">· {tok.name||""}</span></div><div className="muted xs">{tok.address}</div></div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="swap-row" style={{marginTop:12}}>
            <div className="swap-label">Per recipient</div>
            <div className="swap-pill" style={{gap:8}}>
              <div className="pill-text" style={{display:"flex",alignItems:"center",gap:8}}>
                <input className="input input--xs" type="number" min="0" step="any" placeholder="0.0" value={perRecv} onChange={(e)=>setPerRecv(e.target.value)} style={{width:140}} />
                <div className="muted xs" style={{whiteSpace:"nowrap"}}>{recvSym || "token"}</div>
              </div>
            </div>
          </div>

          <div className="summary" style={{marginTop:8}}>
            Will send to <b>{n}</b> recipient{n===1?"":"s"}{perRecv ? <> • each gets <b>{perRecv} {recvSym || "token"}</b></> : ""}.
          </div>

          <button className="btn btn-cta" disabled={primaryDisabled} onClick={onPrimary}>
            {primaryLabel || (n ? `Send to ${n}` : "Send")}
          </button>
          <div className="note center">ExactOut delivery to recipients’ ATAs • 0% on $POOPSCOOP • +0.25% on others</div>
        </div>
      </div>
    );
  }

  // SELL-mode UI (unchanged aside from helpers)
  const showList = toQuery.trim() ? toFiltered : toPopular;

  return (
    <div className="panel">
      <div className="swap-card">
        <h2 className="headline">{TAGLINE}</h2>
        <div className="banner"><strong>Reminder:</strong> 0% on $POOPSCOOP, +0.25% on any other pair.</div>

        <div className="swap-row">
          <div className="swap-label">Selling</div>
          <div className="swap-pill">
            <div className="pill-logo">🧺</div>
            <div className="pill-text">
              {selectedList.length ? `${selectedList.length} tokens` : "Select tokens"}
              <div className="muted xs">≈ {formatUsd(totalSelectedUsd)}</div>
            </div>
          </div>
        </div>

        <div className="swap-sep"><div className="swap-arrows">⇅</div></div>

        <div className="swap-row">
          <div className="swap-label">Buying</div>
          <div className="swap-pill clickable" onClick={()=>setToOpen(true)}>
            {toMint ? <TokenImg mint={toMint} src={toToken?.logoURI} alt={toToken?.symbol || "token"} /> : <span className="token-logo token-logo--blank" />}
            <div className="pill-text">{toToken?.symbol || (toMint ? `${toMint.slice(0,6)}…${toMint.slice(-6)}` : "Select token")}</div>
          </div>
        </div>

        {toOpen && (
          <div className="dropdown dropdown-wide" style={{ marginTop: -4 }}>
            <div className="dropdown-menu">
              <div className="dropdown-search">
                <input className="input" placeholder="Search Jupiter tokens (symbol/name/mint)" value={toQuery} onChange={(e)=>setToQuery(e.target.value)} />
              </div>
              <div className="dropdown-list">
                <button className="row row--button" onClick={()=>{ setToToken({address:POOPSCOOP_MINT,symbol:"POOPSCOOP",name:"Poop Scoop",logoURI:"",_pinned:true}); setToOpen(false); }}>
                  <span className="token-logo token-logo--blank" />
                  <div className="row-col">
                    <div className="token-title">$POOPSCOOP <span className="muted">· 0% fee</span></div>
                    <div className="muted xs">{POOPSCOOP_MINT}</div>
                  </div>
                </button>
                {showList.length===0 && <div className="dropdown-empty">Type to search tokens…</div>}
                {showList.slice(0,80).map(tok=>(
                  <button key={tok.address} className="row row--button" onClick={()=>{ setToToken(tok); setToOpen(false); }}>
                    <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                    <div className="row-col">
                      <div className="token-title">{tok.symbol||"—"} <span className="muted">· {tok.name||""}</span></div>
                      <div className="muted xs">{tok.address}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="gas-row">
          <label className="check"><input type="checkbox" checked={gasAbstract} onChange={(e)=>setGasAbstract(e.target.checked)} /><span>Pay gas with a token (server relayer)</span></label>
          <div className={`dropdown ${!gasAbstract ? "disabled" : ""}`}>
            <button className="dropdown-toggle small" disabled={!gasAbstract} onClick={()=>setGasOpen(v=>!v)}>
              {gasToken?.symbol || gasToken?.address ? (gasToken.symbol || `${gasToken.address.slice(0,6)}…${gasToken.address.slice(-6)}`) : "Choose gas token"}
            </button>
            {gasOpen && gasAbstract && (
              <div className="dropdown-menu">
                <div className="dropdown-search"><input className="input" placeholder="Search tokens" value={gasQuery} onChange={(e)=>setGasQuery(e.target.value)} /></div>
                <div className="dropdown-list">
                  {gasFiltered.length===0 && <div className="dropdown-empty">Type to search tokens…</div>}
                  {gasFiltered.slice(0,60).map(tok=>(
                    <button key={tok.address} className="row row--button" onClick={()=>{ setGasToken(tok); setGasOpen(false); }}>
                      <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                      <div className="row-col"><div className="token-title">{tok.symbol||"—"} <span className="muted">· {tok.name||""}</span></div><div className="muted xs">{tok.address}</div></div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {gasAbstract && <div className="note">Requires a relayer to prepay SOL and charge your chosen token. Local build opens normal Jupiter swaps.</div>}

        <button className="btn btn-cta" onClick={onPrimary ?? handleSwapClick} disabled={primaryDisabled}>
          {primaryLabel || "Swap"}
        </button>
        <div className="note center">0% on $POOPSCOOP • +0.25% on others</div>
      </div>
    </div>
  );
}
