import { esDemo, supabase } from "@/lib/supabase";

export type EstadoOrden =
  | "recibido"
  | "diagnostico"
  | "esperando_repuesto"
  | "esperando_aprobacion"
  | "en_reparacion"
  | "listo"
  | "entregado"
  | "no_reparable"
  | "cancelado";

export const ESTADOS: {
  valor: EstadoOrden;
  etiqueta: string;
  clase: string;
  punto: string;
}[] = [
  {
    valor: "recibido",
    etiqueta: "Recibido",
    clase: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    punto: "bg-sky-500",
  },
  {
    valor: "diagnostico",
    etiqueta: "En diagnóstico",
    clase: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    punto: "bg-indigo-500",
  },
  {
    valor: "esperando_aprobacion",
    etiqueta: "Esperando aprobación",
    clase: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    punto: "bg-orange-500",
  },
  {
    valor: "esperando_repuesto",
    etiqueta: "Esperando repuesto",
    clase: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    punto: "bg-amber-500",
  },
  {
    valor: "en_reparacion",
    etiqueta: "En reparación",
    clase: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    punto: "bg-violet-500",
  },
  {
    valor: "listo",
    etiqueta: "Listo para entrega",
    clase: "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    punto: "bg-teal-500",
  },
  {
    valor: "entregado",
    etiqueta: "Entregado",
    clase: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    punto: "bg-emerald-500",
  },
  {
    valor: "no_reparable",
    etiqueta: "No reparable",
    clase: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    punto: "bg-rose-500",
  },
  {
    valor: "cancelado",
    etiqueta: "Cancelado",
    clase: "border-neutral-400/40 bg-neutral-400/10 text-neutral-600 dark:text-neutral-300",
    punto: "bg-neutral-400",
  },
];

export const estadoInfo = (valor: EstadoOrden) =>
  ESTADOS.find((e) => e.valor === valor) ?? ESTADOS[0];

export const ESTADOS_CERRADOS: EstadoOrden[] = ["entregado", "cancelado", "no_reparable"];

/* ------------------------------------------------------------------ */
/* Tipos de fila                                                       */
/* ------------------------------------------------------------------ */

export type OrdenLista = {
  id: string;
  numero: string;
  estado: EstadoOrden;
  fecha_ingreso: string;
  fecha_compromiso: string | null;
  fecha_entrega: string | null;
  motivo_reingreso?: "nuevo" | "mismo_problema" | "garantia";
  orden_origen_id?: string | null;
  orden_origen?: { numero: string } | null;
  precio_servicio: number;
  tecnico_id: string | null;
  equipos: {
    codigo: string;
    tipo: string;
    marca: string | null;
    modelo: string | null;
    clientes: { nombre: string; telefono: string | null; numero_documento: string } | null;
  } | null;
  servicios: { nombre: string } | null;
  perfiles: { nombre_completo: string } | null;
};

export type OrdenDetalle = OrdenLista & {
  procesador: string | null;
  memoria: string | null;
  almacenamiento: string | null;
  placa_madre: string | null;
  pantalla: string | null;
  lector_optico: string | null;
  bateria: string | null;
  adaptador: string | null;
  defectos_reportados: string | null;
  observaciones: string | null;
  defectos_encontrados: string | null;
  solucion: string | null;
  garantia_dias: number;
  servicio_id: string | null;
  equipos:
    | {
        id: string;
        codigo: string;
        tipo: string;
        marca: string | null;
        modelo: string | null;
        numero_serie: string | null;
        qr_token: string;
        clientes: {
          id: string;
          nombre: string;
          telefono: string | null;
          numero_documento: string;
          tipo_documento: string;
        } | null;
      }
    | null;
};

export type PasoHistorial = {
  id: string;
  estado_anterior: EstadoOrden | null;
  estado_nuevo: EstadoOrden;
  comentario: string | null;
  creado_en: string;
  perfiles: { nombre_completo: string } | null;
};

export type Servicio = {
  id: string;
  codigo: string;
  nombre: string;
  precio_base: number;
};

export type Tecnico = { id: string; nombre_completo: string; rol: string };

export type ClienteEncontrado = {
  id: string;
  nombre: string;
  telefono: string | null;
  numero_documento: string;
  tipo_documento: string;
};

export type EquipoCliente = {
  id: string;
  codigo: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  numero_serie: string | null;
};

export type GuiaEquipo = {
  id: string;
  numero: string;
  fecha_ingreso: string;
  estado: EstadoOrden;
  defectos_reportados: string | null;
  servicios: { nombre: string } | null;
};

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function cliente() {
  if (!supabase) throw new Error("La base de datos no está configurada.");
  return supabase;
}

