import React from "react";

export default function Toast({ open, title, items = [], onClose }) {
  if (!open) return null;

  const short = (s) => (typeof s === "string" && s.length > 12) ? `${s.slice(0,6)}…${s.slice(-6)}` : s;
  const solscan = (sig) => `https://solscan.io/tx/${sig}`;

  return (
    <div
      className="toast-overlay"
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 9999
      }}
      onClick={onClose}
    >
      <div
        className="toast"
        style={{
          background: "#fff", color: "var(--ink, #1a1a1a)",
          minWidth: 360, maxWidth: 640, borderRadius: 16,
          boxShadow: "0 12px 40px rgba(0,0,0,0.35)",
          padding: 18
        }}
        onClick={(e)=>e.stopPropagation()}
      >
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
          <span style={{fontSize: 26}}>💩</span>
          <div style={{fontWeight: 800, fontSize: 18}}>{title}</div>
        </div>

        <div style={{display:"grid",gap:10, marginTop: 6}}>
          {items.map((it, i) => (
            <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start"}}>
              <span
                title={it.ok ? "Success" : "Failed"}
                style={{
                  width:10,height:10,borderRadius:10,marginTop:6,
                  background: it.ok ? "#10b981" : "#ef4444"
                }}
              />
              <div style={{flex:1}}>
                <div style={{fontWeight:600}}>
                  {it.label || "Swap"} {it.ok ? "— scooped!" : "— missed the scoop"}
                </div>
                {it.signature && (
                  <div style={{fontSize:12, opacity:0.9}}>
                    TX: <a href={solscan(it.signature)} target="_blank" rel="noreferrer">{short(it.signature)}</a>
                  </div>
                )}
                {it.error && (
                  <div style={{fontSize:12, opacity:0.8}}>
                    {String(it.error).slice(0,180)}
                  </div>
                )}
              </div>
            </div>
          ))}
          {items.length === 0 && <div style={{opacity:0.75}}>No items.</div>}
        </div>

        <div style={{display:"flex",justifyContent:"flex-end",marginTop:14}}>
          <button className="btn btn-primary" onClick={onClose}>OK</button>
        </div>
      </div>
    </div>
  );
}
