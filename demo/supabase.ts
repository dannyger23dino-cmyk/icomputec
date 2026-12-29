/* Capa de datos del sistema: imita las consultas que usan las pantallas y
   guarda todo en el navegador (localStorage), para que lo registrado no se
   pierda al recargar. No envía nada a Supabase. */

import { tablas, USUARIO_DEMO, type Fila } from "@/demo/datos";

const CLAVE = "icomputec-datos-v5";

function cargar() {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (!guardado) return;
    const datos = JSON.parse(guardado) as Record<string, Fila[]>;
    let normalizado = false;
    for (const [tabla, filas] of Object.entries(datos)) {
      if (!Array.isArray(filas)) continue;
      tablas[tabla] = filas;
      if (tabla === "productos") {
        for (const producto of filas) {
          if (producto.activo === undefined) {
            producto.activo = true;
            normalizado = true;
          }
          if (producto.stock_actual === undefined) {
            producto.stock_actual = 0;
            normalizado = true;
          }
          if (producto.costo_ultimo === undefined) {
            producto.costo_ultimo = 0;
            normalizado = true;
          }
          if (producto.ultimo_movimiento_en === undefined) {
            producto.ultimo_movimiento_en = null;
            normalizado = true;
          }
        }
      }
    }
    if (normalizado) guardar();
  } catch {
    /* si lo guardado está dañado se arranca con los datos iniciales */
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(tablas));
  } catch {
    /* sin espacio en el navegador: el sistema sigue trabajando en memoria */
  }
}

cargar();

type Respuesta = { data: any; error: { message: string } | null };

let contador = 0;
const nuevoId = (prefijo: string) => `${prefijo}-${Date.now().toString(36)}-${++contador}`;

const filasDe = (tabla: string) => (tablas[tabla] ??= []);
const vacio = (): Respuesta => ({ data: null, error: null });

class Consulta implements PromiseLike<Respuesta> {
  private filtros: ((f: Fila) => boolean)[] = [];
  private orden: { col: string; asc: boolean; nulosPrimero: boolean } | null = null;
  private tope: number | null = null;
  private modo: "lista" | "uno" | "quizas" = "lista";

  constructor(private filas: Fila[]) {}

  select() {
    return this;
  }

  eq(col: string, valor: unknown) {
    this.filtros.push((f) => f[col] === valor);
    return this;
  }

  in(col: string, valores: unknown[]) {
    const permitidos = new Set(valores);
    this.filtros.push((f) => permitidos.has(f[col]));
    return this;
  }

  order(col: string, opciones: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    this.orden = {
      col,
      asc: opciones.ascending !== false,
      nulosPrimero: opciones.nullsFirst === true,
    };
    return this;
  }

  limit(n: number) {
    this.tope = n;
    return this;
  }

  single() {
    this.modo = "uno";
    return this;
  }

  maybeSingle() {
    this.modo = "quizas";
    return this;
  }

  private ejecutar(): Respuesta {
    let resultado = this.filas.filter((f) => this.filtros.every((pasa) => pasa(f)));

    if (this.orden) {
      const { col, asc, nulosPrimero } = this.orden;
      resultado = [...resultado].sort((a, b) => {
        const va = a[col] ?? null;
        const vb = b[col] ?? null;
        if (va === null && vb === null) return 0;
        if (va === null) return nulosPrimero ? -1 : 1;
        if (vb === null) return nulosPrimero ? 1 : -1;
        const comparacion = va < vb ? -1 : va > vb ? 1 : 0;
        return asc ? comparacion : -comparacion;
      });
    }

    if (this.tope !== null) resultado = resultado.slice(0, this.tope);

    if (this.modo === "uno") {
      return resultado.length
        ? { data: resultado[0], error: null }
        : { data: null, error: { message: "No se encontró el registro." } };
    }
    if (this.modo === "quizas") return { data: resultado[0] ?? null, error: null };
    return { data: resultado, error: null };
  }

  then(ok?: (v: Respuesta) => unknown, mal?: (e: unknown) => unknown) {
    return Promise.resolve(this.ejecutar()).then(ok, mal);
  }
}

class Insercion implements PromiseLike<Respuesta> {
  private creada: Fila;

