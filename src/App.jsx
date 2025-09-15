import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./index.css";
import HeaderBar from "./components/HeaderBar";
import TokenPicker from "./components/TokenPicker";
import SwapCard from "./components/SwapCard";
import BulkBuy from "./components/BulkBuy";
import SendTargets from "./components/SendTargets";
import Toast from "./components/Toast";
import {
  PROJECT_NAME,
  USDC_MINT,
  JUP_IMG,
  fetchTokenAccounts,
  fetchMetaForMints,
  fetchUsdPricesV3,
  getProvider,
  rpcCall,
  buyMany,
  sendMany,
} from "./lib/solanaJupiter";

export default function App() {
  // wallet
  const [pubkey, setPubkey] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [phantomCluster, setPhantomCluster] = useState(null);

  // balances + selection
  const [balances, setBalances] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [selectedMints, setSelectedMints] = useState(new Set());
  const [autoDust, setAutoDust] = useState(true);
  const [dustThreshold, setDustThreshold] = useState(10);

  // UI modes & collapses
  const [leftMode, setLeftMode] = useState("sell"); // "sell" | "buy" | "send"
  const [sellCollapsed, setSellCollapsed] = useState(false);
  const [buyCollapsed,  setBuyCollapsed]  = useState(false);
  const [sendCollapsed, setSendCollapsed] = useState(false);

  // BUY plan
  const [buyPlan, setBuyPlan] = useState({
    payMint: null, paySymbol: "", payDecimals: 0,
    perTokenAmount: 0,
    outMints: [], outMeta: []
  });

  // SEND plan
  const [sendPlan, setSendPlan] = useState({
    recipients: [],
    payMint: null, paySymbol: "", payDecimals: 0,
    outMint: null, outSymbol: "", outDecimals: 0,
    perRecipientOut: 0,
  });

  // GAS RESCUE
  const [gasRescueEnabled, setGasRescueEnabled] = useState(false);
  const [gasRescueToken, setGasRescueToken] = useState(null); // which token pays fees

  // toast
  const [toast, setToast] = useState({ open: false, title: "", items: [] });
  const openToast  = (title, items) => setToast({ open: true, title, items });
  const closeToast = () => setToast(t => ({ ...t, open: false }));

  const toggleMint = (m) => setSelectedMints(prev => { const n = new Set(prev); n.has(m) ? n.delete(m) : n.add(m); return n; });
  const selectAll = () => setSelectedMints(new Set(balances.map(b => b.mint)));
  const clearAll  = () => setSelectedMints(new Set());

  const selectedList = useMemo(() => balances.filter(b => selectedMints.has(b.mint)), [balances, selectedMints]);

  // load balances + metadata + prices
  const loadBalances = useCallback(async () => {
    if (!pubkey) { setBalances([]); setSelectedMints(new Set()); return; }
    setLoading(true);
    try {
      const base = await fetchTokenAccounts(pubkey);
      if (base.length === 0) { setBalances([]); setSelectedMints(new Set()); return; }

      const mints = base.map(b => b.mint);
      const [metaIndex, priceMapRaw] = await Promise.all([
        fetchMetaForMints(mints),
        fetchUsdPricesV3(mints),
      ]);

      const priceMap = { ...priceMapRaw };
      if (priceMap[USDC_MINT] == null) priceMap[USDC_MINT] = 1.0;

      const items = base
        .map(b => {
          const meta = metaIndex.get(b.mint);
          const symbol  = meta?.symbol || "";
          const name    = meta?.name   || "";
          const logoURI = meta?.logoURI || JUP_IMG(b.mint);
          const price   = priceMap[b.mint];
          const usd     = price != null ? price * b.amount : undefined;
          return { ...b, symbol, name, logoURI, price, usd, decimals: b.decimals };
        })
        .sort((a,b) => (b.usd || 0) - (a.usd || 0));

      if (autoDust) {
        setSelectedMints(new Set(items
          .filter(i => (i.usd || 0) > 0 && (i.usd || 0) < Number(dustThreshold || 0))
          .map(i => i.mint)));
      }
      setBalances(items);
    } finally {
      setLoading(false);
    }
  }, [pubkey, autoDust, dustThreshold]);

  useEffect(() => { loadBalances(); }, [loadBalances]);

  /* wallet connect/disconnect */
  const connectPhantom = async () => {
    const p = getProvider();
    if (!p) { window.open("https://phantom.app/", "_blank", "noopener,noreferrer"); return; }
    try {
      setConnecting(true);
      const { publicKey } = await p.connect();
      setPubkey(publicKey.toBase58());
      try { const st = await p.request?.({ method: "getProviderState" }); if (st?.network) setPhantomCluster(st.network); } catch {}
      p.on?.("accountChanged", (pk) => setPubkey(pk ? pk.toBase58() : null));
      p.on?.("disconnect", () => setPubkey(null));
      p.on?.("networkChanged", (net) => setPhantomCluster(net));
    } finally {
      setConnecting(false);
    }
  };
  const disconnectPhantom = async () => { try { await getProvider()?.disconnect(); } catch {} setPubkey(null); setBalances([]); setSelectedMints(new Set()); };

  const testRpc = async () => {
    try { const health = await rpcCall({ jsonrpc: "2.0", id: 1, method: "getHealth", params: [] }); alert(`RPC OK: ${health}`); }
    catch (e) { alert(`RPC error: ${e.message}`); }
  };

  // BUY action
  const doBulkBuy = async () => {
    if (gasRescueEnabled) {
      // send request to your relayer
      const res = await fetch("/api/gas-rescue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pubkey, action: "buy", plan: buyPlan, feeToken: gasRescueToken }),
      });
      const json = await res.json();
      console.log("Gas Rescue BUY response:", json);
      return;
    }

    const { payMint, payDecimals, perTokenAmount, outMints, outMeta } = buyPlan || {};
    if (!pubkey) return alert("Connect your wallet first.");
    if (!payMint) return alert("Choose a token to pay with.");
    if (!(Array.isArray(outMints) && outMints.length)) return alert("Choose tokens to buy on the left.");
    if (!(perTokenAmount > 0)) return alert("Enter a positive per-token amount.");

    const res = await buyMany({
      payMint,
      payDecimals,
      perTokenAmount,
      outMints,
      pubkey,
      slippageBps: 50,
    });

    const symIndex = Object.fromEntries((outMeta || []).map(t => [t.address, t.symbol || t.name || t.address.slice(0,6)]));
    const items = res.map(r => ({
      label: symIndex[r.outMint] || r.outMint.slice(0,6),
      ok: !!r.signature,
      signature: r.signature,
      error: r.error,
    }));
    const ok = items.filter(i => i.ok).length;
    openToast(ok ? "Successfully scooped the poop!" : "You missed to scoop the poop.", items);
  };

  // SELL-mode results -> toast
  const handleSellResults = ({ items }) => {
    const ok = (items || []).filter(i => i.ok).length;
    openToast(ok ? "Successfully scooped the poop!" : "You missed to scoop the poop.", items);
  };

  // SEND action
  const doMultiSend = async () => {
    if (gasRescueEnabled) {
      const res = await fetch("/api/gas-rescue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pubkey, action: "send", plan: sendPlan, feeToken: gasRescueToken }),
      });
      const json = await res.json();
      console.log("Gas Rescue SEND response:", json);
      return;
    }

    const { recipients, payMint, outMint, outDecimals, perRecipientOut } = sendPlan || {};
    if (!pubkey) return alert("Connect your wallet first.");
    if (!(Array.isArray(recipients) && recipients.length)) return alert("Add at least one recipient address.");
    if (!payMint) return alert("Choose a token to pay with.");
    if (!outMint) return alert("Choose what recipients receive.");
    if (!(perRecipientOut > 0)) return alert("Enter a positive per-recipient amount.");

    const res = await sendMany({
      recipients,
      payMint,
      outMint,
      outDecimals,
      perRecipientOut,
      pubkey,
      slippageBps: 50,
    });

    const items = res.map(r => ({
      label: `${r.recipient.slice(0,6)}…${r.recipient.slice(-6)}`,
      ok: !!r.signature,
      signature: r.signature,
      error: r.error,
    }));
    const ok = items.filter(i => i.ok).length;
    openToast(ok ? "Successfully scooped the poop!" : "You missed to scoop the poop.", items);
  };

  const sendDisabled =
    !pubkey ||
    !(sendPlan?.recipients?.length > 0) ||
    !sendPlan?.payMint ||
    !sendPlan?.outMint ||
    !(sendPlan?.perRecipientOut > 0);

  return (
    <div className="app">
      <HeaderBar
        phantomCluster={phantomCluster}
        pubkey={pubkey}
        onConnect={connectPhantom}
        onDisconnect={disconnectPhantom}
        onTestRpc={testRpc}
        connecting={connecting}
      />

      <main className="container">
        <section className="card">
          <div className="note" style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between"}}>
            <span>Wallet network: <b>{phantomCluster || "unknown"}</b></span>

            <div style={{display:"flex",gap:8}}>
              <button className={`btn ${leftMode==='sell'?'btn-primary':''}`} onClick={()=>setLeftMode('sell')}>Sell</button>
              <button className={`btn ${leftMode==='buy'?'btn-primary':''}`}  onClick={()=>setLeftMode('buy')}>Buy multiple</button>
              <button className={`btn ${leftMode==='send'?'btn-primary':''}`} onClick={()=>setLeftMode('send')}>Send</button>
            </div>
          </div>

          <div className="grid">
            {/* Left column */}
            <div>
              {leftMode === "sell" && (
                <TokenPicker
                  balances={balances}
                  loading={loading}
                  selectedMints={selectedMints}
                  toggleMint={toggleMint}
                  selectAll={selectAll}
                  clearAll={clearAll}
                  autoDust={autoDust}
                  setAutoDust={setAutoDust}
                  dustThreshold={dustThreshold}
                  setDustThreshold={setDustThreshold}
                  pubkey={pubkey}
                  onRefresh={loadBalances}
                  collapsed={sellCollapsed}
                  onToggleCollapse={()=>setSellCollapsed(v=>!v)}
                />
              )}
              {leftMode === "buy" && (
                <BulkBuy
                  onTargetsChange={(patch)=>setBuyPlan(prev => ({...prev, ...patch}))}
                  collapsed={buyCollapsed}
                  onToggleCollapse={()=>setBuyCollapsed(v=>!v)}
                />
              )}
              {leftMode === "send" && (
                <SendTargets
                  collapsed={sendCollapsed}
                  onToggleCollapse={()=>setSendCollapsed(v=>!v)}
                  onChange={(recips)=>setSendPlan(prev => ({...prev, recipients: recips}))}
                />
              )}

              {/* Gas Rescue UI */}
              <div className="panel mt-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={gasRescueEnabled}
                    onChange={(e)=>setGasRescueEnabled(e.target.checked)}
                  />
                  Enable Gas Rescue (relayer pays SOL fees)
                </label>

                {gasRescueEnabled && (
                  <select
                    className="input mt-2"
                    value={gasRescueToken?.mint || ""}
                    onChange={(e)=>{
                      const token = balances.find(t => t.mint === e.target.value);
                      setGasRescueToken(token);
                    }}
                  >
                    <option value="">Select token for fees</option>
                    {balances.map(t => (
                      <option key={t.mint} value={t.mint}>
                        {t.symbol} ({t.name})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Right: action card */}
            <SwapCard
              mode={leftMode}
              selectedList={leftMode==='sell' ? selectedList : []}
              pubkey={pubkey}
              onPrimary={leftMode==='buy' ? doBulkBuy : (leftMode==='send' ? doMultiSend : undefined)}
              primaryLabel={
                leftMode==='buy'
                  ? `Buy ${buyPlan?.outMints?.length || 0} token${(buyPlan?.outMints?.length||0)===1?"":"s"}`
                  : leftMode==='send'
                    ? `Send to ${sendPlan?.recipients?.length || 0}`
                    : undefined
              }
              primaryDisabled={leftMode==='buy'
                ? (!pubkey || !buyPlan?.payMint || !(buyPlan?.perTokenAmount > 0) || !(buyPlan?.outMints?.length > 0))
                : leftMode==='send'
                  ? sendDisabled
                  : undefined
              }
              buyPlan={buyPlan}
              onBuyConfigChange={(patch)=>setBuyPlan(prev => ({...prev, ...patch}))}
              sendPlan={sendPlan}
              onSendConfigChange={(patch)=>setSendPlan(prev => ({...prev, ...patch}))}
              onResults={handleSellResults}
            />
          </div>
        </section>
      </main>

      <footer className="footer">© {new Date().getFullYear()} {PROJECT_NAME}. Built on Solana. Routes by Jupiter.</footer>

      <Toast open={toast.open} title={toast.title} items={toast.items} onClose={closeToast} />
    </div>
  );
}
