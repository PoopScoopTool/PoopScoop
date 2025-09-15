import React, { useMemo, useState } from "react";
import TokenImg from "./TokenImg";
import { formatUsd, formatAmt } from "../lib/solanaJupiter";

export default function TokenPicker({
  balances,
  loading,
  selectedMints,
  toggleMint,
  selectAll,
  clearAll,
  autoDust,
  setAutoDust,
  dustThreshold,
  setDustThreshold,
  pubkey,
  onRefresh,
  collapsed,
  onToggleCollapse,
}) {
  const [pickerSearch, setPickerSearch] = useState("");

  const filteredBalances = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return balances;
    return balances.filter(b =>
      `${b.symbol||""} ${b.name||""} ${b.mint}`.toLowerCase().includes(q)
    );
  }, [pickerSearch, balances]);

  const selectedList = useMemo(
    () => balances.filter(b => selectedMints.has(b.mint)),
    [balances, selectedMints]
  );
  const totalSelectedUsd = useMemo(
    () => selectedList.reduce((s,x)=> s + (x.usd||0), 0),
    [selectedList]
  );

  return (
    <div className="panel">
      <div className="picker-head">
        <label className="check">
          <input
            type="checkbox"
            checked={autoDust}
            onChange={(e)=>setAutoDust(e.target.checked)}
          />
          <span>Auto-select tokens &lt; $</span>
          <input
            type="number"
            min="0"
            className="input input--xs"
            value={dustThreshold}
            onChange={(e)=>setDustThreshold(e.target.value)}
            disabled={!autoDust}
          />
        </label>

        <div className="controls-right">
          <button className="btn" onClick={selectAll}>Select all</button>
          <button className="btn" onClick={clearAll}>Clear</button>
          <button className="btn" onClick={onRefresh}>Refresh</button>
          {/* Collapse only the search/list area */}
          <button
            className="btn"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand list" : "Collapse list"}
            aria-label="Toggle list"
          >
            {collapsed ? "▼" : "▲"}
          </button>
        </div>
      </div>

      {/* Collapsible search + list */}
      {!collapsed && (
        <div className="dropdown">
          <div className="dropdown-menu" style={{ display: "block" }}>
            <div className="dropdown-search">
              <input
                className="input"
                placeholder="Search tokens (symbol/name/mint)"
                value={pickerSearch}
                onChange={(e)=>setPickerSearch(e.target.value)}
              />
            </div>

            <div className="dropdown-list">
              {loading && <div className="dropdown-empty">Loading balances…</div>}
              {!loading && balances.length===0 && (
                <div className="dropdown-empty">
                  {pubkey ? "No SPL balances found." : "Connect a wallet to view tokens."}
                </div>
              )}
              {!loading && filteredBalances.map(b => (
                <label className="row" key={b.mint}>
                  <input
                    type="checkbox"
                    checked={selectedMints.has(b.mint)}
                    onChange={()=>toggleMint(b.mint)}
                  />
                  <TokenImg mint={b.mint} src={b.logoURI} alt={b.symbol||"token"} />
                  <div className="row-col">
                    <div className="token-title">
                      {b.symbol || "—"}{" "}
                      <span className="muted">· {b.name || `${b.mint.slice(0,4)}…${b.mint.slice(-4)}`}</span>
                    </div>
                    <div className="muted xs">
                      {formatAmt(b.amount)} • {b.price != null ? `$${formatAmt(b.price,6)}` : "—"} • {formatUsd(b.usd)}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* selected chips */}
      {selectedList.length > 0 && (
        <div className="selected-chips">
          {selectedList.map(t => (
            <div key={t.mint} className="chip">
              <TokenImg mint={t.mint} src={t.logoURI} alt={t.symbol||"token"} />
              <span>{t.symbol || t.mint.slice(0,4)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="summary">
        Selected: <strong>{selectedList.length}</strong> tokens · Total ≈ <strong>{formatUsd(totalSelectedUsd)}</strong>
      </div>
    </div>
  );
}