  constructor(tabla: string, datos: Fila, filas: Fila[]) {
    this.creada = { creado_en: new Date().toISOString(), ...datos, id: datos.id ?? nuevoId(tabla) };
    filas.push(this.creada);
  }

  select() {
    return this;
  }

  single() {
    return this;
  }

  then(ok?: (v: Respuesta) => unknown, mal?: (e: unknown) => unknown) {
    guardar();
    return Promise.resolve({ data: this.creada, error: null }).then(ok, mal);
  }
}

class Actualizacion implements PromiseLike<Respuesta> {
  constructor(private filas: Fila[], private campos: Fila) {}

  eq(col: string, valor: unknown) {
    for (const fila of this.filas) {
      if (fila[col] === valor) Object.assign(fila, this.campos);
    }
    guardar();
    return this;
  }

  then(ok?: (v: Respuesta) => unknown, mal?: (e: unknown) => unknown) {
    return Promise.resolve(vacio()).then(ok, mal);
  }
}

/* ------------------------------------------------------------------ */
/* Sesión                                                              */
/* ------------------------------------------------------------------ */

type Oyente = (evento: string, sesion: any) => void;
const oyentes: Oyente[] = [];
let sesion: any = { user: { ...USUARIO_DEMO, email: "danny@icomputec.pe" } };

const auth = {
  getSession: async () => ({ data: { session: sesion }, error: null }),
  onAuthStateChange: (cb: Oyente) => {
    oyentes.push(cb);
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            const i = oyentes.indexOf(cb);
            if (i >= 0) oyentes.splice(i, 1);
          },
        },
      },
    };
  },
  signInWithPassword: async ({ email }: { email: string; password: string }) => {
    const id = email.startsWith("tecnico")
      ? "u-sergio"
      : email.startsWith("recepcion")
        ? "u-rec1"
        : "u-danny";
    sesion = { user: { id, email } };
    oyentes.forEach((cb) => cb("SIGNED_IN", sesion));
    return { data: { session: sesion }, error: null };
  },
  signOut: async () => {
    sesion = null;
    oyentes.forEach((cb) => cb("SIGNED_OUT", null));
    return { error: null };
  },
  getUser: async () => ({ data: { user: sesion?.user ?? null }, error: null }),
};

/* ------------------------------------------------------------------ */
/* Operaciones (equivalen a las funciones de la base de datos)          */
/* ------------------------------------------------------------------ */

