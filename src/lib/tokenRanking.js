export const POPULAR_MINTS = [
  "So11111111111111111111111111111111111111112", // SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB", // JUP
  "DezXAZ8z7PnrnRJjz3wXBoYw8PPV8sxDp8gY4pPB7qWj", // BONK
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", // WETH
  "BTCuMQkcyVbQUL1L68huZt4JdeNeY8aK981ZxC6B8Zx", // wBTC
];

export function rankTokens(tokens) {
  const weight = new Map(POPULAR_MINTS.map((m, i) => [m, POPULAR_MINTS.length - i]));
  return tokens.slice().sort((a, b) => {
    const wa = weight.get(a.address) || 0;
    const wb = weight.get(b.address) || 0;
    if (wb !== wa) return wb - wa;
    return (a.symbol || "").localeCompare(b.symbol || "");
  });
}
