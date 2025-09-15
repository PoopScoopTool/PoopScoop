import React from "react";
import { JUP_IMG } from "../lib/solanaJupiter";

export default function TokenImg({ mint, src, alt }) {
  const [ok, setOk] = React.useState(true);
  const finalSrc = src || (mint ? JUP_IMG(mint) : "");
  if (!ok || !finalSrc) return <span className="token-logo token-logo--blank" />;
  return (
    <img
      className="token-logo"
      loading="lazy"
      decoding="async"
      src={finalSrc}
      alt={alt || "token"}
      onError={() => setOk(false)}
    />
  );
}
