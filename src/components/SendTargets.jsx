import React, { useMemo, useState, useEffect } from "react";
import { PublicKey } from "@solana/web3.js";

function isValidPk(s) {
  try { return !!new PublicKey(s); } catch { return false; }
}

export default function SendTargets({ collapsed, onToggleCollapse, onChange }) {
  const [raw, setRaw] = useState("");

  const recipients = useMemo(() => {
    const parts = raw.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
    const uniq = Array.from(new Set(parts));
    return uniq.filter(isValidPk);
  }, [raw]);

  // ✅ Only notify parent when recipients actually change
  useEffect(() => {
    onChange?.(recipients);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]); // depend on raw, not recipients (prevents render loop)

  return (
    <div className="panel">
      <div className="picker-head" style={{justifyContent:"space-between"}}>
        <div className="check" style={{gap:8}}>
          <span style={{fontWeight:600}}>Multi-send</span>
        </div>
        <div className="controls-right">
          <button className="btn" onClick={()=>setRaw("")}>Clear</button>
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

      {!collapsed && (
        <div className="dropdown dropdown-wide">
          <div className="dropdown-menu" style={{display:"block"}}>
            <div className="dropdown-search">
              <textarea
                className="input"
                rows={5}
                placeholder="Paste one or many wallet addresses (comma, space, or newline separated)…"
                value={raw}
                onChange={(e)=>setRaw(e.target.value)}
              />
            </div>
            <div className="dropdown-list">
              {recipients.length === 0 ? (
                <div className="dropdown-empty">
                  Add at least one valid recipient address…
                </div>
              ) : (
                recipients.slice(0,120).map(pk => (
                  <div className="row" key={pk}>
                    <input type="checkbox" checked readOnly />
                    <div className="token-logo token-logo--blank" />
                    <div className="row-col">
                      <div className="token-title">{pk.slice(0,6)}…{pk.slice(-6)}</div>
                      <div className="muted xs">Recipient</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="summary">
        Recipients: <strong>{recipients.length}</strong>
      </div>
    </div>
  );
}
