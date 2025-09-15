// src/components/TokenSearch.jsx
import React, { useMemo, useState } from "react";
import TokenImg from "./TokenImg";
import { rankTokens } from "../lib/tokenRanking";
import { useJupiterTokens } from "../lib/useJupiterTokens";

export default function TokenSearch({
  placeholder = "Search tokens (symbol/name/mint)",
  onSelect,
  wide = true,
}) {
  const { tokens: all, loading, usingOffline } = useJupiterTokens();
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const x = q.trim().toLowerCase();
    if (!x) return rankTokens(all).slice(0, 200);
    return all
      .filter(
        (t) =>
          t.symbol?.toLowerCase().includes(x) ||
          t.name?.toLowerCase().includes(x) ||
          t.address.toLowerCase().includes(x)
      )
      .slice(0, 200);
  }, [q, all]);

  return (
    <div className={`dropdown ${wide ? "dropdown-wide" : ""}`}>
      <div className="dropdown-menu" style={{ display: "block" }}>
        <div className="dropdown-search">
          <input
            className="input"
            placeholder={placeholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {usingOffline && (
          <div className="dropdown-empty" style={{ color: "#f0ad4e" }}>
            Network blocked or offline — showing a basic token list.
          </div>
        )}

        <div className="dropdown-list" style={{ maxHeight: 360, overflowY: "auto" }}>
          {loading && <div className="dropdown-empty">Loading tokens…</div>}

          {!loading &&
            filtered.map((t) => (
              <button
                key={t.address}
                className="row"
                onClick={() => onSelect?.(t)}
                title={`${t.symbol} — ${t.name}`}
              >
                <TokenImg mint={t.address} src={t.logoURI} symbol={t.symbol} />
                <div className="row-col">
                  <div className="token-title">
                    {t.symbol} <span className="muted">· {t.name}</span>
                  </div>
                  <div className="muted xs">{t.address}</div>
                </div>
              </button>
            ))}

          {!loading && filtered.length === 0 && (
            <div className="dropdown-empty">No results</div>
          )}
        </div>
      </div>
    </div>
  );
}
