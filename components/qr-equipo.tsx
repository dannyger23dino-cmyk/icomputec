import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { SoloImpresion } from "@/components/solo-impresion";

/** URL pública de seguimiento. Usa el token, nunca el id interno. */
export const urlEquipo = (token: string) => {
  const url = new URL(window.location.href);
  url.hash = `/seguimiento/${encodeURIComponent(token)}`;
  return url.toString();
};

export function useQr(texto: string) {
  const [imagen, setImagen] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    QRCode.toDataURL(texto, { width: 360, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (vigente) setImagen(url);
      })
      .catch(() => {
        if (vigente) setImagen(null);
      });
    return () => {
      vigente = false;
    };
  }, [texto]);

  return imagen;
}

/**
 * Etiqueta para pegar en el equipo. Solo se monta cuando se pide imprimir
 * (useImpresion) y sale únicamente en la impresora.
 */
export function EtiquetaImpresion({
  codigo,
  tipo,
  cliente,
  token,
}: {
  codigo: string;
  tipo: string;
  cliente: string;
  token: string;
}) {
  const imagen = useQr(urlEquipo(token));

  return (
    <SoloImpresion>
      <div className="w-[72mm] border-2 border-black p-3 text-black">
        <div className="flex items-center justify-between border-b border-black pb-1.5">
          <span className="text-[11px] font-bold tracking-tight">ICOMPUTEC</span>
          <span className="text-[9px]">Servicio técnico</span>
        </div>
        <p className="mt-2 font-mono text-lg font-bold leading-none">{codigo}</p>
        <p className="text-[10px]">{tipo}</p>
        <p className="mt-0.5 truncate text-[10px] font-medium">{cliente}</p>
        {imagen ? (
          <img src={imagen} alt={`QR ${codigo}`} className="mx-auto mt-2 size-[42mm]" />
        ) : (
          <div className="mx-auto mt-2 flex size-[42mm] items-center justify-center border border-dashed border-black text-[9px]">
            Generando QR…
          </div>
        )}
        <p className="mt-1 text-center text-[8px] leading-tight">
          Escanee para ver el historial del equipo
        </p>
      </div>
    </SoloImpresion>
  );
}
