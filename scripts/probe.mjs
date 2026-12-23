/* Evalúa una expresión en la pestaña de Chrome headless. Uso: node scripts/probe.mjs "expresion" */
import { readFileSync } from "node:fs";

const expr = process.argv.slice(2).join(" ");
const lista = await (await fetch("http://127.0.0.1:9223/json/list")).json();
const pagina = lista.find((t) => t.type === "page");
const ws = new WebSocket(pagina.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener("open", ok, { once: true }));
let id = 0;
const pend = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) {
    pend.get(m.id)(m);
    pend.delete(m.id);
  }
});
const enviar = (method, params) =>
  new Promise((ok) => {
    const n = ++id;
    pend.set(n, ok);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const r = await enviar("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
console.log(JSON.stringify(r.result?.result?.value ?? r.result, null, 1));
ws.close();
