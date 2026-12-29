import { useEffect, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  Package,
  Receipt,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { dbConfigurada } from "@/lib/supabase";
import { iniciarRuta, navegar, useRuta, volver } from "@/lib/ruta";
import { cerrarSesion, puedeVerCaja, NOMBRE_ROL, useSesion, type Perfil, type Rol } from "@/lib/auth";
import Login from "@/screens/Login";
import Panel from "@/screens/Panel";
import Guias from "@/screens/Guias";
import Tablero from "@/screens/Tablero";
import Garantias from "@/screens/Garantias";
import Informes from "@/screens/Informes";
import Inventario from "@/screens/Inventario";
import Ventas from "@/screens/Ventas";
import Equipo from "@/screens/Equipo";
import SeguimientoPublico from "@/screens/SeguimientoPublico";
import Indicadores from "@/screens/Indicadores";

type VistaId =
  | "panel"
  | "guias"
  | "tablero"
  | "garantias"
  | "informes"
  | "inventario"
  | "ventas"
  | "indicadores";

type Vista = {
  id: VistaId;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Rol[];
};

const VISTAS: Vista[] = [
  { id: "panel", label: "Panel", icon: LayoutDashboard },
  { id: "guias", label: "Guías de servicio", icon: ClipboardList },
  { id: "tablero", label: "Tablero", icon: LayoutGrid },
  { id: "garantias", label: "Garantías", icon: ShieldCheck },
  { id: "informes", label: "Informes técnicos", icon: FileText },
  {
    id: "inventario",
    label: "Inventario",
    icon: Package,
  },
  {
    id: "ventas",
    label: "Ventas y caja",
    icon: Receipt,
    roles: ["administrador", "recepcion"],
  },
  {
    id: "indicadores",
    label: "Indicadores",
    icon: BarChart3,
    roles: ["administrador", "recepcion"],
  },
];

export default function App() {
  iniciarRuta();
  const ruta = useRuta();
  const { sesion, perfil, cargando, error } = useSesion();
  const seguimientoQr = ruta[0] === "seguimiento";

  if (seguimientoQr) {
    return <SeguimientoPublico token={ruta[1] ?? ""} />;
  }

  if (!dbConfigurada) return <SinConfigurar />;
  if (cargando) return <Cargando />;
  if (!sesion) return <Login />;

  if (!perfil) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          <p className="font-medium">Tu usuario no tiene perfil asignado</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {error ??
              "El usuario existe en Supabase Auth pero no tiene fila en la tabla perfiles. Pídele al administrador que lo cree."}
          </p>
        </div>
        <button
          onClick={() => void cerrarSesion()}
          className="self-start rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Salir
        </button>
      </div>
    );
  }

  return <Shell perfil={perfil} />;
}

