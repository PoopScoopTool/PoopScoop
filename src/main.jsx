// --- node globals polyfills for browser ---
import { Buffer } from "buffer";
import process from "process";

if (!window.global)  window.global  = window;  // some libs expect global
if (!window.Buffer)  window.Buffer  = Buffer;
if (!window.process) window.process = process;
// -----------------------------------------

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
