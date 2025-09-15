import React from "react";
import { PROJECT_NAME } from "../lib/solanaJupiter";

export default function HeaderBar({ phantomCluster, pubkey, onConnect, onDisconnect, onTestRpc, connecting }) {
  return (
    <header className="header">
      <div className="brand">
        <div className="brand-icon">💩</div>
        <div>
          <div className="brand-name">{PROJECT_NAME}</div>
          <div className="brand-sub">Powered by Jupiter on Solana</div>
        </div>
      </div>

      <div className="header-links">
        <a className="btn" href="https://twitter.com/" target="_blank" rel="noreferrer">Twitter</a>
        <a className="btn" href="https://t.me/" target="_blank" rel="noreferrer">Telegram</a>
        <button className="btn" onClick={onTestRpc}>Test RPC</button>
        {!pubkey ? (
          <button className="btn btn-primary" onClick={onConnect} disabled={connecting}>
            {connecting ? "Connecting…" : "Connect Phantom"}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={onDisconnect}>
            {pubkey.slice(0,4)}…{pubkey.slice(-4)} · Disconnect
          </button>
        )}
      </div>
    </header>
  );
}
