import { useMemo, useSyncExternalStore } from "react";

const EVENTO = "icomputec:ruta";

function leerHash() {
  return window.location.hash.replace(/^#\/?/, "");
}

function decodificar(parte: string) {
  try {
    return decodeURIComponent(parte);
  } catch {
    return parte;
  }
}

function suscribir(aviso: () => void) {
  window.addEventListener("popstate", aviso);
  window.addEventListener("hashchange", aviso);
  window.addEventListener(EVENTO, aviso);
  return () => {
    window.removeEventListener("popstate", aviso);
    window.removeEventListener("hashchange", aviso);
    window.removeEventListener(EVENTO, aviso);
  };
}

/** Ruta actual de la app, por ejemplo ["guias", "o1"] para #/guias/o1. */
export function useRuta(): string[] {
  const crudo = useSyncExternalStore(suscribir, leerHash, () => "");
  return useMemo(() => crudo.split("/").filter(Boolean).map(decodificar), [crudo]);
}

/** Abre una ruta. Con reemplazar=true sustituye la entrada actual del historial. */
export function navegar(destino: string, reemplazar = false) {
  const hash = destino.startsWith("#") ? destino : `#${destino}`;
  if (window.location.hash === hash) return;
  if (reemplazar) {
    history.replaceState(history.state, "", hash);
  } else {
    history.pushState({ dentro: true }, "", hash);
  }
  window.dispatchEvent(new Event(EVENTO));
}

/**
 * Regresa a la pantalla anterior dentro del sistema. Si no hay una pantalla
 * anterior propia (enlace directo, recarga o QR), abre el destino indicado.
 */
export function volver(destinoSeguro: string) {
  if (history.state?.dentro === true) {
    history.back();
  } else {
    navegar(destinoSeguro, true);
  }
}

let iniciada = false;

/**
 * Normaliza la URL al abrir la app: conserva los enlaces viejos con
 * ?equipo=TOKEN (QR impresos) y deja una ruta base en el historial.
 */
export function iniciarRuta() {
  if (iniciada) return;
  iniciada = true;
  const url = new URL(window.location.href);
  const token = url.searchParams.get("equipo");
  if (token) {
    url.searchParams.delete("equipo");
    url.hash = `#/seguimiento/${encodeURIComponent(token)}`;
    history.replaceState({ dentro: false }, "", url.pathname + url.search + url.hash);
    window.dispatchEvent(new Event(EVENTO));
  } else if (!url.hash) {
    history.replaceState({ dentro: false }, "", url.pathname + url.search + "#/panel");
  }
}
