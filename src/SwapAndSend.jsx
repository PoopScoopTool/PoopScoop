import React, { useState } from "react";

export default function SwapAndSend({ tokens, wallet }) {
  const [payToken, setPayToken] = useState(null);
  const [receiveToken, setReceiveToken] = useState(null);
  const [useRecipient, setUseRecipient] = useState(false);
  const [recipient, setRecipient] = useState("");

  const handleSwapSend = async () => {
    if (!payToken || !receiveToken) {
      alert("Please select both pay and receive tokens");
      return;
    }

    if (useRecipient && recipient.trim().length === 0) {
      alert("Please enter a recipient wallet address");
      return;
    }

    try {
      // 🔧 Replace this with your real amount input logic
      const amount = 1 * 1e9; // 1 SOL = 1e9 lamports

      // 1. Get Quote from Jupiter
      const quoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${payToken.mint}&outputMint=${receiveToken.mint}&amount=${amount}`;
      const quoteResp = await fetch(quoteUrl);
      const quote = await quoteResp.json();

      // 2. Build Swap Transaction
      const swapResp = await fetch("https://quote-api.jup.ag/v6/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote,
          userPublicKey: wallet.publicKey.toBase58(),
          destinationWallet: useRecipient ? recipient : wallet.publicKey.toBase58(),
        }),
      });
      const swapTx = await swapResp.json();

      console.log("Swap transaction:", swapTx);

      // ⚡ sign & send with wallet adapter
      // Example: const signed = await wallet.signTransaction(swapTx);
      // await connection.sendRawTransaction(signed.serialize());

      alert("Got swap transaction, check console for details!");
    } catch (err) {
      console.error("Swap failed:", err);
      alert("Swap failed, check console for details");
    }
  };

  return (
    <div className="p-4 rounded-xl bg-gray-900 text-white">
      <h2 className="text-lg font-bold mb-4">Swap & Send</h2>

      {/* Pay token */}
      <div className="mb-3">
        <label className="block mb-1">Pay with</label>
        <select
          className="w-full p-2 rounded text-black"
          value={payToken?.mint || ""}
          onChange={(e) => {
            const token = tokens.find((t) => t.mint === e.target.value);
            setPayToken(token);
          }}
        >
          <option value="">Select token</option>
          {tokens.map((t) => (
            <option key={t.mint} value={t.mint}>
              {t.symbol}
            </option>
          ))}
        </select>
      </div>

      {/* Receive token */}
      <div className="mb-3">
        <label className="block mb-1">Receive</label>
        <select
          className="w-full p-2 rounded text-black"
          value={receiveToken?.mint || ""}
          onChange={(e) => {
            const token = tokens.find((t) => t.mint === e.target.value);
            setReceiveToken(token);
          }}
        >
          <option value="">Select token</option>
          {tokens.map((t) => (
            <option key={t.mint} value={t.mint}>
              {t.symbol}
            </option>
          ))}
        </select>
      </div>

      {/* Recipient toggle */}
      <div className="mb-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={useRecipient}
          onChange={(e) => setUseRecipient(e.target.checked)}
        />
        <label>Send to another wallet</label>
      </div>

      {useRecipient && (
        <div className="mb-3">
          <input
            type="text"
            placeholder="Recipient wallet address"
            className="w-full p-2 rounded text-black"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
        </div>
      )}

      <button
        className="w-full bg-blue-600 hover:bg-blue-700 py-2 rounded font-bold"
        onClick={handleSwapSend}
      >
        Swap {payToken?.symbol || ""} → {receiveToken?.symbol || ""}
      </button>
    </div>
  );
}
