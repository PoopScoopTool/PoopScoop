import React, { useEffect, useMemo, useRef, useState } from "react";
import TokenImg from "./TokenImg";
import {
  TOKENS_SEARCH_V2, fetchJsonWithTimeout, normTokenV2, fetchPopularTokens
} from "../lib/solanaJupiter";

export default function BulkBuy({ onTargetsChange, collapsed, onToggleCollapse }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [popular, setPopular] = useState([]);
  const [selected, setSelected] = useState(new Map()); // mint -> token meta
  const deb = useRef(null);

  // popular when empty
  useEffect(() => {
    let live = true;
    (async () => {
      try { const p = await fetchPopularTokens(); if (live) setPopular(p); } catch {}
    })();
    return () => { live = false; };
  }, []);

  // search
  useEffect(() => {
    if (deb.current) clearTimeout(deb.current);
    const q = query.trim();
    deb.current = setTimeout(async () => {
      if (!q) { setResults([]); return; }
      try {
        const raw = await fetchJsonWithTimeout(TOKENS_SEARCH_V2(q));
        const arr = Array.isArray(raw) ? raw : (raw?.tokens || raw?.data || []);
        setResults(arr.map(normTokenV2).slice(0, 80));
      } catch { setResults([]); }
    }, 200);
    return () => deb.current && clearTimeout(deb.current);
  }, [query]);

  const toggleMint = (tok) => {
    setSelected(prev => {
      const n = new Map(prev);
      if (n.has(tok.address)) n.delete(tok.address);
      else n.set(tok.address, tok);
      return n;
    });
  };

  const selectedArr = useMemo(() => Array.from(selected.values()), [selected]);
  const list = query.trim() ? results : popular;

  // push targets up to App
  useEffect(() => {
    onTargetsChange?.({
      outMints: selectedArr.map(t => t.address),
      outMeta: selectedArr,
    });
  }, [selectedArr, onTargetsChange]);

  return (
    <div className="panel">
      <div className="picker-head" style={{justifyContent:"space-between"}}>
        <div className="check" style={{gap:8}}>
          <span style={{fontWeight:600}}>Buy multiple</span>
        </div>
        <div className="controls-right">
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

      {/* Selected chips */}
      {selectedArr.length > 0 && (
        <div className="selected-chips">
          {selectedArr.map(t => (
            <div className="chip" key={t.address} title={t.name || t.symbol}>
              <TokenImg mint={t.address} src={t.logoURI} alt={t.symbol||"token"} />
              <span>{t.symbol || t.address.slice(0,4)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible search + list */}
      {!collapsed && (
        <div className="dropdown dropdown-wide">
          <div className="dropdown-menu" style={{display:"block"}}>
            <div className="dropdown-search">
              <input
                className="input"
                placeholder="Search tokens to buy (symbol/name/mint)"
                value={query}
                onChange={(e)=>setQuery(e.target.value)}
              />
            </div>
            <div className="dropdown-list">
              {list.length === 0 && <div className="dropdown-empty">Type to search tokens…</div>}
              {list.map(tok => (
                <label className="row" key={tok.address}>
                  <input
                    type="checkbox"
                    checked={selected.has(tok.address)}
                    onChange={()=>toggleMint(tok)}
                  />
                  <TokenImg mint={tok.address} src={tok.logoURI} alt={tok.symbol||"token"} />
                  <div className="row-col">
                    <div className="token-title">
                      {tok.symbol || "—"} <span className="muted">· {tok.name || ""}</span>
                    </div>
                    <div className="muted xs">{tok.address}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
