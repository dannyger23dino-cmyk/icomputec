import { useEffect, useState } from "react";

/**
 * Reglas @page por cada tipo de hoja imprimible del sistema.
 * Las hojas de ticketera miden 80 mm de ancho (72 mm útiles con margen de 4 mm)
 * y su alto se ajusta al contenido antes de abrir el diálogo de impresión.
 */
const PAGINAS: Record<string, { css: string; ticket?: boolean }> = {
  etiqueta: { css: "@page { size: auto; margin: 8mm; }" },
  "diagnostico-ticket": { css: "@page { size: 80mm 297mm; margin: 4mm; }", ticket: true },
  "informe-ticket": { css: "@page { size: 80mm 297mm; margin: 4mm; }", ticket: true },
  "ficha-ticket": { css: "@page { size: 80mm 297mm; margin: 4mm; }", ticket: true },
};

export type HojaImpresion = keyof typeof PAGINAS;

/**
 * Mide la hoja fuera de pantalla a 72 mm de ancho para que el alto de página
 * coincida con el contenido y la ticketera corte justo al terminar.
 */
function reglaTicket(contenedor: HTMLElement | null): string | null {
  if (!contenedor) return null;
  const hoja = contenedor.firstElementChild as HTMLElement | null;
  if (!hoja) return null;

  const antes = contenedor.getAttribute("style");
  contenedor.style.cssText =
    "display:block;position:fixed;left:-10000px;top:0;width:72mm;visibility:hidden;";
  const altoPx = hoja.getBoundingClientRect().height;
  if (antes === null) contenedor.removeAttribute("style");
  else contenedor.setAttribute("style", antes);

  if (!altoPx || altoPx < 1) return null;
  const altoMm = (altoPx * 25.4) / 96;
  const altoPagina = Math.min(2000, Math.ceil(altoMm + 8));
  return `@page { size: 80mm ${altoPagina}mm; margin: 4mm; }`;
}

/**
 * Controla la hoja que se imprime. Al llamar a imprimir(clase) se monta la
 * hoja correspondiente (componente <SoloImpresion>), se fija el tamaño de
 * página y se abre el diálogo de impresión del navegador.
 */
export function useImpresion() {
  const [hoja, setHoja] = useState<HojaImpresion | null>(null);

  useEffect(() => {
    if (!hoja) return;
    let estilo = document.getElementById("formato-pagina") as HTMLStyleElement | null;
    if (!estilo) {
      estilo = document.createElement("style");
      estilo.id = "formato-pagina";
      document.head.appendChild(estilo);
    }
    const pagina = PAGINAS[hoja];
    const contenedor = document.querySelector<HTMLElement>(".solo-impresion");
    estilo.textContent = (pagina.ticket && reglaTicket(contenedor)) || pagina.css;

    let cuadro = 0;
    cuadro = requestAnimationFrame(() => {
      cuadro = requestAnimationFrame(() => {
        window.print();
        setHoja(null);
      });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [hoja]);

  return { hoja, imprimir: setHoja };
}