const hoyISO = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function siguienteNumero(tabla: string, prefijo: string, ancho = 4) {
  const mayor = filasDe(tabla).reduce((max, f) => {
    const n = Number(String(f.numero).split("-").pop());
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  return `${prefijo}-${new Date().getFullYear()}-${String(mayor + 1).padStart(ancho, "0")}`;
}

const perfilActual = () => {
  const id = sesion?.user?.id;
  const perfil = filasDe("perfiles").find((p) => p.id === id);
  return perfil ? { nombre_completo: perfil.nombre_completo } : null;
};

function movimientosCajaDemo() {
  const formatoFecha = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return filasDe("pagos").flatMap((pago) => {
    const venta = filasDe("v_ventas_resumen").find((v) => v.id === pago.venta_id);
    if (!venta || venta.estado !== "completada") return [];

    const items = filasDe("venta_items").filter((item) => item.venta_id === venta.id);
    const orden = venta.orden_id
      ? filasDe("ordenes_servicio").find((o) => o.id === venta.orden_id)
      : null;
    const servicio = orden?.servicio_id
      ? filasDe("servicios").find((s) => s.id === orden.servicio_id)?.nombre
      : items.find((item) => item.servicio_id)?.descripcion;
    const partesFecha = formatoFecha.formatToParts(new Date(pago.fecha));
    const fecha = `${partesFecha.find((p) => p.type === "year")?.value}-${partesFecha.find((p) => p.type === "month")?.value}-${partesFecha.find((p) => p.type === "day")?.value}`;

    return [
      {
        id: pago.id,
        fecha,
        fecha_hora: pago.fecha,
        monto: pago.monto,
        metodo: pago.metodo,
        venta_numero: venta.numero,
        tipo: venta.tipo,
        cliente: venta.cliente || "Cliente varios",
        guia_numero: venta.orden_numero,
        servicio: servicio || (venta.tipo === "orden_servicio" ? "Servicio técnico" : "Venta de productos"),
        descripcion: items.length
          ? items.map((item) => `${item.cantidad} × ${item.descripcion}`).join(" · ")
          : "Sin detalle registrado",
      },
    ];
  });
}

function moverStock(productoId: string, cantidad: number, tipo: string, nota: string, referencia: string | null) {
  const producto = filasDe("productos").find((p) => p.id === productoId);
  if (!producto) return;
  producto.stock_actual = Math.max(0, producto.stock_actual + cantidad);
  producto.ultimo_movimiento_en = new Date().toISOString();
  filasDe("movimientos_inventario").push({
    id: nuevoId("mov"),
    producto_id: productoId,
    tipo,
    cantidad,
    costo_unitario: producto.costo_ultimo,
    referencia_tipo: referencia ? "venta" : "manual",
    referencia_id: referencia,
    nota,
    creado_en: new Date().toISOString(),
    perfiles: perfilActual(),
  });
}

type Entrada = Record<string, any>;

function crearGuia(a: Entrada) {
  const cliente = a.p_cliente_id
    ? filasDe("clientes").find((c) => c.id === a.p_cliente_id)
    : filasDe("clientes").find((c) => c.numero_documento === a.p_cliente.numero_documento);
  const fichaCliente =
    cliente ??
    (() => {
      const nueva = {
        id: nuevoId("cli"),
        tipo_documento: a.p_cliente.tipo_documento,
        numero_documento: a.p_cliente.numero_documento,
        nombre: a.p_cliente.nombre,
        telefono: a.p_cliente.telefono || null,
      };
      filasDe("clientes").push(nueva);
      return nueva;
    })();

  const equipoExistente = a.p_equipo_id
    ? filasDe("equipos").find((e) => e.id === a.p_equipo_id)
    : null;
  const codigo = `EQ-${String(filasDe("equipos").length + 1).padStart(4, "0")}`;
  const fichaEquipo =
    equipoExistente ??
    (() => {
      const nuevo = {
        id: nuevoId("eq"),
        codigo,
        tipo: a.p_equipo.tipo,
        marca: a.p_equipo.marca || null,
        modelo: a.p_equipo.modelo || null,
        numero_serie: a.p_equipo.numero_serie || null,
        qr_token: nuevoId("qr"),
        creado_en: new Date().toISOString(),
        activo: true,
        cliente_id: fichaCliente.id,
        clientes: {
          id: fichaCliente.id,
          nombre: fichaCliente.nombre,
          telefono: fichaCliente.telefono,
          numero_documento: fichaCliente.numero_documento,
          tipo_documento: fichaCliente.tipo_documento,
        },
      };
      filasDe("equipos").push(nuevo);
      return nuevo;
    })();

  const motivoReingreso = a.p_orden.motivo_reingreso || "nuevo";
  const ordenOrigenId = a.p_orden.orden_origen_id || null;
  if (!a.p_orden.fecha_compromiso) throw new Error("fecha_compromiso_obligatoria");
  if (
    (motivoReingreso === "nuevo" && ordenOrigenId) ||
    (motivoReingreso !== "nuevo" && !ordenOrigenId)
  ) {
    throw new Error("origen_reingreso_obligatorio");
  }
  if (ordenOrigenId) {
    const origen = filasDe("ordenes_servicio").find((o) => o.id === ordenOrigenId);
    if (!origen || origen.equipo_id !== fichaEquipo.id) {
      throw new Error("guia_origen_equipo_distinto");
    }
    if (
      motivoReingreso === "garantia" &&
      !filasDe("v_garantias_detalle").some(
        (g) =>
          g.orden_id === ordenOrigenId &&
          g.equipo_id === fichaEquipo.id &&
          g.estado_calculado === "vigente",
      )
    ) {
      throw new Error("garantia_no_vigente");
    }
  }

  const servicio = filasDe("servicios").find((s) => s.id === a.p_orden.servicio_id);
  const tecnico = filasDe("perfiles").find((p) => p.id === a.p_orden.tecnico_id);
  const numero = siguienteNumero("ordenes_servicio", "O");
  const orden = {
    id: nuevoId("ord"),
    numero,
    estado: "recibido",
    fecha_ingreso: new Date().toISOString(),
    fecha_compromiso: a.p_orden.fecha_compromiso || null,
    fecha_entrega: null,
    motivo_reingreso: motivoReingreso,
    orden_origen_id: ordenOrigenId,
    orden_origen: ordenOrigenId
      ? { numero: filasDe("ordenes_servicio").find((o) => o.id === ordenOrigenId)?.numero ?? "" }
      : null,
    precio_servicio: a.p_orden.precio_servicio,
    tecnico_id: a.p_orden.tecnico_id || null,
    garantia_dias: a.p_orden.garantia_dias,
    servicio_id: a.p_orden.servicio_id,
    procesador: a.p_orden.procesador || null,
    memoria: a.p_orden.memoria || null,
    almacenamiento: a.p_orden.almacenamiento || null,
    placa_madre: a.p_orden.placa_madre || null,
    pantalla: a.p_orden.pantalla || null,
    lector_optico: a.p_orden.lector_optico || null,
    bateria: a.p_orden.bateria || null,
    adaptador: a.p_orden.adaptador || null,
    defectos_reportados: a.p_orden.defectos_reportados || null,
    observaciones: a.p_orden.observaciones || null,
    defectos_encontrados: null,
    solucion: null,
    equipos: fichaEquipo,
    servicios: servicio ? { nombre: servicio.nombre } : null,
    perfiles: tecnico ? { nombre_completo: tecnico.nombre_completo } : null,
  };
  filasDe("ordenes_servicio").push(orden);
  filasDe("orden_historial").push({
    id: nuevoId("hist"),
    orden_id: orden.id,
    estado_anterior: null,
    estado_nuevo: "recibido",
    comentario: "Guía creada en recepción.",
    creado_en: new Date().toISOString(),
    perfiles: perfilActual(),
  });

  return { orden_id: orden.id, numero, equipo_id: fichaEquipo.id, codigo: fichaEquipo.codigo };
}

function registrarVenta(a: Entrada) {
  const items: Entrada[] = a.p_items ?? [];
  const pagos: Entrada[] = a.p_pagos ?? [];
  const total = items.reduce((s, i) => s + Number(i.cantidad) * Number(i.precio_unitario), 0);
  const pagado = pagos.reduce((s, p) => s + Number(p.monto), 0);
  const saldo = Math.max(0, total - pagado);
  const numero = siguienteNumero("v_ventas_resumen", "V");
  const ventaId = nuevoId("venta");
  const cliente = a.p_cliente_id ? filasDe("clientes").find((c) => c.id === a.p_cliente_id) : null;
  const orden = a.p_orden_id ? filasDe("ordenes_servicio").find((o) => o.id === a.p_orden_id) : null;
  const repuestosVinculados = items.flatMap((item) => {
    if (!item.orden_repuesto_id) return [];
    if (!orden || item.producto_id) throw new Error("repuesto_no_existe");
    const repuesto = filasDe("orden_repuestos").find((r) => r.id === item.orden_repuesto_id);
    if (!repuesto || repuesto.orden_id !== orden.id) throw new Error("repuesto_no_existe");
    if (repuesto.venta_id) throw new Error("repuesto_ya_cobrado");
    if (
      Number(item.cantidad) * Number(item.precio_unitario) !==
      repuesto.cantidad * Number(repuesto.precio_unitario)
    ) {
      throw new Error("repuesto_no_existe");
    }
    return [repuesto];
  });
  const fecha = new Date().toISOString();

  filasDe("v_ventas_resumen").unshift({
    id: ventaId,
    numero,
    fecha,
    tipo: orden ? "orden_servicio" : "mostrador",
    estado: "completada",
    subtotal: total,
    descuento: 0,
    total,
    fecha_vencimiento: a.p_fecha_vencimiento || null,
    cliente_id: cliente?.id ?? null,
    cliente: cliente?.nombre ?? "Cliente varios",
    telefono: cliente?.telefono ?? null,
    orden_id: orden?.id ?? null,
    orden_numero: orden?.numero ?? null,
    pagado,
    saldo,
    items: items.length,
  });

  for (const item of items) {
    filasDe("venta_items").push({
      id: nuevoId("item"),
      venta_id: ventaId,
      descripcion: item.descripcion,
      cantidad: item.cantidad,
      precio_unitario: item.precio_unitario,
      subtotal: Number(item.cantidad) * Number(item.precio_unitario),
      producto_id: item.producto_id ?? null,
      servicio_id: item.servicio_id ?? null,
    });
    if (item.producto_id) {
      moverStock(item.producto_id, -Number(item.cantidad), "salida_venta", `Venta ${numero}`, ventaId);
    }
    if (item.unidad_id) {
      const unidad = filasDe("unidades_serializadas").find((u) => u.id === item.unidad_id);
      if (unidad) {
        unidad.estado = "vendido";
        unidad.fecha_venta = fecha;
      }
      const disponible = filasDe("v_unidades_disponibles").findIndex((u) => u.id === item.unidad_id);
      if (disponible >= 0) filasDe("v_unidades_disponibles").splice(disponible, 1);
    }
  }

  for (const repuesto of repuestosVinculados) repuesto.venta_id = ventaId;

  for (const pago of pagos) {
    filasDe("pagos").push({
      id: nuevoId("pago"),
      venta_id: ventaId,
      fecha,
      monto: Number(pago.monto),
      metodo: pago.metodo,
      referencia: pago.referencia || null,
      nota: pago.nota || null,
    });
    const dia = hoyISO();
    const fila = filasDe("v_caja_por_metodo").find((m) => m.fecha === dia && m.metodo === pago.metodo);
    if (fila) fila.total += Number(pago.monto);
    else filasDe("v_caja_por_metodo").push({ fecha: dia, metodo: pago.metodo, total: Number(pago.monto) });
  }

  if (saldo > 0.009) {
    filasDe("v_cuentas_por_cobrar").push({
      venta_id: ventaId,
      numero,
      fecha,
      fecha_vencimiento: a.p_fecha_vencimiento || null,
      total,
      cliente: cliente?.nombre ?? "Cliente varios",
      telefono: cliente?.telefono ?? null,
      pagado,
      saldo,
      vencida: false,
    });
  }

  return { venta_id: ventaId, numero, total, pagado, saldo };
}

const operaciones: Record<string, (a: Entrada) => any> = {
  crear_guia: crearGuia,

  cambiar_estado_orden: (a) => {
    const orden = filasDe("ordenes_servicio").find((o) => o.id === a.p_orden_id);
    if (!orden) throw new Error("Orden no encontrada.");
    const anterior = orden.estado;
    orden.estado = a.p_estado;
    if (a.p_estado === "entregado" && !orden.fecha_entrega) {
      orden.fecha_entrega = new Date().toISOString();
    }
    filasDe("orden_historial").push({
      id: nuevoId("hist"),
      orden_id: orden.id,
      estado_anterior: anterior,
      estado_nuevo: a.p_estado,
      comentario: a.p_comentario || null,
      creado_en: new Date().toISOString(),
      perfiles: perfilActual(),
    });
    return null;
  },

  guardar_diagnostico: (a) => {
    const orden = filasDe("ordenes_servicio").find((o) => o.id === a.p_orden_id);
    if (orden) {
      orden.defectos_encontrados = a.p_encontrados || null;
      orden.solucion = a.p_solucion || null;
      orden.precio_servicio = a.p_precio;
      orden.garantia_dias = a.p_garantia;
    }
    return null;
  },

  registrar_compra: (a) => {
    const compra = { id: nuevoId("compra"), numero: siguienteNumero("compras", "C"), total: 0 };
    let total = 0;
    for (const item of a.p_items ?? []) {
      const producto = filasDe("productos").find((p) => p.id === item.producto_id);
      if (producto) {
        producto.stock_actual += Number(item.cantidad);
        producto.costo_ultimo = Number(item.costo_unitario);
        total += Number(item.cantidad) * Number(item.costo_unitario);
      }
      filasDe("movimientos_inventario").push({
        id: nuevoId("mov"),
        producto_id: item.producto_id,
        tipo: "entrada_compra",
        cantidad: Number(item.cantidad),
        costo_unitario: Number(item.costo_unitario),
        referencia_tipo: "compra",
        referencia_id: compra.id,
        nota: a.p_nota || null,
        creado_en: new Date().toISOString(),
        perfiles: perfilActual(),
      });
      for (const serie of item.seriales ?? []) {
        filasDe("unidades_serializadas").push({
          id: nuevoId("uni"),
          producto_id: item.producto_id,
          numero_serie: serie,
          estado: "disponible",
          costo_unitario: Number(item.costo_unitario),
          fecha_ingreso: a.p_fecha || hoyISO(),
          fecha_venta: null,
          notas: null,
        });
        filasDe("v_unidades_disponibles").push({ id: nuevoId("uni"), numero_serie: serie, producto_id: item.producto_id });
      }
    }
    compra.total = total;
    return { compra_id: compra.id, numero: compra.numero, total };
  },

  ajustar_stock: (a) => {
    moverStock(a.p_producto_id, Number(a.p_cantidad), "ajuste", a.p_nota || "Ajuste manual", null);
    return null;
  },

  quitar_repuesto: (a) => {
    const filas = filasDe("orden_repuestos");
    const i = filas.findIndex((r) => r.id === a.p_item_id);
    if (i >= 0) {
      const repuesto = filas[i];
      if (repuesto.venta_id) throw new Error("repuesto_ya_cobrado");
      filas.splice(i, 1);
      moverStock(repuesto.producto_id, repuesto.cantidad, "devolucion", "Repuesto devuelto a stock", null);
    }
    return null;
  },

  registrar_venta: registrarVenta,

  cobrar_repuesto_orden: (a) => {
    const repuesto = filasDe("orden_repuestos").find((r) => r.id === a.p_item_id);
    if (!repuesto) throw new Error("repuesto_no_existe");
    if (repuesto.venta_id) throw new Error("repuesto_ya_cobrado");

    const orden = filasDe("ordenes_servicio").find((o) => o.id === repuesto.orden_id);
    const producto = filasDe("productos").find((p) => p.id === repuesto.producto_id);
    if (!orden || !producto) throw new Error("repuesto_no_existe");
    const total = Number(repuesto.cantidad) * Number(repuesto.precio_unitario);
    const pagos = (a.p_pagos ?? []) as Entrada[];
    const pagado = pagos.reduce((suma, pago) => suma + Number(pago.monto), 0);
    if (total <= 0) throw new Error("repuesto_sin_precio");
    if (pagos.length === 0 || pagos.some((pago) => Number(pago.monto) <= 0)) {
      throw new Error("pago_invalido");
    }
    if (pagado > total + 0.01) throw new Error("pago_excede_total");
    if (pagado < total - 0.01 && !a.p_fecha_vencimiento) {
      throw new Error("fecha_vencimiento_obligatoria");
    }
    if (a.p_fecha_vencimiento && a.p_fecha_vencimiento < hoyISO()) {
      throw new Error("fecha_vencimiento_pasada");
    }

    const resultado = registrarVenta({
      p_cliente_id: orden.equipos?.clientes?.id ?? null,
      p_orden_id: null,
      p_items: [
        {
          descripcion: `Repuesto ${producto.nombre} · guía ${orden.numero}`,
          cantidad: repuesto.cantidad,
          precio_unitario: repuesto.precio_unitario,
        },
      ],
      p_pagos: a.p_pagos ?? [],
      p_fecha_vencimiento: a.p_fecha_vencimiento || null,
    });
    repuesto.venta_id = resultado.venta_id;
    return resultado;
  },

  registrar_pago: (a) => {
    const venta = filasDe("v_ventas_resumen").find((v) => v.id === a.p_venta_id);
    if (!venta) throw new Error("venta_no_existe");
    const monto = Number(a.p_monto);
    filasDe("pagos").push({
      id: nuevoId("pago"),
      venta_id: venta.id,
      fecha: new Date().toISOString(),
      monto,
      metodo: a.p_metodo,
      referencia: a.p_referencia || null,
      nota: a.p_nota || null,
    });
    venta.pagado += monto;
    venta.saldo = Math.max(0, venta.total - venta.pagado);
    const cuenta = filasDe("v_cuentas_por_cobrar").find((c) => c.venta_id === venta.id);
    if (cuenta) {
      cuenta.pagado = venta.pagado;
      cuenta.saldo = venta.saldo;
    }
    const dia = hoyISO();
    const fila = filasDe("v_caja_por_metodo").find((m) => m.fecha === dia && m.metodo === a.p_metodo);
    if (fila) fila.total += monto;
    else filasDe("v_caja_por_metodo").push({ fecha: dia, metodo: a.p_metodo, total: monto });
    return { saldo: venta.saldo };
  },

  registrar_cotizacion: (a) => {
    const cliente = filasDe("clientes").find((c) => c.id === a.p_cliente_id);
    const numero = siguienteNumero("cotizaciones", "COT");
    const id = nuevoId("cot");
    const opciones = (a.p_opciones ?? []).map((opcion: Entrada, i: number) => {
      const items = (opcion.items ?? []).map((item: Entrada) => ({
        id: nuevoId("ci"),
        descripcion: item.descripcion,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
        subtotal: Number(item.cantidad) * Number(item.precio_unitario),
      }));
      return {
        id: nuevoId("op"),
        nombre: opcion.nombre || `Opción ${String.fromCharCode(65 + i)}`,
        descripcion: opcion.descripcion || null,
        total: items.reduce((s: number, i: Entrada) => s + i.subtotal, 0),
        cotizacion_items: items,
      };
    });
    const total = opciones.reduce((max: number, o: Entrada) => Math.max(max, o.total), 0);
    filasDe("cotizaciones").unshift({
      id,
      numero,
      fecha: new Date().toISOString(),
      validez_hasta: a.p_validez_hasta || null,
      estado: "borrador",
      total,
      notas: a.p_notas || null,
      clientes: cliente ? { nombre: cliente.nombre, telefono: cliente.telefono } : null,
      cotizacion_opciones: opciones,
    });
    return { cotizacion_id: id, numero, total };
  },

  cambiar_estado_cotizacion: (a) => {
    const cotizacion = filasDe("cotizaciones").find((c) => c.id === a.p_cotizacion_id);
    if (cotizacion) cotizacion.estado = a.p_estado;
    return null;
  },

  seguimiento_publico_qr: (a) => {
    const equipo = filasDe("equipos").find((e) => e.qr_token === a.p_qr_token);
    if (!equipo) return [];

    const cliente =
      equipo.clientes ?? filasDe("clientes").find((c) => c.id === equipo.cliente_id);
    if (!cliente) return [];

    const orden = filasDe("ordenes_servicio")
      .filter((o) => o.equipo_id === equipo.id)
      .sort((a, b) => b.fecha_ingreso.localeCompare(a.fecha_ingreso))[0];
    const servicio = orden
      ? filasDe("servicios").find((s) => s.id === orden.servicio_id)
      : null;
    const historial = orden
      ? filasDe("orden_historial")
          .filter((h) => h.orden_id === orden.id)
          .sort((a, b) => a.creado_en.localeCompare(b.creado_en))
          .map((h) => ({ estado: h.estado_nuevo, fecha: h.creado_en }))
      : [];

    return [
      {
        equipo_codigo: equipo.codigo,
        equipo_tipo: equipo.tipo,
        equipo_marca: equipo.marca,
        equipo_modelo: equipo.modelo,
        cliente_nombre: cliente.nombre,
        cliente_telefono: cliente.telefono,
        cliente_tipo_documento: cliente.tipo_documento,
        cliente_numero_documento: cliente.numero_documento,
        guia_numero: orden?.numero ?? null,
        servicio_nombre: servicio?.nombre ?? orden?.servicios?.nombre ?? null,
        estado: orden?.estado ?? null,
        fecha_ingreso: orden?.fecha_ingreso ?? null,
        fecha_compromiso: orden?.fecha_compromiso ?? null,
        fecha_entrega: orden?.fecha_entrega ?? null,
        historial,
      },
    ];
  },

  crear_informe: (a) => {
    const datos = (a.p_informe ?? {}) as Entrada;
    if (!String(datos.cliente_nombre ?? "").trim()) throw new Error("cliente_obligatorio");
    if (!String(datos.solucion ?? "").trim()) throw new Error("solucion_obligatoria");
    const numero = siguienteNumero("informes_tecnicos", "INF");
    const id = nuevoId("informe");
    filasDe("informes_tecnicos").unshift({
      id,
      numero,
      orden_id: a.p_orden_id || null,
      ...datos,
      creado_por: sesion?.user?.id ?? null,
      creado_en: new Date().toISOString(),
    });
    return { informe_id: id, numero };
  },

  abrir_caja: (a) => {
    const fecha = String(a.p_fecha ?? "");
    const montoInicial = Number(a.p_monto_inicial);
    if (!fecha) throw new Error("fecha_invalida");
    if (!Number.isFinite(montoInicial) || montoInicial < 0) {
      throw new Error("monto_inicial_invalido");
    }

    let cierre = filasDe("cierres_caja").find((c) => c.fecha === fecha);
    if (cierre?.estado === "cerrado") throw new Error("caja_ya_cerrada");
    if (!cierre) {
      cierre = {
        id: nuevoId("cierre"),
        fecha,
        monto_inicial: montoInicial,
        estado: "abierto",
        abierto_en: new Date().toISOString(),
        cerrado_en: null,
        observaciones: null,
        cierre_caja_detalle: [],
      };
      filasDe("cierres_caja").unshift(cierre);
    } else {
      cierre.monto_inicial = montoInicial;
    }

    return { cierre_id: cierre.id, fecha, monto_inicial: montoInicial };
  },

  cerrar_caja: (a) => {
    const cierre = filasDe("cierres_caja").find((c) => c.fecha === a.p_fecha);
    if (!cierre || cierre.estado !== "abierto") throw new Error("caja_no_abierta");
    const movimientos = movimientosCajaDemo().filter((movimiento) => movimiento.fecha === a.p_fecha);
    const detalle = Object.entries(a.p_conteos as Record<string, string>).map(([metodo, valor]) => {
      const cobrado = movimientos
        .filter((movimiento) => movimiento.metodo === metodo)
        .reduce((total, movimiento) => total + Number(movimiento.monto), 0);
      const sistema = cobrado + (metodo === "efectivo" ? Number(cierre.monto_inicial) : 0);
      const contado = Number(valor) || 0;
      return { metodo, monto_sistema: sistema, monto_contado: contado, diferencia: contado - sistema };
    });
    const totalSistema = detalle.reduce((s, d) => s + d.monto_sistema, 0);
    const totalContado = detalle.reduce((s, d) => s + d.monto_contado, 0);
    cierre.estado = "cerrado";
    cierre.cerrado_en = new Date().toISOString();
    cierre.observaciones = a.p_observaciones || null;
    cierre.cierre_caja_detalle = detalle;
    return {
      cierre_id: cierre.id,
      fecha: a.p_fecha,
      total_sistema: totalSistema,
      total_contado: totalContado,
      diferencia: totalContado - totalSistema,
      detalle: detalle.map((d) => ({
        metodo: d.metodo,
        sistema: d.monto_sistema,
        contado: d.monto_contado,
        diferencia: d.diferencia,
      })),
    };
  },
};

export const dbConfigurada = true;
export const esDemo = true;

export const supabase = {
  from(tabla: string) {
    const filas = tabla === "v_caja_movimientos" ? movimientosCajaDemo() : filasDe(tabla);
    return {
      select: () => new Consulta(filas),
      insert: (datos: Fila | Fila[]) =>
        Array.isArray(datos)
          ? new Insercion(tabla, datos[0], filas)
          : new Insercion(tabla, datos, filas),
      update: (campos: Fila) => new Actualizacion(filas, campos),
    };
  },
  rpc: async (nombre: string, argumentos: Entrada) => {
    const operacion = operaciones[nombre];
    if (!operacion) return { data: null, error: { message: `La operación ${nombre} no existe.` } };
    try {
      const data = operacion(argumentos);
      guardar();
      return { data, error: null };
    } catch (error) {
      return { data: null, error: { message: (error as Error).message } };
    }
  },
  auth,
};