export function mensajeError(error: { message: string } | null) {
  if (!error) return "Ocurrió un error inesperado.";
  const m = error.message;
  if (/row-level security/i.test(m)) return "Tu rol no tiene permiso para esta acción.";
  if (/sin_permiso/.test(m)) return "Tu rol no tiene permiso para esta acción.";
  if (/Failed to fetch|NetworkError/i.test(m))
    return "No se pudo conectar con la base de datos. Revisa tu internet.";
  if (/productos_stock_actual_check/.test(m))
    return "No hay stock suficiente para esa cantidad.";
  if (/unidades_serializadas_numero_serie_key/.test(m))
    return "Ese número de serie ya está registrado en otro equipo.";
  if (/clientes_tipo_documento_numero_documento_key/.test(m))
    return "Ese cliente ya existe. Búscalo por su número de documento.";
  if (/faltan_seriales/.test(m))
    return "Un producto controlado por serie necesita exactamente un número de serie por unidad.";
  if (/cantidad_invalida/.test(m)) return "La cantidad debe ser distinta de cero.";
  if (/compra_sin_items/.test(m)) return "Agrega al menos un producto a la compra.";
  if (/venta_sin_items/.test(m)) return "Agrega al menos un producto o servicio a la venta.";
  if (/orden_ya_cobrada/.test(m)) return "Esta guía ya tiene una venta registrada.";
  if (/repuesto_ya_cobrado/.test(m)) return "Este repuesto ya fue cobrado por separado.";
  if (/repuesto_no_existe/.test(m)) return "No se encontró el repuesto de la guía.";
  if (/repuesto_sin_precio/.test(m)) return "Este repuesto no tiene un precio para cobrar.";
  if (/fecha_vencimiento_obligatoria/.test(m))
    return "Si queda saldo, indica la fecha en que el cliente pagará el resto.";
  if (/fecha_vencimiento_pasada/.test(m))
    return "La fecha de pago del saldo no puede estar en el pasado.";
  if (/pago_invalido/.test(m)) return "Agrega al menos un pago válido.";
  if (/fecha_compromiso_obligatoria/.test(m))
    return "Indica la fecha prevista de regreso del equipo.";
  if (/motivo_reingreso_invalido/.test(m)) return "El motivo de reingreso no es válido.";
  if (/origen_reingreso_obligatorio/.test(m))
    return "Selecciona la guía anterior para registrar un reingreso.";
  if (/guia_origen_equipo_distinto/.test(m))
    return "La guía de origen debe pertenecer al mismo equipo.";
  if (/garantia_no_vigente/.test(m)) return "La guía seleccionada no tiene una garantía vigente.";
  if (/pago_excede_total/.test(m)) return "Los pagos no pueden superar el total de la venta.";
  if (/pago_excede_saldo/.test(m)) return "El monto es mayor que el saldo pendiente.";
  if (/monto_invalido/.test(m)) return "El monto debe ser mayor a cero.";
  if (/unidad_no_disponible/.test(m)) return "Esa unidad con número de serie ya no está disponible.";
  if (/falta_unidad/.test(m)) return "Elige el número de serie de la unidad que se vende.";
  if (/serie_una_unidad/.test(m))
    return "Un producto con número de serie se vende de una unidad por línea.";
  if (/venta_no_existe/.test(m)) return "No se encontró la venta.";
  if (/caja_ya_cerrada/.test(m)) return "La caja de ese día ya está cerrada.";
  if (/caja_no_abierta/.test(m)) return "Inicia la caja de ese día antes de cerrarla.";
  if (/monto_inicial_invalido/.test(m))
    return "El fondo inicial debe ser un monto válido igual o mayor que cero.";
  if (/cotizacion_sin_opciones/.test(m)) return "Agrega al menos una opción a la cotización.";
  if (/cotizacion_no_existe/.test(m)) return "No se encontró la cotización.";
  if (/item_sin_descripcion/.test(m)) return "Cada línea necesita una descripción.";
  if (/fecha_invalida/.test(m)) return "Elige la fecha de la caja.";
  if (/cliente_obligatorio/.test(m)) return "Escribe el nombre del cliente.";
  if (/solucion_obligatoria/.test(m)) return "Escribe la solución aplicada.";
  if (/informe_no_existe/.test(m)) return "No se encontró el informe.";
  return m;
}

const SELECCION_LISTA =
  "id, numero, estado, fecha_ingreso, fecha_compromiso, fecha_entrega, motivo_reingreso, orden_origen_id, precio_servicio, tecnico_id," +
  "equipos(codigo, tipo, marca, modelo, clientes(nombre, telefono, numero_documento))," +
  "servicios(nombre), perfiles!ordenes_servicio_tecnico_id_fkey(nombre_completo)";

/* ------------------------------------------------------------------ */
/* Consultas                                                           */
/* ------------------------------------------------------------------ */

export async function listarOrdenes(): Promise<OrdenLista[]> {
  const { data, error } = await cliente()
    .from("ordenes_servicio")
    .select(SELECCION_LISTA)
    .order("fecha_ingreso", { ascending: false })
    .limit(300);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as OrdenLista[];
}

