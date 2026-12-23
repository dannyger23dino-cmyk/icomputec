/* Captura evidencias del sistema local con Chrome headless (CDP).
   Uso: node scripts/capturar-evidencias.mjs   (con Chrome en --remote-debugging-port=9223) */

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://icomputec-gestion-psfiknbl6u3.qoder.website/";
const CDP = "http://127.0.0.1:9223";
const SALIDA = join(process.cwd(), "evidencias");
mkdirSync(SALIDA, { recursive: true });

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const lista = await (await fetch(`${CDP}/json/list`)).json();
const pagina = lista.find((t) => t.type === "page");
if (!pagina) throw new Error("No hay pestaña abierta en Chrome.");

const ws = new WebSocket(pagina.webSocketDebuggerUrl);
await new Promise((ok, mal) => {
  ws.addEventListener("open", ok, { once: true });
  ws.addEventListener("error", mal, { once: true });
});

let id = 0;
const pendientes = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pendientes.has(m.id)) {
    const { ok, mal } = pendientes.get(m.id);
    pendientes.delete(m.id);
    m.error ? mal(new Error(JSON.stringify(m.error))) : ok(m.result);
  }
});
const enviar = (method, params = {}) =>
  new Promise((ok, mal) => {
    const n = ++id;
    pendientes.set(n, { ok, mal });
    ws.send(JSON.stringify({ id: n, method, params }));
  });

const evaluar = async (expr) => {
  const r = await enviar("Runtime.evaluate", {
    expression: expr,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " :: " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""));
  return r.result?.value;
};

const clic = async (texto, sel = "button") => evaluar(`__ev.click(${JSON.stringify(texto)}, ${JSON.stringify(sel)})`);
const nav = async (texto) => evaluar(`__ev.nav(${JSON.stringify(texto)})`);
const rellenar = async (etiqueta, valor) => evaluar(`__ev.fill(${JSON.stringify(etiqueta)}, ${JSON.stringify(valor)})`);
const rellenarId = async (elId, valor) => evaluar(`__ev.fillId(${JSON.stringify(elId)}, ${JSON.stringify(valor)})`);
const elegir = async (etiqueta, opcion) => {
  const abre = await evaluar(`__ev.openSelect(${JSON.stringify(etiqueta)})`);
  if (abre !== "ok") throw new Error("No abre select: " + etiqueta);
  await dormir(350);
  const marca = await evaluar(`__ev.option(${JSON.stringify(opcion)})`);
  if (marca !== "ok") throw new Error(`No encuentro opción ${opcion} en ${etiqueta}`);
  await dormir(250);
};

const paginaLista = async () => {
  for (let i = 0; i < 40; i++) {
    const ok = await evaluar(`document.body.innerText.includes("Hola,") || !!document.querySelector("aside nav")`);
    if (ok) return;
    await dormir(300);
  }
};

const recortePagina = async () => {
  const m = await enviar("Page.getLayoutMetrics");
  return { x: 0, y: 0, width: Math.ceil(m.cssContentSize.width), height: Math.ceil(m.cssContentSize.height), scale: 1 };
};

