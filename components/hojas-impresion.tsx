import type { ReactNode } from "react";
import { SoloImpresion } from "@/components/solo-impresion";
import { useQr } from "@/components/qr-equipo";
import { soles, tipoEquipo, verFecha, verFechaHora, type InformeTecnico } from "@/lib/db";
import type { Diagnostico, FichaEquipo } from "@/lib/documentos";

/* Hojas para ticketera térmica de 80 mm (72 mm útiles). Usan colores fijos
   para que siempre salgan legibles aunque el sistema esté en tema oscuro. */

function Hoja({ children }: { children: ReactNode }) {
  return (
    <SoloImpresion>
      <article className="w-full break-words bg-white font-mono text-[8.5pt] leading-[1.4] text-black">
        {children}
      </article>
    </SoloImpresion>
  );
}

function Linea() {
  return <div className="my-1.5 border-t border-dashed border-black" />;
}

function Encabezado({ titulo, lineas = [] }: { titulo: string; lineas?: string[] }) {
  return (
    <header className="text-center">
      <p className="text-[14pt] font-bold leading-none tracking-tight">ICOMPUTEC</p>
      <p className="mt-0.5 text-[7.5pt]">Servicio técnico</p>
      <p className="mt-2 border-y-2 border-black py-1 text-[10pt] font-bold leading-tight">
        {titulo}
      </p>
      {lineas.map((linea) => (
        <p key={linea} className="mt-0.5 text-[8pt]">
          {linea}
        </p>
      ))}
    </header>
  );
}

function Seccion({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[8pt] font-bold uppercase tracking-wide">{children}</p>;
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <p className="break-words">
      <span>{etiqueta}: </span>
      <span className="font-bold">{valor.trim() || "—"}</span>
    </p>
  );
}

function Parrafo({ children }: { children: ReactNode }) {
  return <p className="whitespace-pre-line break-words">{children}</p>;
}

function Firma({ tecnico }: { tecnico: string }) {
  return (
    <section className="mt-2 break-inside-avoid text-center">
      <Linea />
      <p className="text-[8pt] font-bold uppercase tracking-wide">Técnico encargado</p>
      <p className="mt-0.5 font-bold">{tecnico.trim() || "Sin asignar"}</p>
      <div className="mx-auto mt-10 w-[55mm] max-w-full border-t border-black pt-0.5 text-[7pt]">
        Firma del técnico encargado
      </div>
    </section>
  );
}

export function HojaTicketDiagnostico({ datos }: { datos: Diagnostico }) {
  return (
    <Hoja>
      <Encabezado
        titulo="DIAGNÓSTICO TÉCNICO"
        lineas={[`Guía ${datos.numeroGuia}`, `Ingreso ${verFecha(datos.fechaIngreso)}`]}
      />
      <Linea />
      <Seccion>Datos del cliente</Seccion>
      <Dato etiqueta="Nombre" valor={datos.cliente.nombre} />
      <Dato etiqueta="Documento" valor={datos.cliente.documento} />
      <Dato etiqueta="Teléfono" valor={datos.cliente.telefono} />

      <Seccion>Datos del equipo</Seccion>
      <Dato etiqueta="Código" valor={datos.equipo.codigo} />
      <Dato etiqueta="Tipo" valor={datos.equipo.tipoTexto} />
      <Dato etiqueta="Marca" valor={datos.equipo.marca} />
      <Dato etiqueta="Modelo" valor={datos.equipo.modelo} />
      <Dato etiqueta="N.º de serie" valor={datos.equipo.serie} />

      <Linea />
      <Seccion>Defectos reportados</Seccion>
      <Parrafo>{datos.defectosReportados.trim() || "Sin registrar."}</Parrafo>

      <Seccion>Diagnóstico</Seccion>
      <Parrafo>{datos.defectosEncontrados.trim() || "Sin registrar."}</Parrafo>

      <Seccion>Solución aplicada</Seccion>
      <Parrafo>{datos.solucion.trim() || "Sin registrar."}</Parrafo>

      <Linea />
      <Dato etiqueta="Garantía" valor={`${datos.garantiaDias} días`} />
      <Dato etiqueta="Precio del servicio" valor={soles(datos.precio)} />
      {datos.repuestos.map((r, i) => (
        <div key={`${r.descripcion}-${i}`} className="flex justify-between gap-2">
          <span className="min-w-0 flex-1 break-words">
            {r.cantidad} × {r.descripcion}
          </span>
          <span className="shrink-0">{soles(r.subtotal)}</span>
        </div>
      ))}
      <div className="mt-1.5 flex justify-between gap-2 border-t-2 border-black pt-1 text-[9.5pt] font-bold">
        <span>TOTAL A COBRAR</span>
        <span>{soles(datos.total)}</span>
      </div>

      <Firma tecnico={datos.tecnico} />
    </Hoja>
  );
}