export async function guiasDelEquipo(equipoId: string): Promise<GuiaEquipo[]> {
  const { data, error } = await cliente()
    .from("ordenes_servicio")
    .select("id, numero, fecha_ingreso, estado, defectos_reportados, servicios(nombre)")
    .eq("equipo_id", equipoId)
    .order("fecha_ingreso", { ascending: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as GuiaEquipo[];
}

export async function obtenerOrden(id: string): Promise<OrdenDetalle> {
  const { data, error } = await cliente()
    .from("ordenes_servicio")
    .select(
      `*, equipos(id, codigo, tipo, marca, modelo, numero_serie, qr_token,
         clientes(id, nombre, telefono, numero_documento, tipo_documento)),
       servicios(nombre), perfiles!ordenes_servicio_tecnico_id_fkey(nombre_completo)`,
    )
    .eq("id", id)
    .single();

  if (error) throw new Error(mensajeError(error));

  const orden = data as unknown as OrdenDetalle;
  if (!orden.orden_origen_id) return { ...orden, orden_origen: null };

  const { data: origen, error: errorOrigen } = await cliente()
    .from("ordenes_servicio")
    .select("numero")
    .eq("id", orden.orden_origen_id)
    .maybeSingle();

  if (errorOrigen) throw new Error(mensajeError(errorOrigen));
  return { ...orden, orden_origen: origen };
}

export async function listarHistorial(ordenId: string): Promise<PasoHistorial[]> {
  const { data, error } = await cliente()
    .from("orden_historial")
    .select("id, estado_anterior, estado_nuevo, comentario, creado_en, perfiles(nombre_completo)")
    .eq("orden_id", ordenId)
    .order("creado_en", { ascending: true });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as PasoHistorial[];
}

export async function listarServicios(): Promise<Servicio[]> {
  const { data, error } = await cliente()
    .from("servicios")
    .select("id, codigo, nombre, precio_base")
    .eq("activo", true)
    .order("codigo");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Servicio[];
}

export async function listarTecnicos(): Promise<Tecnico[]> {
  const { data, error } = await cliente()
    .from("perfiles")
    .select("id, nombre_completo, rol")
    .eq("activo", true)
    .in("rol", ["tecnico", "administrador"])
    .order("nombre_completo");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Tecnico[];
}

export async function buscarCliente(numeroDocumento: string): Promise<ClienteEncontrado | null> {
  const { data, error } = await cliente()
    .from("clientes")
    .select("id, nombre, telefono, numero_documento, tipo_documento")
    .eq("numero_documento", numeroDocumento.trim())
    .maybeSingle();

  if (error) throw new Error(mensajeError(error));
  return (data as ClienteEncontrado | null) ?? null;
}

export async function crearCliente(datos: {
  tipo_documento: string;
  numero_documento: string;
  nombre: string;
  telefono: string;
}): Promise<ClienteEncontrado> {
  const { data, error } = await cliente()
    .from("clientes")
    .insert({
      tipo_documento: datos.tipo_documento,
      numero_documento: datos.numero_documento.trim(),
      nombre: datos.nombre.trim(),
      telefono: datos.telefono.trim() || null,
    })
    .select("id, nombre, telefono, numero_documento, tipo_documento")
    .single();

  if (error) throw new Error(mensajeError(error));
  return data as ClienteEncontrado;
}

export async function equiposDelCliente(clienteId: string): Promise<EquipoCliente[]> {
  const { data, error } = await cliente()
    .from("equipos")
    .select("id, codigo, tipo, marca, modelo, numero_serie")
    .eq("cliente_id", clienteId)
    .eq("activo", true)
    .order("codigo", { ascending: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as EquipoCliente[];
}

export type EquipoDetalle = {
  id: string;
  codigo: string;
  qr_token: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  numero_serie: string | null;
  creado_en: string;
  clientes: {
    id: string;
    nombre: string;
    telefono: string | null;
    numero_documento: string;
    tipo_documento: string;
  } | null;
};

export type SeguimientoPublicoQr = {
  equipo_codigo: string;
  equipo_tipo: string;
  equipo_marca: string | null;
  equipo_modelo: string | null;
  guia_numero: string | null;
  servicio_nombre: string | null;
  estado: EstadoOrden | null;
  fecha_ingreso: string | null;
  fecha_compromiso: string | null;
  fecha_entrega: string | null;
  historial: { estado: EstadoOrden; fecha: string }[];
};

export async function obtenerSeguimientoPublicoQr(
  token: string,
): Promise<SeguimientoPublicoQr | null> {
  const { data, error } = await cliente().rpc("seguimiento_publico_qr", {
    p_qr_token: token,
  });

  if (error) throw new Error(mensajeError(error));
  return ((data as SeguimientoPublicoQr[] | null)?.[0] ?? null);
}

/** El QR impreso lleva qr_token; nunca se expone el id interno. */
export async function obtenerEquipoPorToken(token: string): Promise<EquipoDetalle | null> {
  const { data, error } = await cliente()
    .from("equipos")
    .select(
      "id, codigo, qr_token, tipo, marca, modelo, numero_serie, creado_en," +
        "clientes(id, nombre, telefono, numero_documento, tipo_documento)",
    )
    .eq("qr_token", token)
    .maybeSingle();

  if (error) throw new Error(mensajeError(error));
  return (data as unknown as EquipoDetalle | null) ?? null;
}

export async function ordenesDelEquipo(equipoId: string): Promise<OrdenLista[]> {
  const { data, error } = await cliente()
    .from("ordenes_servicio")
    .select(SELECCION_LISTA)
    .eq("equipo_id", equipoId)
    .order("fecha_ingreso", { ascending: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as OrdenLista[];
}

export type Garantia = {
  id: string;
  orden_id: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  cobertura: string | null;
  estado_calculado: "vigente" | "vencida" | "anulada";
  dias_restantes: number;
  guia: string | null;
  equipo_id: string | null;
  equipo_codigo: string | null;
  equipo_tipo: string | null;
  qr_token: string | null;
  cliente: string | null;
  cliente_telefono: string | null;
  cliente_documento: string | null;
};

export async function listarGarantias(): Promise<Garantia[]> {
  const { data, error } = await cliente()
    .from("v_garantias_detalle")
    .select("*")
    .order("fecha_fin", { ascending: true });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Garantia[];
}

export async function garantiasDelEquipo(equipoId: string): Promise<Garantia[]> {
  const { data, error } = await cliente()
    .from("v_garantias_detalle")
    .select("*")
    .eq("equipo_id", equipoId)
    .order("fecha_fin", { ascending: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Garantia[];
}

/* ------------------------------------------------------------------ */
/* Escrituras                                                          */
/* ------------------------------------------------------------------ */

export type NuevaGuia = {
  clienteId: string | null;
  cliente: { tipo_documento: string; numero_documento: string; nombre: string; telefono: string };
  equipoId: string | null;
  equipo: { tipo: string; marca: string; modelo: string; numero_serie: string };
  orden: {
    servicio_id: string;
    tecnico_id: string;
    fecha_compromiso: string;
    procesador: string;
    memoria: string;
    almacenamiento: string;
    placa_madre: string;
    pantalla: string;
    lector_optico: string;
    bateria: string;
    adaptador: string;
    defectos_reportados: string;
    observaciones: string;
    precio_servicio: number;
    garantia_dias: number;
    motivo_reingreso: "nuevo" | "mismo_problema" | "garantia";
    orden_origen_id: string | null;
  };
};

export async function crearGuia(datos: NuevaGuia) {
  const { data, error } = await cliente().rpc("crear_guia", {
    p_cliente_id: datos.clienteId,
    p_cliente: datos.cliente,
    p_equipo_id: datos.equipoId,
    p_equipo: datos.equipo,
    p_orden: datos.orden,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { orden_id: string; numero: string; equipo_id: string; codigo: string };
}

export async function cambiarEstado(ordenId: string, estado: EstadoOrden, comentario: string) {
  const { error } = await cliente().rpc("cambiar_estado_orden", {
    p_orden_id: ordenId,
    p_estado: estado,
    p_comentario: comentario.trim() || null,
  });
  if (error) throw new Error(mensajeError(error));
}

export async function guardarDiagnostico(datos: {
  ordenId: string;
  encontrados: string;
  solucion: string;
  precio: number;
  garantia: number;
}) {
  const { error } = await cliente().rpc("guardar_diagnostico", {
    p_orden_id: datos.ordenId,
    p_encontrados: datos.encontrados,
    p_solucion: datos.solucion,
    p_precio: datos.precio,
    p_garantia: datos.garantia,
  });
  if (error) throw new Error(mensajeError(error));
}

/* ------------------------------------------------------------------ */
/* Inventario                                                          */
/* ------------------------------------------------------------------ */

export type Producto = {
  id: string;
  sku: string;
  nombre: string;
  categoria: "repuesto" | "accesorio" | "laptop" | "otro";
  marca: string | null;
  modelo: string | null;
  unidad: string;
  precio_venta: number;
  costo_ultimo: number;
  stock_actual: number;
  stock_minimo: number;
  control_stock: "cantidad" | "serie";
  ultimo_movimiento_en: string | null;
  activo: boolean;
  creado_en: string;
};

export type Proveedor = {
  id: string;
  razon_social: string;
  ruc: string | null;
  contacto: string | null;
  telefono: string | null;
  activo: boolean;
};

export type Movimiento = {
  id: string;
  producto_id: string;
  tipo: "entrada_compra" | "salida_orden" | "salida_venta" | "ajuste" | "devolucion";
  cantidad: number;
  costo_unitario: number;
  referencia_tipo: "compra" | "orden" | "venta" | "manual" | null;
  referencia_id: string | null;
  nota: string | null;
  creado_en: string;
  perfiles: { nombre_completo: string } | null;
};

export type Unidad = {
  id: string;
  producto_id: string;
  numero_serie: string;
  estado: "disponible" | "reservado" | "vendido" | "en_garantia" | "devuelto" | "averiado" | "baja";
  costo_unitario: number;
  fecha_ingreso: string | null;
  fecha_venta: string | null;
  notas: string | null;
};

export type RepuestoOrden = {
  id: string;
  orden_id: string;
  producto_id: string;
  cantidad: number;
  precio_unitario: number;
  costo_unitario: number;
  venta_id: string | null;
  productos: { nombre: string; sku: string; unidad: string } | null;
};

export const CATEGORIAS: { valor: Producto["categoria"]; etiqueta: string }[] = [
  { valor: "repuesto", etiqueta: "Repuesto" },
  { valor: "accesorio", etiqueta: "Accesorio" },
  { valor: "laptop", etiqueta: "Laptop / equipo" },
  { valor: "otro", etiqueta: "Otro" },
];

export const TIPOS_MOVIMIENTO: Record<Movimiento["tipo"], string> = {
  entrada_compra: "Compra",
  salida_orden: "Usado en reparación",
  salida_venta: "Venta",
  ajuste: "Ajuste",
  devolucion: "Devolución",
};

export const ESTADOS_UNIDAD: Record<Unidad["estado"], string> = {
  disponible: "Disponible",
  reservado: "Reservado",
  vendido: "Vendido",
  en_garantia: "En garantía",
  devuelto: "Devuelto",
  averiado: "Averiado",
  baja: "Baja",
};

const SELECCION_PRODUCTO =
  "id, sku, nombre, categoria, marca, modelo, unidad, precio_venta, costo_ultimo," +
  "stock_actual, stock_minimo, control_stock, ultimo_movimiento_en, activo, creado_en";

export async function listarProductos(incluirInactivos = false): Promise<Producto[]> {
  let consulta = cliente()
    .from("productos")
    .select(SELECCION_PRODUCTO);

  if (!incluirInactivos) consulta = consulta.eq("activo", true);

  const { data, error } = await consulta.order("nombre");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as Producto[];
}

export async function obtenerProducto(id: string): Promise<Producto> {
  const { data, error } = await cliente()
    .from("productos")
    .select(SELECCION_PRODUCTO)
    .eq("id", id)
    .single();

  if (error) throw new Error(mensajeError(error));
  return data as unknown as Producto;
}

export type DatosProducto = {
  sku: string;
  nombre: string;
  categoria: Producto["categoria"];
  marca: string;
  modelo: string;
  unidad: string;
  precio_venta: number;
  stock_minimo: number;
  control_stock: Producto["control_stock"];
};

export async function crearProducto(datos: DatosProducto): Promise<Producto> {
  const { data, error } = await cliente()
    .from("productos")
    .insert({
      sku: datos.sku.trim(),
      nombre: datos.nombre.trim(),
      categoria: datos.categoria,
      marca: datos.marca.trim() || null,
      modelo: datos.modelo.trim() || null,
      unidad: datos.unidad.trim() || "unidad",
      precio_venta: datos.precio_venta,
      costo_ultimo: 0,
      stock_actual: 0,
      stock_minimo: datos.stock_minimo,
      control_stock: datos.control_stock,
      ultimo_movimiento_en: null,
      activo: true,
    })
    .select(SELECCION_PRODUCTO)
    .single();

  if (error) throw new Error(mensajeError(error));
  return data as unknown as Producto;
}

export async function actualizarProducto(
  id: string,
  campos: Partial<Pick<Producto, "nombre" | "precio_venta" | "stock_minimo" | "marca" | "modelo">>,
) {
  const { error } = await cliente().from("productos").update(campos).eq("id", id);
  if (error) throw new Error(mensajeError(error));
}

export async function actualizarEstadoProducto(id: string, activo: boolean) {
  const { error } = await cliente().from("productos").update({ activo }).eq("id", id);
  if (error) throw new Error(mensajeError(error));
}

export async function listarProveedores(): Promise<Proveedor[]> {
  const { data, error } = await cliente()
    .from("proveedores")
    .select("id, razon_social, ruc, contacto, telefono, activo")
    .eq("activo", true)
    .order("razon_social");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Proveedor[];
}

export async function crearProveedor(datos: {
  razon_social: string;
  ruc: string;
  telefono: string;
}): Promise<Proveedor> {
  const { data, error } = await cliente()
    .from("proveedores")
    .insert({
      razon_social: datos.razon_social.trim(),
      ruc: datos.ruc.trim() || null,
      telefono: datos.telefono.trim() || null,
    })
    .select("id, razon_social, ruc, contacto, telefono, activo")
    .single();

  if (error) throw new Error(mensajeError(error));
  return data as Proveedor;
}

export async function movimientosDeProducto(productoId: string): Promise<Movimiento[]> {
  const { data, error } = await cliente()
    .from("movimientos_inventario")
    .select(
      "id, producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, nota, creado_en, perfiles(nombre_completo)",
    )
    .eq("producto_id", productoId)
    .order("creado_en", { ascending: false })
    .limit(50);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as Movimiento[];
}

export async function listarUnidades(productoId: string): Promise<Unidad[]> {
  const { data, error } = await cliente()
    .from("unidades_serializadas")
    .select("id, producto_id, numero_serie, estado, costo_unitario, fecha_ingreso, fecha_venta, notas")
    .eq("producto_id", productoId)
    .order("numero_serie");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as Unidad[];
}

export type ItemCompra = {
  producto_id: string;
  cantidad: number;
  costo_unitario: number;
  seriales?: string[];
};

export async function registrarCompra(datos: {
  proveedorId: string;
  fecha: string;
  nota: string;
  items: ItemCompra[];
}) {
  const { data, error } = await cliente().rpc("registrar_compra", {
    p_proveedor_id: datos.proveedorId,
    p_items: datos.items,
    p_fecha: datos.fecha || null,
    p_nota: datos.nota.trim() || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { compra_id: string; numero: string; total: number };
}

export async function ajustarStock(productoId: string, cantidad: number, nota: string) {
  const { error } = await cliente().rpc("ajustar_stock", {
    p_producto_id: productoId,
    p_cantidad: cantidad,
    p_nota: nota.trim() || null,
  });
  if (error) throw new Error(mensajeError(error));
}

export async function repuestosDeOrden(ordenId: string): Promise<RepuestoOrden[]> {
  const { data, error } = await cliente()
    .from("orden_repuestos")
    .select(
      "id, orden_id, producto_id, cantidad, precio_unitario, costo_unitario, venta_id, productos(nombre, sku, unidad)",
    )
    .eq("orden_id", ordenId)
    .order("creado_en");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as RepuestoOrden[];
}

/** El trigger fn_consumir_repuesto descuenta el stock al insertar la fila. */
export async function agregarRepuesto(
  ordenId: string,
  producto: Producto,
  cantidad: number,
): Promise<void> {
  const { data: sesion } = await cliente().auth.getUser();
  const { error } = await cliente().from("orden_repuestos").insert({
    orden_id: ordenId,
    producto_id: producto.id,
    cantidad,
    precio_unitario: producto.precio_venta,
    costo_unitario: producto.costo_ultimo,
    agregado_por: sesion.user?.id ?? null,
  });

  if (error) throw new Error(mensajeError(error));
}

export async function quitarRepuesto(itemId: string) {
  const { error } = await cliente().rpc("quitar_repuesto", { p_item_id: itemId });
  if (error) throw new Error(mensajeError(error));
}

export async function cobrarRepuestoOrden(datos: {
  itemId: string;
  pagos: PagoEntrada[];
  fechaVencimiento: string | null;
}) {
  const { data, error } = await cliente().rpc("cobrar_repuesto_orden", {
    p_item_id: datos.itemId,
    p_pagos: datos.pagos,
    p_fecha_vencimiento: datos.fechaVencimiento || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { venta_id: string; numero: string; total: number; pagado: number; saldo: number };
}

/** Días configurados para considerar que un producto no rota. */
export async function diasSinRotacion(): Promise<number> {
  const { data } = await cliente()
    .from("configuracion")
    .select("valor")
    .eq("clave", "dias_sin_rotacion")
    .maybeSingle();

  return Number(data?.valor) || 90;
}

export function diasDesde(iso: string | null) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Ventas y caja                                                       */
/* ------------------------------------------------------------------ */

export type MetodoPago = "efectivo" | "yape" | "plin" | "tarjeta" | "transferencia";

export const METODOS: { valor: MetodoPago; etiqueta: string }[] = [
  { valor: "efectivo", etiqueta: "Efectivo" },
  { valor: "yape", etiqueta: "Yape" },
  { valor: "plin", etiqueta: "Plin" },
  { valor: "tarjeta", etiqueta: "Tarjeta" },
  { valor: "transferencia", etiqueta: "Transferencia" },
];

export const nombreMetodo = (metodo: MetodoPago) =>
  METODOS.find((m) => m.valor === metodo)?.etiqueta ?? metodo;

export type VentaResumen = {
  id: string;
  numero: string;
  fecha: string;
  tipo: "mostrador" | "orden_servicio";
  estado: "completada" | "anulada";
  subtotal: number;
  descuento: number;
  total: number;
  fecha_vencimiento: string | null;
  cliente_id: string | null;
  cliente: string | null;
  telefono: string | null;
  orden_id: string | null;
  orden_numero: string | null;
  pagado: number;
  saldo: number;
  items: number;
};

export type VentaItem = {
  id: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  producto_id: string | null;
  servicio_id: string | null;
};

export type Pago = {
  id: string;
  fecha: string;
  monto: number;
  metodo: MetodoPago;
  referencia: string | null;
  nota: string | null;
};

export type VentaDetalle = VentaResumen & {
  venta_items: VentaItem[];
  pagos: Pago[];
};

export type CuentaPorCobrar = {
  venta_id: string;
  numero: string;
  fecha: string;
  fecha_vencimiento: string | null;
  total: number;
  cliente: string | null;
  telefono: string | null;
  pagado: number;
  saldo: number;
  vencida: boolean;
};

export type EstadoCotizacion = "borrador" | "enviada" | "aceptada" | "rechazada" | "vencida";

export const ESTADOS_COTIZACION: {
  valor: EstadoCotizacion;
  etiqueta: string;
  clase: string;
}[] = [
  {
    valor: "borrador",
    etiqueta: "Borrador",
    clase: "border-neutral-400/40 bg-neutral-400/10 text-neutral-600 dark:text-neutral-300",
  },
  {
    valor: "enviada",
    etiqueta: "Enviada",
    clase: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  {
    valor: "aceptada",
    etiqueta: "Aceptada",
    clase: "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  {
    valor: "rechazada",
    etiqueta: "Rechazada",
    clase: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  {
    valor: "vencida",
    etiqueta: "Vencida",
    clase: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
];

export const estadoCotizacion = (valor: EstadoCotizacion) =>
  ESTADOS_COTIZACION.find((e) => e.valor === valor) ?? ESTADOS_COTIZACION[0];

export type CotizacionItem = {
  id: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
};

export type CotizacionOpcion = {
  id: string;
  nombre: string;
  descripcion: string | null;
  total: number;
  cotizacion_items: CotizacionItem[];
};

export type Cotizacion = {
  id: string;
  numero: string;
  fecha: string;
  validez_hasta: string | null;
  estado: EstadoCotizacion;
  total: number;
  notas: string | null;
  clientes: { nombre: string; telefono: string | null } | null;
  cotizacion_opciones: CotizacionOpcion[];
};

export type CierreDetalle = {
  metodo: MetodoPago;
  monto_sistema: number;
  monto_contado: number;
  diferencia: number;
};

export type CierreCaja = {
  id: string;
  fecha: string;
  monto_inicial: number;
  estado: "abierto" | "cerrado";
  abierto_en: string;
  cerrado_en: string | null;
  observaciones: string | null;
  cierre_caja_detalle: CierreDetalle[];
};

export type CajaMetodo = { fecha: string; metodo: MetodoPago; total: number };

export type CajaMovimiento = {
  id: string;
  fecha: string;
  fecha_hora: string;
  monto: number;
  metodo: MetodoPago;
  venta_numero: string;
  tipo: "mostrador" | "orden_servicio";
  cliente: string;
  guia_numero: string | null;
  servicio: string;
  descripcion: string;
};

export type LineaVenta = {
  producto_id?: string | null;
  servicio_id?: string | null;
  orden_repuesto_id?: string;
  unidad_id?: string | null;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
};

export type PagoEntrada = {
  monto: number;
  metodo: MetodoPago;
  referencia?: string;
  nota?: string;
};

const SELECCION_VENTA =
  "id, numero, fecha, tipo, estado, subtotal, descuento, total, fecha_vencimiento," +
  "cliente_id, cliente, telefono, orden_id, orden_numero, pagado, saldo, items";

export async function listarVentas(): Promise<VentaResumen[]> {
  const { data, error } = await cliente()
    .from("v_ventas_resumen")
    .select(SELECCION_VENTA)
    .order("fecha", { ascending: false })
    .limit(200);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as VentaResumen[];
}

export async function obtenerVenta(id: string): Promise<VentaDetalle> {
  const [cabecera, items, pagos] = await Promise.all([
    cliente().from("v_ventas_resumen").select(SELECCION_VENTA).eq("id", id).single(),
    cliente()
      .from("venta_items")
      .select("id, descripcion, cantidad, precio_unitario, subtotal, producto_id, servicio_id")
      .eq("venta_id", id)
      .order("descripcion"),
    cliente()
      .from("pagos")
      .select("id, fecha, monto, metodo, referencia, nota")
      .eq("venta_id", id)
      .order("fecha"),
  ]);

  if (cabecera.error) throw new Error(mensajeError(cabecera.error));
  if (items.error) throw new Error(mensajeError(items.error));
  if (pagos.error) throw new Error(mensajeError(pagos.error));

  return {
    ...(cabecera.data as unknown as VentaResumen),
    venta_items: (items.data ?? []) as unknown as VentaItem[],
    pagos: (pagos.data ?? []) as unknown as Pago[],
  };
}

export async function ventaDeOrden(ordenId: string): Promise<VentaResumen | null> {
  const { data, error } = await cliente()
    .from("v_ventas_resumen")
    .select(SELECCION_VENTA)
    .eq("orden_id", ordenId)
    .maybeSingle();

  if (error) throw new Error(mensajeError(error));
  return (data as unknown as VentaResumen | null) ?? null;
}

export async function listarCuentas(): Promise<CuentaPorCobrar[]> {
  const { data, error } = await cliente()
    .from("v_cuentas_por_cobrar")
    .select(
      "venta_id, numero, fecha, fecha_vencimiento, total, cliente, telefono, pagado, saldo, vencida",
    )
    .order("fecha_vencimiento", { ascending: true, nullsFirst: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as CuentaPorCobrar[];
}

export async function cajaDelDia(fecha: string): Promise<CajaMetodo[]> {
  if (esDemo) {
    const movimientos = await cajaMovimientosDelDia(fecha);
    const totales = new Map<MetodoPago, number>();
    for (const movimiento of movimientos) {
      totales.set(
        movimiento.metodo,
        (totales.get(movimiento.metodo) ?? 0) + Number(movimiento.monto),
      );
    }
    return [...totales].map(([metodo, total]) => ({ fecha, metodo, total }));
  }

  const { data, error } = await cliente()
    .from("v_caja_por_metodo")
    .select("fecha, metodo, total")
    .eq("fecha", fecha);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as CajaMetodo[];
}

export async function cajaMovimientosDelDia(fecha: string): Promise<CajaMovimiento[]> {
  const { data, error } = await cliente()
    .from("v_caja_movimientos")
    .select(
      "id, fecha, fecha_hora, monto, metodo, venta_numero, tipo, cliente, guia_numero, servicio, descripcion",
    )
    .eq("fecha", fecha)
    .order("fecha_hora", { ascending: false });

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as CajaMovimiento[];
}

export async function listarCierres(): Promise<CierreCaja[]> {
  const { data, error } = await cliente()
    .from("cierres_caja")
    .select(
      "id, fecha, monto_inicial, estado, abierto_en, cerrado_en, observaciones," +
        "cierre_caja_detalle(metodo, monto_sistema, monto_contado, diferencia)",
    )
    .order("fecha", { ascending: false })
    .limit(60);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as CierreCaja[];
}

export async function abrirCaja(datos: { fecha: string; montoInicial: number }) {
  const { data, error } = await cliente().rpc("abrir_caja", {
    p_fecha: datos.fecha,
    p_monto_inicial: datos.montoInicial,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { cierre_id: string; fecha: string; monto_inicial: number };
}

export async function listarCotizaciones(): Promise<Cotizacion[]> {
  const { data, error } = await cliente()
    .from("cotizaciones")
    .select(
      "id, numero, fecha, validez_hasta, estado, total, notas, clientes(nombre, telefono)," +
        "cotizacion_opciones(id, nombre, descripcion, total," +
        "cotizacion_items(id, descripcion, cantidad, precio_unitario, subtotal))",
    )
    .order("fecha", { ascending: false })
    .limit(100);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as Cotizacion[];
}

export async function registrarVenta(datos: {
  clienteId: string | null;
  ordenId: string | null;
  items: LineaVenta[];
  pagos: PagoEntrada[];
  fechaVencimiento: string | null;
}) {
  const { data, error } = await cliente().rpc("registrar_venta", {
    p_cliente_id: datos.clienteId,
    p_orden_id: datos.ordenId,
    p_items: datos.items,
    p_pagos: datos.pagos,
    p_fecha_vencimiento: datos.fechaVencimiento || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { venta_id: string; numero: string; total: number; pagado: number; saldo: number };
}

export async function registrarPago(datos: {
  ventaId: string;
  monto: number;
  metodo: MetodoPago;
  referencia: string;
  nota: string;
}) {
  const { data, error } = await cliente().rpc("registrar_pago", {
    p_venta_id: datos.ventaId,
    p_monto: datos.monto,
    p_metodo: datos.metodo,
    p_referencia: datos.referencia.trim() || null,
    p_nota: datos.nota.trim() || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { saldo: number };
}

export type CotizacionEntrada = {
  clienteId: string;
  validezHasta: string;
  notas: string;
  opciones: {
    nombre: string;
    descripcion: string;
    items: {
      tipo: "producto" | "servicio" | "manual";
      producto_id?: string | null;
      servicio_id?: string | null;
      descripcion: string;
      cantidad: number;
      precio_unitario: number;
    }[];
  }[];
};

export async function registrarCotizacion(datos: CotizacionEntrada) {
  const { data, error } = await cliente().rpc("registrar_cotizacion", {
    p_cliente_id: datos.clienteId,
    p_opciones: datos.opciones,
    p_validez_hasta: datos.validezHasta || null,
    p_notas: datos.notas.trim() || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as { cotizacion_id: string; numero: string; total: number };
}

export async function cambiarEstadoCotizacion(id: string, estado: EstadoCotizacion) {
  const { error } = await cliente().rpc("cambiar_estado_cotizacion", {
    p_cotizacion_id: id,
    p_estado: estado,
  });
  if (error) throw new Error(mensajeError(error));
}

export async function cerrarCaja(datos: {
  fecha: string;
  montoInicial: number;
  conteos: Record<string, string>;
  observaciones: string;
}) {
  const { data, error } = await cliente().rpc("cerrar_caja", {
    p_fecha: datos.fecha,
    p_monto_inicial: datos.montoInicial,
    p_conteos: datos.conteos,
    p_observaciones: datos.observaciones.trim() || null,
  });

  if (error) throw new Error(mensajeError(error));
  return data as {
    cierre_id: string;
    fecha: string;
    total_sistema: number;
    total_contado: number;
    diferencia: number;
    detalle: { metodo: MetodoPago; sistema: number; contado: number; diferencia: number }[];
  };
}

export type InformeTecnico = {
  id: string;
  numero: string;
  orden_id: string | null;
  orden_numero: string | null;
  cliente_nombre: string;
  cliente_documento: string | null;
  cliente_telefono: string | null;
  equipo_codigo: string | null;
  equipo_tipo: string | null;
  equipo_marca: string | null;
  equipo_modelo: string | null;
  equipo_serie: string | null;
  defectos_reportados: string | null;
  diagnostico: string | null;
  solucion: string;
  tecnico: string | null;
  garantia_dias: number | null;
  creado_por: string | null;
  creado_en: string;
};

export type NuevoInforme = {
  ordenId: string;
  ordenNumero: string;
  clienteNombre: string;
  clienteDocumento: string;
  clienteTelefono: string;
  equipoCodigo: string;
  equipoTipo: string;
  equipoMarca: string;
  equipoModelo: string;
  equipoSerie: string;
  defectosReportados: string;
  diagnostico: string;
  solucion: string;
  tecnico: string;
  garantiaDias: number | null;
};

export async function listarInformes(): Promise<InformeTecnico[]> {
  const { data, error } = await cliente()
    .from("informes_tecnicos")
    .select("*")
    .order("creado_en", { ascending: false })
    .limit(200);

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as unknown as InformeTecnico[];
}

export async function obtenerInforme(id: string): Promise<InformeTecnico> {
  const { data, error } = await cliente()
    .from("informes_tecnicos")
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw new Error(mensajeError(error));
  return data as unknown as InformeTecnico;
}

export async function crearInforme(datos: NuevoInforme) {
  const { data, error } = await cliente().rpc("crear_informe", {
    p_orden_id: datos.ordenId || null,
    p_informe: {
      orden_numero: datos.ordenNumero.trim() || null,
      cliente_nombre: datos.clienteNombre.trim(),
      cliente_documento: datos.clienteDocumento.trim() || null,
      cliente_telefono: datos.clienteTelefono.trim() || null,
      equipo_codigo: datos.equipoCodigo.trim() || null,
      equipo_tipo: datos.equipoTipo.trim() || null,
      equipo_marca: datos.equipoMarca.trim() || null,
      equipo_modelo: datos.equipoModelo.trim() || null,
      equipo_serie: datos.equipoSerie.trim() || null,
      defectos_reportados: datos.defectosReportados.trim() || null,
      diagnostico: datos.diagnostico.trim() || null,
      solucion: datos.solucion.trim(),
      tecnico: datos.tecnico.trim() || null,
      garantia_dias: datos.garantiaDias,
    },
  });

  if (error) throw new Error(mensajeError(error));
  return data as { informe_id: string; numero: string };
}

export async function unidadesDisponibles(productoId: string) {
  const { data, error } = await cliente()
    .from("v_unidades_disponibles")
    .select("id, numero_serie, producto_id")
    .eq("producto_id", productoId)
    .order("numero_serie");

  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as { id: string; numero_serie: string; producto_id: string }[];
}

/** Fecha de hoy en formato YYYY-MM-DD, en la zona horaria del equipo. */
export function hoyISO() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const fecha = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric" });
const fechaHora = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// Las columnas de tipo date llegan como "2026-11-28"; sin la hora se
// interpretarían como medianoche UTC y mostrarían el día anterior en Perú.
const aFecha = (valor: string) =>
  new Date(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00` : valor);

export const verFecha = (iso: string | null) => (iso ? fecha.format(aFecha(iso)) : "—");
export const verFechaHora = (iso: string | null) => (iso ? fechaHora.format(aFecha(iso)) : "—");
export const soles = (n: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(n);

export function diasHasta(fecha: string | null) {
  if (!fecha) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((aFecha(fecha).getTime() - hoy.getTime()) / 86_400_000);
}

export const tipoEquipo: Record<string, string> = {
  laptop: "Laptop",
  pc: "PC de escritorio",
  impresora: "Impresora",
  otro: "Otro",
};

export const documento: Record<string, string> = {
  DNI: "DNI",
  RUC: "RUC",
  CE: "Carné de extranjería",
  PASAPORTE: "Pasaporte",
};

export function estaAtrasada(o: { fecha_compromiso: string | null; estado: EstadoOrden }) {
  if (!o.fecha_compromiso) return false;
  if (ESTADOS_CERRADOS.includes(o.estado)) return false;
  return new Date(o.fecha_compromiso).getTime() < Date.now();
}
