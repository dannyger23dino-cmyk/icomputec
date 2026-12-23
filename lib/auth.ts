import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type Rol = "administrador" | "tecnico" | "recepcion";

export type Perfil = {
  id: string;
  nombre_completo: string;
  rol: Rol;
  activo: boolean;
};

export const NOMBRE_ROL: Record<Rol, string> = {
  administrador: "Administrador",
  tecnico: "Técnico",
  recepcion: "Recepción y ventas",
};

/** Lee la sesión guardada y el perfil del personal (tabla perfiles). */
export function useSesion() {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setCargando(false);
      return;
    }
    let vigente = true;

    async function cargarPerfil(s: Session | null) {
      if (!s) {
        if (vigente) {
          setPerfil(null);
          setCargando(false);
        }
        return;
      }
      const { data, error: falla } = await supabase!
        .from("perfiles")
        .select("id, nombre_completo, rol, activo")
        .eq("id", s.user.id)
        .maybeSingle();

      if (!vigente) return;
      if (falla) {
        setError(
          "No se pudo leer el perfil. Verifica que el usuario tenga su fila en la tabla perfiles.",
        );
      }
      setPerfil((data as Perfil | null) ?? null);
      setCargando(false);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!vigente) return;
      setSesion(data.session);
      void cargarPerfil(data.session);
    });

    const { data: escucha } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSesion(s);
      void cargarPerfil(s);
    });

    return () => {
      vigente = false;
      escucha.subscription.unsubscribe();
    };
  }, []);

  return { sesion, perfil, cargando, error };
}

export async function iniciarSesion(email: string, password: string) {
  if (!supabase) throw new Error("La base de datos no está configurada.");
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(traducir(error.message));
}

export async function cerrarSesion() {
  await supabase?.auth.signOut();
}

export const puedeVerCaja = (rol: Rol | undefined) => rol === "administrador" || rol === "recepcion";
export const puedeEditarDiagnostico = (rol: Rol | undefined) =>
  rol === "administrador" || rol === "tecnico";

function traducir(mensaje: string) {
  if (/invalid login credentials/i.test(mensaje)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(mensaje)) return "El correo todavía no está confirmado.";
  if (/failed to fetch/i.test(mensaje))
    return "No se pudo conectar con la base de datos. Revisa tu internet o la Project URL.";
  return mensaje;
}