export function HojaTicketInforme({ informe }: { informe: InformeTecnico }) {
  const tipo = informe.equipo_tipo
    ? (tipoEquipo[informe.equipo_tipo] ?? informe.equipo_tipo)
    : "";
  const lineas = [informe.numero, verFechaHora(informe.creado_en)];
  if (informe.orden_numero) lineas.push(`Guía ${informe.orden_numero}`);

  return (
    <Hoja>
      <Encabezado titulo="INFORME TÉCNICO" lineas={lineas} />
      <Linea />
      <Seccion>Datos del cliente</Seccion>
      <Dato etiqueta="Nombre" valor={informe.cliente_nombre} />
      <Dato etiqueta="Documento" valor={informe.cliente_documento ?? ""} />
      <Dato etiqueta="Teléfono" valor={informe.cliente_telefono ?? ""} />

      <Seccion>Datos del equipo</Seccion>
      <Dato etiqueta="Código" valor={informe.equipo_codigo ?? ""} />
      <Dato etiqueta="Tipo" valor={tipo} />
      <Dato etiqueta="Marca" valor={informe.equipo_marca ?? ""} />
      <Dato etiqueta="Modelo" valor={informe.equipo_modelo ?? ""} />
      <Dato etiqueta="N.º de serie" valor={informe.equipo_serie ?? ""} />

      <Linea />
      <Seccion>Defectos reportados</Seccion>
      <Parrafo>{informe.defectos_reportados?.trim() || "Sin registrar."}</Parrafo>

      <Seccion>Diagnóstico</Seccion>
      <Parrafo>{informe.diagnostico?.trim() || "Sin registrar."}</Parrafo>

      <Seccion>Solución aplicada</Seccion>
      <Parrafo>{informe.solucion.trim() || "Sin registrar."}</Parrafo>

      {informe.garantia_dias ? (
        <>
          <Linea />
          <Dato etiqueta="Garantía" valor={`${informe.garantia_dias} días`} />
        </>
      ) : null}

      <Firma tecnico={informe.tecnico ?? ""} />
    </Hoja>
  );
}

export function HojaTicketEquipo({ ficha }: { ficha: FichaEquipo }) {
  const imagen = useQr(ficha.url);
  const guias = `${ficha.ordenes.length} guía${ficha.ordenes.length === 1 ? "" : "s"} registrada${
    ficha.ordenes.length === 1 ? "" : "s"
  }`;

  return (
    <Hoja>
      <Encabezado titulo="FICHA DEL EQUIPO" lineas={[`Código ${ficha.codigo}`, guias]} />
      <Linea />
      <Seccion>Datos del equipo</Seccion>
      <Dato etiqueta="Código" valor={ficha.codigo} />
      <Dato etiqueta="Tipo" valor={ficha.tipoTexto} />
      <Dato etiqueta="Marca" valor={ficha.marca} />
      <Dato etiqueta="Modelo" valor={ficha.modelo} />
      <Dato etiqueta="N.º de serie" valor={ficha.serie} />

      <Seccion>Propietario</Seccion>
      <Dato etiqueta="Nombre" valor={ficha.cliente.nombre} />
      <Dato etiqueta="Documento" valor={ficha.cliente.documento} />
      <Dato etiqueta="Teléfono" valor={ficha.cliente.telefono} />

      <Linea />
      <Seccion>Historial de servicio</Seccion>
      {ficha.ordenes.length === 0 ? (
        <Parrafo>Todavía no tiene guías registradas.</Parrafo>
      ) : (
        <ul className="space-y-1.5">
          {ficha.ordenes.map((o) => (
            <li key={o.numero} className="break-inside-avoid">
              <div className="flex justify-between gap-2 font-bold">
                <span>{o.numero}</span>
                <span className="font-normal">{o.fecha}</span>
              </div>
              <p className="break-words">{o.servicio}</p>
              <p className="text-[7.5pt]">
                {o.estado}
                {o.tecnico ? ` · ${o.tecnico}` : ""}
                {o.precio > 0 ? ` · ${soles(o.precio)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Linea />
      <Seccion>Garantías</Seccion>
      {ficha.garantias.length === 0 ? (
        <Parrafo>Este equipo no tiene garantías abiertas.</Parrafo>
      ) : (
        <ul className="space-y-1">
          {ficha.garantias.map((g) => (
            <li key={`${g.titulo}-${g.desde}`} className="break-inside-avoid">
              <div className="flex justify-between gap-2">
                <span className="font-bold">{g.titulo}</span>
                <span>{g.estado}</span>
              </div>
              <p className="text-[7.5pt]">
                {g.desde} → {g.hasta}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Linea />
      <Seccion>Código QR</Seccion>
      {imagen ? (
        <img src={imagen} alt={`QR ${ficha.codigo}`} className="mx-auto mt-1.5 size-[34mm]" />
      ) : (
        <div className="mx-auto mt-1.5 flex size-[34mm] items-center justify-center border border-dashed border-black text-[7.5pt]">
          Generando QR…
        </div>
      )}
      <p className="mt-1 break-all text-center text-[7pt]">{ficha.url}</p>
      <p className="text-center text-[7.5pt]">Escanee para ver esta ficha en el celular.</p>
    </Hoja>
  );
}
