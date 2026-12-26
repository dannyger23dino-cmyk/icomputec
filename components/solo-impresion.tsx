import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Contenido que solo sale en la impresora. Se monta como hijo directo de
 * <body> para que la regla @media print (globals.css) oculte la aplicación
 * completa y deje únicamente esta hoja.
 */
export function SoloImpresion({ children }: { children: ReactNode }) {
  return createPortal(<div className="solo-impresion">{children}</div>, document.body);
}