function Shell({ perfil }: { perfil: Perfil }) {
  iniciarRuta();
  const ruta = useRuta();
  const [menuAbierto, setMenuAbierto] = useState(false);

  const permitidas = VISTAS.filter((v) => !v.roles || v.roles.includes(perfil.rol));
  const seccion = ruta[0] ?? "panel";
  const tokenEquipo = seccion === "equipo" ? ruta[1] ?? null : null;
  const actual = permitidas.find((v) => v.id === seccion) ?? permitidas[0];

  useEffect(() => {
    if (!tokenEquipo && actual.id !== seccion) navegar(`#/${actual.id}`, true);
  }, [tokenEquipo, actual.id, seccion]);

  function abrirGuia(id: string) {
    navegar(`#/guias/${encodeURIComponent(id)}`);
    setMenuAbierto(false);
  }

  function abrirEquipo(token: string) {
    navegar(`#/equipo/${encodeURIComponent(token)}`);
  }

  const iniciales = perfil.nombre_completo
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-dvh bg-muted/30">
      {menuAbierto && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-neutral-950 text-neutral-100 transition-transform lg:translate-x-0",
          menuAbierto ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-teal-500 text-sm font-bold text-neutral-950">
            IC
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">ICOMPUTEC</p>
            <p className="truncate text-[11px] text-neutral-400">Servicio técnico</p>
          </div>
          <button
            className="ml-auto rounded-md p-1 text-neutral-400 hover:text-white lg:hidden"
            onClick={() => setMenuAbierto(false)}
            aria-label="Cerrar menú"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-widest text-neutral-500">
            Operación
          </p>
          {permitidas.map((v) => {
            const activa = v.id === actual.id;
            return (
              <button
                key={v.id}
                onClick={() => {
                  navegar(`#/${v.id}`);
                  setMenuAbierto(false);
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  activa
                    ? "bg-white/10 font-medium text-white"
                    : "text-neutral-400 hover:bg-white/5 hover:text-neutral-100",
                )}
              >
                <v.icon className={cn("size-4 shrink-0", activa && "text-teal-400")} />
                <span className="truncate">{v.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 rounded-md bg-white/5 px-3 py-2">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-500 text-[10px] font-bold text-neutral-950">
              {iniciales}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{perfil.nombre_completo}</p>
              <p className="truncate text-[10px] text-neutral-400">{NOMBRE_ROL[perfil.rol]}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur lg:px-8">
          <button
            className="rounded-md p-1.5 hover:bg-muted lg:hidden"
            onClick={() => setMenuAbierto(true)}
            aria-label="Abrir menú"
          >
            <Menu className="size-5" />
          </button>
          <span className="truncate text-sm font-medium">
            {tokenEquipo ? "Equipo" : actual.label}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-teal-600/30 bg-teal-600/10 px-2.5 py-1 text-[11px] font-medium text-teal-700 sm:flex dark:text-teal-400">
              <span className="size-1.5 rounded-full bg-teal-500" />
              {NOMBRE_ROL[perfil.rol]}
            </span>
            <button
              onClick={() => void cerrarSesion()}
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-3.5" /> Salir
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-4 lg:p-8">
          {tokenEquipo ? (
            <Equipo
              token={tokenEquipo}
              onAbrirGuia={abrirGuia}
              onVolver={() => volver("#/panel")}
            />
          ) : (
            <>
              {actual.id === "panel" && (
                <Panel perfil={perfil} onIrA={(v) => navegar(`#/${v}`)} />
              )}
              {actual.id === "guias" && <Guias perfil={perfil} onAbrirEquipo={abrirEquipo} />}
              {actual.id === "tablero" && (
                <Tablero perfil={perfil} onAbrirGuia={abrirGuia} />
              )}
              {actual.id === "garantias" && (
                <Garantias onAbrirGuia={abrirGuia} onAbrirEquipo={abrirEquipo} />
              )}
              {actual.id === "informes" && (
                <Informes perfil={perfil} onAbrirGuia={abrirGuia} />
              )}
              {actual.id === "inventario" && (
                <Inventario puedeEditar={puedeVerCaja(perfil.rol)} />
              )}
              {actual.id === "ventas" && <Ventas />}
              {actual.id === "indicadores" && <Indicadores />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Cargando() {
  return (
    <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Abriendo el sistema…
    </div>
  );
}

function SinConfigurar() {
  const pasos = [
    "Crear un proyecto en supabase.com (región Sudamérica, zona horaria de Perú).",
    "Abrir el SQL Editor y ejecutar supabase/001_esquema_inicial.sql.",
    "Ejecutar después supabase/002_datos_iniciales.sql, 003_operaciones.sql, 004_garantias.sql, 005_inventario.sql, 006_ventas.sql, 007_informes.sql, 008_reingresos_y_cobros_repuestos.sql, 009_vincular_repuestos_a_ventas.sql, 010_seguimiento_publico_qr.sql, 011_caja_diaria_detalle.sql, 012_abrir_caja_diaria.sql, 013_seguimiento_qr_privado.sql, 014_permisos_tablas_autenticadas.sql, 015_relacion_autorreferente_ordenes.sql, 016_catalogo_inventario_computo.sql, 017_precios_referenciales_inventario.sql, 018_corregir_tipo_venta.sql y 019_costos_referenciales_inventario.sql.",
    "En Authentication → Users, crear los usuarios del equipo (Danny como administrador, los técnicos y recepción).",
    "Copiar la Project URL y la clave anon, pegarlas en .env.local como VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY, y reiniciar el sistema.",
  ];

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white">
          IC
        </div>
        <div>
          <p className="font-semibold tracking-tight">ICOMPUTEC · Gestión de servicio técnico</p>
          <p className="text-xs text-muted-foreground">Falta conectar la base de datos</p>
        </div>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
        <p className="text-sm font-medium">El esquema ya está escrito, falta cargarlo</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Son 25 tablas con sus reglas de seguridad. Sigue estos pasos una sola vez:
        </p>
        <ol className="mt-3 space-y-2 text-sm">
          {pasos.map((paso, i) => (
            <li key={paso} className="flex gap-3">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[11px] font-semibold text-amber-900">
                {i + 1}
              </span>
              <span className="leading-relaxed">{paso}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