const capturar = async (archivo, opciones = {}) => {
  let clip = null;
  const ancho = opciones.ancho ?? 1440;
  if (opciones.ancho) {
    await enviar("Emulation.setDeviceMetricsOverride", { width: ancho, height: 1000, deviceScaleFactor: 1, mobile: false });
    await dormir(400);
  }
  if (opciones.tarjeta) {
    const r = await evaluar(`__ev.rectCard(${JSON.stringify(opciones.tarjeta)})`);
    if (!r) throw new Error("No encuentro la tarjeta: " + opciones.tarjeta);
    clip = { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 10), width: Math.min(ancho, r.width + 20), height: r.height + 20, scale: 1 };
  } else {
    await evaluar("window.scrollTo(0, 0)");
    await dormir(250);
    clip = await recortePagina();
    await enviar("Emulation.setDeviceMetricsOverride", {
      width: ancho,
      height: Math.max(1000, Math.ceil(clip.height)),
      deviceScaleFactor: 1,
      mobile: false,
    });
    await dormir(350);
  }
  const res = await enviar("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
  if (!opciones.tarjeta) {
    await enviar("Emulation.setDeviceMetricsOverride", { width: ancho, height: 1000, deviceScaleFactor: 1, mobile: false });
  }
  if (opciones.ancho) {
    await enviar("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await dormir(300);
  }
  writeFileSync(join(SALIDA, archivo), Buffer.from(res.data, "base64"));
  console.log("LISTO", archivo, `${Math.round(clip.width)}x${Math.round(clip.height)}`);
};

const AYUDAS = `
window.__ev = {
  txt: (el) => (el?.textContent || "").replace(/\\s+/g, " ").trim(),
  visible: (el) => !!el && el.offsetParent !== null,
  click: (t, sel = "button") => {
    const el = [...document.querySelectorAll(sel)].find((x) => __ev.visible(x) && __ev.txt(x).includes(t));
    if (!el) return "NO:" + t;
    el.click();
    return "ok";
  },
  nav: (t) => {
    const b = [...document.querySelectorAll("aside nav button")].find((x) => __ev.txt(x).includes(t));
    if (!b) return "NO:" + t;
    b.click();
    return "ok";
  },
  ctrl: (etiqueta) => {
    const l = [...document.querySelectorAll("label")].find((x) => __ev.txt(x).includes(etiqueta));
    if (!l) return null;
    const id = l.getAttribute("for");
    if (id) return document.getElementById(id);
    return l.closest("div")?.querySelector("input, textarea, [role=combobox]") ?? null;
  },
  pon: (el, v) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  },
  fill: (etiqueta, v) => {
    const el = __ev.ctrl(etiqueta);
    if (!el) return "NO:" + etiqueta;
    __ev.pon(el, v);
    return "ok";
  },
  fillId: (id, v) => {
    const el = document.getElementById(id);
    if (!el) return "NO:#" + id;
    __ev.pon(el, v);
    return "ok";
  },
  openSelect: (etiqueta) => {
    const el = __ev.ctrl(etiqueta);
    if (!el) return "NO:" + etiqueta;
    el.click();
    return "ok";
  },
  option: (t) => {
    const o = [...document.querySelectorAll("[role=option]")].find((x) => __ev.txt(x).includes(t));
    if (!o) return "NO:" + t;
    o.click();
    return "ok";
  },
  pulsa: (t) => {
    const el = [...document.querySelectorAll("button, tr, [role=button], a, li")].find((x) => __ev.visible(x) && __ev.txt(x).includes(t));
    if (!el) return "NO:" + t;
    el.click();
    return "ok";
  },
  card: (t) => {
    const todos = [...document.querySelectorAll("div")].filter((d) => __ev.txt(d).includes(t));
    if (!todos.length) return null;
    todos.sort((a, b) => __ev.txt(a).length - __ev.txt(b).length);
    return todos[0].closest(".rounded-xl") ?? todos[0];
  },
  selEnCard: (cardT) => {
    const c = __ev.card(cardT);
    const tr = c?.querySelector("[role=combobox]");
    if (!tr) return "NO:" + cardT;
    tr.click();
    return "ok";
  },
  rectCard: (t) => {
    const todos = [...document.querySelectorAll("div")].filter((d) => __ev.txt(d).includes(t));
    if (!todos.length) return null;
    todos.sort((a, b) => __ev.txt(a).length - __ev.txt(b).length);
    const card = todos[0].closest(".rounded-xl") ?? todos[0];
    const b = card.getBoundingClientRect();
    return { x: b.left + window.scrollX, y: b.top + window.scrollY, width: b.width, height: b.height };
  },
  expandirTablero: () => {
    const m = document.querySelector("main");
    if (m) { m.style.maxWidth = "none"; }
    document.querySelectorAll(".overflow-x-auto").forEach((s) => { s.style.overflow = "visible"; s.style.paddingBottom = "0"; });
    return "ok";
  },
  contraerTablero: () => {
    const m = document.querySelector("main");
    if (m) { m.style.maxWidth = ""; }
    document.querySelectorAll(".overflow-x-auto").forEach((s) => { s.style.overflow = ""; s.style.paddingBottom = ""; });
    return "ok";
  },
};
"ok";
`;

await enviar("Page.enable");
await enviar("Runtime.enable");
await enviar("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await enviar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });

const fecha = new Date();
const enDias = (n) => {
  const d = new Date(fecha.getTime() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

await enviar("Page.navigate", { url: BASE });
await dormir(3500);
await paginaLista();
await evaluar(AYUDAS);

/* 01 · Ingreso con usuario y rol */
console.log(await clic("Salir"));
await dormir(900);
await capturar("01-login-roles.png");
await rellenarId("email", "danny@icomputec.pe");
await rellenarId("clave", "123456");
await dormir(200);
console.log(await clic("Entrar"));
await dormir(1800);
await paginaLista();

/* 02 · Búsqueda de cliente-equipo */
console.log(await nav("Guías de servicio"));
await dormir(1400);
await evaluar(`(() => { const i = document.querySelector('input[placeholder*="guía"]'); __ev.pon(i, "María"); return "ok"; })()`);
await dormir(700);
await capturar("02-busqueda-cliente.png");
await evaluar(`(() => { const i = document.querySelector('input[placeholder*="guía"]'); __ev.pon(i, ""); return "ok"; })()`);
await dormir(400);

/* 03 · Registro de guía */
console.log(await clic("Nueva guía"));
await dormir(1200);
await rellenarId("doc", "45872136");
console.log(await clic("Buscar"));
await dormir(1100);
await rellenarId("serie", "PF3XK77Z");
await rellenarId("marca", "Lenovo");
await rellenarId("modelo", "ThinkPad T14 Gen 3");
await elegir("Servicio solicitado", "SRV-02");
await elegir("Técnico encargado", "Sergio");
await rellenarId("compromiso", enDias(2));
await rellenarId("precio", "150");
await rellenarId("procesador", "Core i5-1135G7");
await rellenarId("memoria", "16 GB DDR4");
await rellenarId("almacenamiento", "SSD 512 GB");
await rellenarId("defectos", "No enciende; la luz de carga parpadea y se apaga sola.");
await rellenarId("obs", "Ingresa con cargador original y funda.");
await dormir(500);
await capturar("03-registro-guia.png");
console.log(await clic("Volver a la lista"));
await dormir(1200);

/* 05/06/10/11 · Detalle de una guía (repuestos, técnico, cambio de estado) */
console.log(await evaluar(`__ev.pulsa("O-2026-0041")`));
await dormir(2000);
console.log(await evaluar(`document.body.innerText.includes("Cambiar estado")`));
await capturar("10-solucion-repuestos.png");
await capturar("06-tecnico-fecha.png", { tarjeta: "Compromiso" });

/* 05/08 · Etiqueta QR y ficha por QR */
console.log(await clic("Ficha y QR"));
await dormir(2200);
await capturar("08-ficha-qr.png");
await capturar("05-etiqueta-qr.png", { tarjeta: "Imprimir etiqueta" });

/* 11 · Cambio a Listo para entrega (sin guardar) */
console.log(await nav("Guías de servicio"));
await dormir(1500);
console.log(await evaluar(`__ev.pulsa("O-2026-0040")`));
await dormir(1900);
console.log(await evaluar(`__ev.selEnCard("Cambiar estado")`));
await dormir(400);
console.log(await evaluar(`__ev.option("Listo para entrega")`));
await dormir(500);
await capturar("11-cambio-listo.png", { tarjeta: "Cambiar estado" });

/* 07 · Tablero con alertas (6 columnas completas) */
console.log(await nav("Tablero"));
await dormir(1600);
console.log(await evaluar("__ev.expandirTablero()"));
await dormir(400);
await capturar("07-tablero-alertas.png", { ancho: 2060 });
console.log(await evaluar("__ev.contraerTablero()"));
await dormir(300);

/* 09/16 · Inventario, compra con proveedor */
console.log(await nav("Inventario"));
await dormir(1600);
await capturar("09-stock-minimo.png");
console.log(await clic("Registrar compra"));
await dormir(1200);
await elegir("Proveedor", "TecnoImport");
await elegir("Producto", "SSD Kingston");
await rellenar("Cantidad", "10");
await rellenar("Costo", "150");
await dormir(500);
await capturar("16-catalogo-proveedores.png");
console.log(await clic("Volver"));
await dormir(1200);

/* 12 · Cobro de reparación con método de pago */
console.log(await nav("Ventas y caja"));
await dormir(1600);
console.log(await evaluar(`__ev.pulsa("Cobrar reparación")`));
await dormir(1500);
console.log(await evaluar(`__ev.pulsa("O-2026-0041")`));
await dormir(1800);
await capturar("12-cobro-metodo.png");

/* 14 · Cierre de caja por método */
console.log(await evaluar(`__ev.pulsa("Caja")`));
await dormir(1500);
await capturar("14-cierre-caja.png");

/* 17 · Cotizaciones con opciones y lista de precios */
console.log(await evaluar(`__ev.pulsa("Cotizaciones")`));
await dormir(1400);
await capturar("17-cotizacion-opciones.png");
console.log(await evaluar(`__ev.pulsa("Precios")`));
await dormir(1400);
await capturar("17b-precios.png");

/* 13 · Garantías */
console.log(await nav("Garantías"));
await dormir(1600);
await capturar("13-garantias.png");

/* 15 · Indicadores */
console.log(await nav("Indicadores"));
await dormir(1800);
await capturar("15-indicadores.png");

console.log("FIN");
ws.close();
