-- ============================================================================
-- ICOMPUTEC - Sistema de gestion de servicio tecnico
-- Esquema inicial: 24 tablas, 11 vistas, 5 funciones de trigger, politicas RLS
-- Ejecutar una sola vez en el editor SQL de Supabase (esquema public).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TIPOS ENUMERADOS
-- ----------------------------------------------------------------------------
create type rol_usuario        as enum ('administrador', 'tecnico', 'recepcion');
create type tipo_documento     as enum ('DNI', 'RUC', 'CE', 'PASAPORTE');
create type tipo_equipo        as enum ('laptop', 'pc', 'impresora', 'otro');
create type estado_orden       as enum ('recibido', 'diagnostico', 'esperando_repuesto',
                                        'esperando_aprobacion', 'en_reparacion', 'listo',
                                        'entregado', 'no_reparable', 'cancelado');
create type categoria_producto as enum ('repuesto', 'accesorio', 'laptop', 'otro');
create type control_stock      as enum ('cantidad', 'serie');
create type estado_unidad      as enum ('disponible', 'reservado', 'vendido',
                                        'en_garantia', 'devuelto', 'averiado', 'baja');
create type tipo_movimiento    as enum ('entrada_compra', 'salida_orden', 'salida_venta',
                                        'ajuste', 'devolucion');
create type ref_movimiento     as enum ('compra', 'orden', 'venta', 'manual');
create type estado_compra      as enum ('borrador', 'recibida', 'anulada');
create type estado_cotizacion  as enum ('borrador', 'enviada', 'aceptada', 'rechazada', 'vencida');
create type estado_venta       as enum ('completada', 'anulada');
create type tipo_venta         as enum ('mostrador', 'orden_servicio');
create type metodo_pago        as enum ('efectivo', 'yape', 'plin', 'tarjeta', 'transferencia');
create type estado_cierre      as enum ('abierto', 'cerrado');
create type estado_garantia    as enum ('vigente', 'vencida', 'anulada');
create type tipo_item          as enum ('producto', 'servicio', 'manual');
create type accion_auditoria   as enum ('crear', 'actualizar', 'anular');

-- ----------------------------------------------------------------------------
-- 2. MODULO BASE
-- ----------------------------------------------------------------------------

-- Personal de la empresa. Se enlaza 1:1 con el usuario de Supabase Auth.
create table perfiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  nombre_completo text not null,
  rol             rol_usuario not null default 'recepcion',
  documento       text,
  telefono        text,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now()
);

-- Datos de la empresa y parametros del sistema (rotacion, garantia por defecto).
create table configuracion (
  clave          text primary key,
  valor          text not null,
  actualizado_en timestamptz not null default now()
);

insert into configuracion (clave, valor) values
  ('empresa_nombre',        'ICOMPUTEC'),
  ('empresa_ruc',           ''),
  ('dias_sin_rotacion',     '90'),
  ('garantia_dias_default', '30'),
  ('dias_aviso_garantia',   '15')
on conflict (clave) do nothing;

-- Registro de cambios: quien modifico que y cuando.
create table auditoria (
  id             uuid primary key default gen_random_uuid(),
  tabla          text not null,
  registro_id    uuid not null,
  accion         accion_auditoria not null,
  usuario_id     uuid references perfiles (id),
  datos_antes    jsonb,
  datos_despues  jsonb,
  creado_en      timestamptz not null default now()
);
create index auditoria_tabla_idx     on auditoria (tabla);
create index auditoria_creado_en_idx on auditoria (creado_en);

-- ----------------------------------------------------------------------------
-- 3. CLIENTES Y EQUIPOS
-- ----------------------------------------------------------------------------

create table clientes (
  id               uuid primary key default gen_random_uuid(),
  tipo_documento   tipo_documento not null default 'DNI',
  numero_documento text not null,
  nombre           text not null,
  telefono         text,
  email            text,
  direccion        text,
  notas            text,
  creado_en        timestamptz not null default now(),
  unique (tipo_documento, numero_documento)
);
create index clientes_nombre_idx on clientes (nombre);

-- Ficha del aparato fisico. El QR impreso lleva qr_token, no el id interno.
create table equipos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references clientes (id) on delete restrict,
  codigo        text not null unique,
  qr_token      uuid not null unique default gen_random_uuid(),
  tipo          tipo_equipo not null default 'laptop',
  marca         text,
  modelo        text,
  numero_serie  text,
  unidad_id     uuid,                       -- FK a unidades_serializadas (se agrega al final)
  activo        boolean not null default true,
  creado_en     timestamptz not null default now()
);
create index equipos_cliente_idx on equipos (cliente_id);

-- ----------------------------------------------------------------------------
-- 4. CATALOGO DE SERVICIOS Y PRODUCTOS
-- ----------------------------------------------------------------------------

-- Lista de precios de servicios del taller.
create table servicios (
  id          uuid primary key default gen_random_uuid(),
  codigo      text not null unique,
  nombre      text not null,
  descripcion text,
  precio_base numeric(12,2) not null default 0 check (precio_base >= 0),
  categoria   text,
  activo      boolean not null default true,
  creado_en   timestamptz not null default now()
);

-- Repuestos, accesorios y equipos en venta.
create table productos (
  id                   uuid primary key default gen_random_uuid(),
  sku                  text not null unique,
  nombre               text not null,
  categoria            categoria_producto not null default 'repuesto',
  marca                text,
  modelo               text,
  unidad               text not null default 'unidad',
  precio_venta         numeric(12,2) not null default 0 check (precio_venta >= 0),
  costo_ultimo         numeric(12,2) not null default 0 check (costo_ultimo >= 0),
  stock_actual         integer not null default 0 check (stock_actual >= 0),
  stock_minimo         integer not null default 0 check (stock_minimo >= 0),
  control_stock        control_stock not null default 'cantidad',
  ultimo_movimiento_en timestamptz,
  activo               boolean not null default true,
  creado_en            timestamptz not null default now()
);
create index productos_nombre_idx on productos (nombre);
create index productos_sku_idx    on productos (sku);

-- Una fila por aparato vendible con serial propio (laptops, impresoras).
create table unidades_serializadas (
  id             uuid primary key default gen_random_uuid(),
  producto_id    uuid not null references productos (id) on delete restrict,
  numero_serie   text not null unique,
  estado         estado_unidad not null default 'disponible',
  costo_unitario numeric(12,2) not null default 0 check (costo_unitario >= 0),
  compra_item_id uuid,                      -- FK se agrega luego
  venta_item_id  uuid,                      -- FK se agrega luego
  fecha_ingreso  date,
  fecha_venta    timestamptz,
  notas          text,
  creado_en      timestamptz not null default now()
);
create index unidades_producto_idx on unidades_serializadas (producto_id);
create index unidades_estado_idx   on unidades_serializadas (estado);

-- ----------------------------------------------------------------------------
-- 5. GUIAS DE SERVICIO Y SEGUIMIENTO
-- ----------------------------------------------------------------------------

-- Una guia = un ingreso del equipo al taller.
-- Las caracteristicas se guardan aqui como foto del dia, porque el equipo
-- puede cambiar entre una visita y otra.
create table ordenes_servicio (
  id                  uuid primary key default gen_random_uuid(),
  numero              text not null unique,
  equipo_id           uuid not null references equipos (id) on delete restrict,
  servicio_id         uuid references servicios (id),
  tecnico_id          uuid references perfiles (id),
  estado              estado_orden not null default 'recibido',
  fecha_ingreso       timestamptz not null default now(),
  fecha_compromiso    timestamptz,
  fecha_entrega       timestamptz,
  procesador          text,
  memoria             text,
  almacenamiento      text,
  placa_madre         text,
  pantalla            text,
  lector_optico       text,
  bateria             text,
  adaptador           text,
  defectos_reportados text,
  observaciones       text,
  defectos_encontrados text,
  solucion            text,
  precio_servicio     numeric(12,2) not null default 0 check (precio_servicio >= 0),
  garantia_dias       integer not null default 30 check (garantia_dias >= 0),
  creado_por          uuid references perfiles (id),
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now()
);
create index ordenes_equipo_idx    on ordenes_servicio (equipo_id);
create index ordenes_estado_idx    on ordenes_servicio (estado);
create index ordenes_compromiso_idx on ordenes_servicio (fecha_compromiso);
create index ordenes_ingreso_idx   on ordenes_servicio (fecha_ingreso);

-- Linea de tiempo del estado. Se escribe sola desde el trigger.
create table orden_historial (
  id             uuid primary key default gen_random_uuid(),
  orden_id       uuid not null references ordenes_servicio (id) on delete cascade,
  estado_anterior estado_orden,
  estado_nuevo   estado_orden not null,
  comentario     text,
  usuario_id     uuid references perfiles (id),
  creado_en      timestamptz not null default now()
);
create index historial_orden_idx on orden_historial (orden_id);

-- Repuestos usados en una reparacion, con el precio cobrado y el costo real.
create table orden_repuestos (
  id              uuid primary key default gen_random_uuid(),
  orden_id        uuid not null references ordenes_servicio (id) on delete cascade,
  producto_id     uuid not null references productos (id) on delete restrict,
  cantidad        integer not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null default 0 check (precio_unitario >= 0),
  costo_unitario  numeric(12,2) not null default 0 check (costo_unitario >= 0),
  agregado_por    uuid references perfiles (id),
  creado_en       timestamptz not null default now()
);
create index orden_repuestos_orden_idx on orden_repuestos (orden_id);

-- Garantia de una reparacion (orden) o de un producto vendido (venta).
create table garantias (
  id           uuid primary key default gen_random_uuid(),
  orden_id     uuid references ordenes_servicio (id) on delete restrict,
  venta_id     uuid,
  equipo_id    uuid references equipos (id) on delete restrict,
  unidad_id    uuid references unidades_serializadas (id) on delete restrict,
  fecha_inicio date not null,
  fecha_fin    date not null,
  cobertura    text,
  estado       estado_garantia not null default 'vigente',
  creado_en    timestamptz not null default now(),
  constraint garantia_con_origen check (orden_id is not null or venta_id is not null),
  constraint garantia_fechas check (fecha_fin >= fecha_inicio)
);
create index garantias_fin_idx    on garantias (fecha_fin);
create index garantias_orden_idx  on garantias (orden_id);

-- ----------------------------------------------------------------------------
-- 6. INVENTARIO
-- ----------------------------------------------------------------------------

create table proveedores (
  id           uuid primary key default gen_random_uuid(),
  razon_social text not null,
  ruc          text unique,
  contacto     text,
  telefono     text,
  email        text,
  direccion    text,
  activo       boolean not null default true,
  creado_en    timestamptz not null default now()
);

create table compras (
  id           uuid primary key default gen_random_uuid(),
  numero       text not null unique,
  proveedor_id uuid not null references proveedores (id) on delete restrict,
  fecha        date not null default current_date,
  total        numeric(12,2) not null default 0 check (total >= 0),
  estado       estado_compra not null default 'borrador',
  usuario_id   uuid references perfiles (id),
  creado_en    timestamptz not null default now()
);

create table compra_items (
  id             uuid primary key default gen_random_uuid(),
  compra_id      uuid not null references compras (id) on delete cascade,
  producto_id    uuid not null references productos (id) on delete restrict,
  cantidad       integer not null check (cantidad > 0),
  costo_unitario numeric(12,2) not null default 0 check (costo_unitario >= 0),
  subtotal       numeric(12,2) not null default 0 check (subtotal >= 0)
);
create index compra_items_compra_idx on compra_items (compra_id);

-- Kardex: cada entrada y salida de stock. cantidad positiva entra, negativa sale.
create table movimientos_inventario (
  id             uuid primary key default gen_random_uuid(),
  producto_id    uuid not null references productos (id) on delete restrict,
  tipo           tipo_movimiento not null,
  cantidad       integer not null check (cantidad <> 0),
  costo_unitario numeric(12,2) not null default 0 check (costo_unitario >= 0),
  referencia_tipo ref_movimiento,
  referencia_id   uuid,
  unidad_id       uuid references unidades_serializadas (id) on delete restrict,
  usuario_id      uuid references perfiles (id),
  nota            text,
  creado_en       timestamptz not null default now()
);
create index movimientos_producto_idx on movimientos_inventario (producto_id);
create index movimientos_creado_idx   on movimientos_inventario (creado_en);

-- ----------------------------------------------------------------------------
-- 7. COTIZACIONES
-- ----------------------------------------------------------------------------

create table cotizaciones (
  id             uuid primary key default gen_random_uuid(),
  numero         text not null unique,
  cliente_id     uuid not null references clientes (id) on delete restrict,
  fecha          date not null default current_date,
  validez_hasta  date,
  estado         estado_cotizacion not null default 'borrador',
  total          numeric(12,2) not null default 0 check (total >= 0),
  notas          text,
  usuario_id     uuid references perfiles (id),
  creado_en      timestamptz not null default now()
);

-- Varias alternativas para el mismo trabajo (Opción A, Opción B...).
create table cotizacion_opciones (
  id             uuid primary key default gen_random_uuid(),
  cotizacion_id  uuid not null references cotizaciones (id) on delete cascade,
  nombre         text not null,
  descripcion    text,
  total          numeric(12,2) not null default 0 check (total >= 0)
);

create table cotizacion_items (
  id              uuid primary key default gen_random_uuid(),
  opcion_id       uuid not null references cotizacion_opciones (id) on delete cascade,
  tipo            tipo_item not null default 'manual',
  producto_id     uuid references productos (id),
  servicio_id     uuid references servicios (id),
  descripcion     text not null,
  cantidad        integer not null default 1 check (cantidad > 0),
  precio_unitario numeric(12,2) not null default 0 check (precio_unitario >= 0),
  subtotal        numeric(12,2) not null default 0 check (subtotal >= 0)
);
create index cotizacion_items_opcion_idx on cotizacion_items (opcion_id);

-- ----------------------------------------------------------------------------
-- 8. VENTAS Y CAJA
-- ----------------------------------------------------------------------------

-- Todo lo que genera dinero pasa por aqui: venta de mostrador o cobro de guia.
create table ventas (
  id               uuid primary key default gen_random_uuid(),
  numero           text not null unique,
  tipo             tipo_venta not null default 'mostrador',
  orden_id         uuid references ordenes_servicio (id) on delete restrict,
  cliente_id       uuid references clientes (id) on delete restrict,
  cotizacion_id    uuid references cotizaciones (id) on delete restrict,
  fecha            timestamptz not null default now(),
  subtotal         numeric(12,2) not null default 0 check (subtotal >= 0),
  descuento        numeric(12,2) not null default 0 check (descuento >= 0),
  total            numeric(12,2) not null default 0 check (total >= 0),
  fecha_vencimiento date,
  estado           estado_venta not null default 'completada',
  usuario_id       uuid references perfiles (id),
  creado_en        timestamptz not null default now()
);
create index ventas_fecha_idx   on ventas (fecha);
create index ventas_cliente_idx on ventas (cliente_id);
create index ventas_orden_idx   on ventas (orden_id);

alter table garantias
  add constraint garantias_venta_id_fk
  foreign key (venta_id) references ventas (id) on delete restrict;

create table venta_items (
  id              uuid primary key default gen_random_uuid(),
  venta_id        uuid not null references ventas (id) on delete cascade,
  producto_id     uuid references productos (id),
  servicio_id     uuid references servicios (id),
  descripcion     text not null,
  cantidad        integer not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null default 0 check (precio_unitario >= 0),
  costo_unitario  numeric(12,2) not null default 0 check (costo_unitario >= 0),
  subtotal        numeric(12,2) not null default 0 check (subtotal >= 0)
);
create index venta_items_venta_idx on venta_items (venta_id);

-- Cada abono. Una venta puede tener varios pagos y varios metodos.
create table pagos (
  id         uuid primary key default gen_random_uuid(),
  venta_id   uuid not null references ventas (id) on delete restrict,
  fecha      timestamptz not null default now(),
  monto      numeric(12,2) not null check (monto > 0),
  metodo     metodo_pago not null,
  referencia text,
  usuario_id uuid references perfiles (id),
  nota       text,
  creado_en  timestamptz not null default now()
);
create index pagos_venta_idx  on pagos (venta_id);
create index pagos_fecha_idx  on pagos (fecha);

create table cierres_caja (
  id            uuid primary key default gen_random_uuid(),
  fecha         date not null unique,
  monto_inicial numeric(12,2) not null default 0 check (monto_inicial >= 0),
  estado        estado_cierre not null default 'abierto',
  abierto_por   uuid references perfiles (id),
  cerrado_por   uuid references perfiles (id),
  abierto_en    timestamptz not null default now(),
  cerrado_en    timestamptz,
  observaciones text
);

create table cierre_caja_detalle (
  id            uuid primary key default gen_random_uuid(),
  cierre_id     uuid not null references cierres_caja (id) on delete cascade,
  metodo        metodo_pago not null,
  monto_sistema numeric(12,2) not null default 0,
  monto_contado numeric(12,2) not null default 0,
  diferencia    numeric(12,2) generated always as (monto_contado - monto_sistema) stored,
  unique (cierre_id, metodo)
);

-- ----------------------------------------------------------------------------
-- 9. LLAVES FORANEAS DIFERIDAS (dependencias circulares)
-- ----------------------------------------------------------------------------
alter table unidades_serializadas
  add constraint unidades_compra_item_fk
  foreign key (compra_item_id) references compra_items (id) on delete restrict;

alter table unidades_serializadas
  add constraint unidades_venta_item_fk
  foreign key (venta_item_id) references venta_items (id) on delete restrict;

alter table equipos
  add constraint equipos_unidad_fk
  foreign key (unidad_id) references unidades_serializadas (id) on delete restrict;

-- ----------------------------------------------------------------------------
-- 10. TRIGGERS
-- ----------------------------------------------------------------------------

-- 10.1 Historial automatico del estado de la guia.
create or replace function fn_historial_orden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into orden_historial (orden_id, estado_anterior, estado_nuevo, comentario, usuario_id)
    values (new.id, null, new.estado, 'Apertura de la guia', new.creado_por);
  elsif new.estado is distinct from old.estado then
    insert into orden_historial (orden_id, estado_anterior, estado_nuevo, usuario_id)
    values (new.id, old.estado, new.estado, coalesce(auth.uid(), old.creado_por));
  end if;
  return new;
end $$;

create trigger trg_historial_orden
  after insert or update of estado on ordenes_servicio
  for each row execute function fn_historial_orden();

-- 10.2 Mantener actualizado el campo actualizado_en.
create or replace function fn_tocar_actualizado() returns trigger
language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

create trigger trg_orden_actualizada
  before update on ordenes_servicio
  for each row execute function fn_tocar_actualizado();

-- 10.3 Descuento automatico de stock al registrar un movimiento.
create or replace function fn_aplicar_movimiento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update productos
     set stock_actual         = stock_actual + new.cantidad,
         ultimo_movimiento_en = new.creado_en
   where id = new.producto_id;
  return new;
end $$;

create trigger trg_aplicar_movimiento
  after insert on movimientos_inventario
  for each row execute function fn_aplicar_movimiento();

-- 10.4 Consumir el repuesto de una reparacion genera su salida de inventario.
create or replace function fn_consumir_repuesto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into movimientos_inventario
    (producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, usuario_id, nota)
  values
    (new.producto_id, 'salida_orden', -new.cantidad, new.costo_unitario,
     'orden', new.orden_id, new.agregado_por, 'Consumo en reparacion');
  return new;
end $$;

create trigger trg_consumir_repuesto
  after insert on orden_repuestos
  for each row execute function fn_consumir_repuesto();

-- 10.5 Auditoria de cambios en guias y ventas.
create or replace function fn_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_accion accion_auditoria;
  v_id     uuid;
begin
  if tg_op = 'INSERT' then
    v_accion := 'crear';
    v_id     := new.id;
    insert into auditoria (tabla, registro_id, accion, usuario_id, datos_despues)
    values (tg_table_name, v_id, v_accion, auth.uid(), to_jsonb(new));
  elsif tg_op = 'UPDATE' then
    v_accion := 'actualizar';
    v_id     := new.id;
    insert into auditoria (tabla, registro_id, accion, usuario_id, datos_antes, datos_despues)
    values (tg_table_name, v_id, v_accion, auth.uid(), to_jsonb(old), to_jsonb(new));
  end if;
  return null;
end $$;

create trigger trg_auditar_ordenes
  after insert or update on ordenes_servicio
  for each row execute function fn_auditar();

create trigger trg_auditar_ventas
  after insert or update on ventas
  for each row execute function fn_auditar();

-- ----------------------------------------------------------------------------
-- 11. VISTAS DE ALERTAS E INDICADORES
-- ----------------------------------------------------------------------------

-- Guias con fecha de compromiso vencida y aun sin entregar.
create view v_ordenes_atrasadas with (security_invoker = true) as
select o.id, o.numero, o.estado, o.fecha_compromiso, o.fecha_ingreso,
       e.codigo as equipo_codigo, e.marca, e.modelo,
       c.nombre as cliente, c.telefono,
       date_part('day', now() - o.fecha_compromiso)::int as dias_atraso
from ordenes_servicio o
join equipos  e on e.id = o.equipo_id
join clientes c on c.id = e.cliente_id
where o.fecha_compromiso is not null
  and o.fecha_entrega is null
  and o.estado not in ('entregado', 'cancelado')
  and o.fecha_compromiso < now();

-- Productos en o por debajo del stock minimo.
create view v_productos_bajo_minimo with (security_invoker = true) as
select p.id, p.sku, p.nombre, p.categoria, p.stock_actual, p.stock_minimo,
       (p.stock_minimo - p.stock_actual) as faltante
from productos p
where p.activo and p.stock_actual <= p.stock_minimo;

-- Productos sin movimiento en el periodo configurado.
create view v_productos_sin_rotacion with (security_invoker = true) as
select p.id, p.sku, p.nombre, p.categoria, p.stock_actual, p.ultimo_movimiento_en,
       coalesce(p.ultimo_movimiento_en, p.creado_en) as ultima_actividad,
       date_part('day', now() - coalesce(p.ultimo_movimiento_en, p.creado_en))::int as dias_sin_movimiento
from productos p
where p.activo
  and p.stock_actual > 0
  and coalesce(p.ultimo_movimiento_en, p.creado_en)
      < now() - ((select valor::int from configuracion where clave = 'dias_sin_rotacion') || ' days')::interval;

-- Garantias proximas a vencer.
create view v_garantias_por_vencer with (security_invoker = true) as
select g.id, g.fecha_inicio, g.fecha_fin, g.cobertura,
       (g.fecha_fin - current_date) as dias_restantes,
       o.numero as guia, e.codigo as equipo_codigo,
       c.nombre as cliente, c.telefono
from garantias g
left join ordenes_servicio o on o.id = g.orden_id
left join equipos          e on e.id = g.equipo_id
left join clientes         c on c.id = e.cliente_id
where g.estado = 'vigente'
  and g.fecha_fin >= current_date
  and g.fecha_fin <= current_date + ((select valor::int from configuracion where clave = 'dias_aviso_garantia') || ' days')::interval;

-- Saldo pendiente por venta.
create view v_cuentas_por_cobrar with (security_invoker = true) as
select v.id as venta_id, v.numero, v.fecha, v.fecha_vencimiento, v.total,
       c.nombre as cliente, c.telefono,
       coalesce(sum(p.monto), 0) as pagado,
       v.total - coalesce(sum(p.monto), 0) as saldo,
       case when v.fecha_vencimiento is not null and v.fecha_vencimiento < current_date
            then true else false end as vencida
from ventas v
left join clientes c on c.id = v.cliente_id
left join pagos    p on p.venta_id = v.id
where v.estado = 'completada'
group by v.id, v.numero, v.fecha, v.fecha_vencimiento, v.total, c.nombre, c.telefono
having v.total - coalesce(sum(p.monto), 0) > 0;

-- Ingresos por mes con desglose por metodo de pago.
create view v_ingresos_mensuales with (security_invoker = true) as
select date_trunc('month', p.fecha)::date as mes,
       sum(p.monto) as total,
       sum(p.monto) filter (where p.metodo = 'efectivo')      as efectivo,
       sum(p.monto) filter (where p.metodo = 'yape')          as yape,
       sum(p.monto) filter (where p.metodo = 'plin')          as plin,
       sum(p.monto) filter (where p.metodo = 'tarjeta')       as tarjeta,
       sum(p.monto) filter (where p.metodo = 'transferencia') as transferencia
from pagos p
join ventas v on v.id = p.venta_id and v.estado = 'completada'
group by 1
order by 1 desc;

-- Servicios mas solicitados: cuenta guias y ventas por servicio.
create view v_servicios_mas_solicitados with (security_invoker = true) as
select s.id, s.codigo, s.nombre, s.categoria,
       count(distinct o.id) as veces_en_guias,
       count(distinct vi.id) as veces_en_ventas,
       count(distinct o.id) + count(distinct vi.id) as total
from servicios s
left join ordenes_servicio o on o.servicio_id = s.id
left join venta_items     vi on vi.servicio_id = s.id
group by s.id, s.codigo, s.nombre, s.categoria
order by total desc;

-- Cumplimiento de fechas de entrega por mes.
create view v_cumplimiento_entregas with (security_invoker = true) as
select date_trunc('month', o.fecha_ingreso)::date as mes,
       count(*) filter (where o.fecha_entrega is not null) as entregadas,
       count(*) filter (where o.fecha_entrega is not null
                          and o.fecha_entrega <= o.fecha_compromiso) as a_tiempo,
       round(100.0 * count(*) filter (where o.fecha_entrega is not null
                                        and o.fecha_entrega <= o.fecha_compromiso)
             / nullif(count(*) filter (where o.fecha_entrega is not null), 0), 1) as porcentaje
from ordenes_servicio o
where o.fecha_compromiso is not null
group by 1
order by 1 desc;

-- Equipos que volvieron mas de una vez.
create view v_reincidencia_equipos with (security_invoker = true) as
select e.id as equipo_id, e.codigo, e.tipo, e.marca, e.modelo,
       c.nombre as cliente, c.telefono,
       count(o.id) as ingresos,
       min(o.fecha_ingreso) as primer_ingreso,
       max(o.fecha_ingreso) as ultimo_ingreso
from equipos e
join clientes          c on c.id = e.cliente_id
join ordenes_servicio  o on o.equipo_id = e.id
group by e.id, e.codigo, e.tipo, e.marca, e.modelo, c.nombre, c.telefono
having count(o.id) > 1
order by count(o.id) desc;

-- Unidades serializadas listas para vender.
create view v_unidades_disponibles with (security_invoker = true) as
select u.id, u.numero_serie, u.estado, u.costo_unitario, u.fecha_ingreso,
       p.id as producto_id, p.sku, p.nombre as producto, p.precio_venta, p.marca, p.modelo
from unidades_serializadas u
join productos p on p.id = u.producto_id
where u.estado = 'disponible'
order by p.nombre, u.numero_serie;

-- Vida completa de un serial: compra, venta, cliente y garantia.
create view v_trazabilidad_serie with (security_invoker = true) as
select u.id, u.numero_serie, u.estado, u.fecha_ingreso, u.fecha_venta,
       p.nombre as producto, p.sku,
       co.numero as compra_numero, pr.razon_social as proveedor,
       v.numero as venta_numero, cl.nombre as cliente_comprador,
       g.fecha_fin as garantia_hasta
from unidades_serializadas u
join productos p on p.id = u.producto_id
left join compra_items ci on ci.id = u.compra_item_id
left join compras      co on co.id = ci.compra_id
left join proveedores  pr on pr.id = co.proveedor_id
left join venta_items  vi on vi.id = u.venta_item_id
left join ventas       v  on v.id = vi.venta_id
left join clientes     cl on cl.id = v.cliente_id
left join garantias    g  on g.unidad_id = u.id and g.estado = 'vigente';

-- ----------------------------------------------------------------------------
-- 12. SEGURIDAD POR FILAS (RLS)
-- ----------------------------------------------------------------------------

-- Rol del usuario conectado. Devuelve null si no tiene perfil o esta inactivo.
create or replace function fn_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

-- Administrador y recepcion pueden crear y editar datos operativos.
create or replace function puede_operar() returns boolean
language sql stable security definer set search_path = public as $$
  select fn_rol() in ('administrador', 'recepcion')
$$;

create or replace function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select fn_rol() = 'administrador'
$$;

-- Activar RLS en todas las tablas. Sin politica = sin acceso.
alter table perfiles               enable row level security;
alter table configuracion          enable row level security;
alter table auditoria              enable row level security;
alter table clientes               enable row level security;
alter table equipos                enable row level security;
alter table servicios              enable row level security;
alter table productos              enable row level security;
alter table unidades_serializadas  enable row level security;
alter table ordenes_servicio       enable row level security;
alter table orden_historial        enable row level security;
alter table orden_repuestos        enable row level security;
alter table garantias              enable row level security;
alter table proveedores            enable row level security;
alter table compras                enable row level security;
alter table compra_items           enable row level security;
alter table movimientos_inventario enable row level security;
alter table cotizaciones           enable row level security;
alter table cotizacion_opciones    enable row level security;
alter table cotizacion_items       enable row level security;
alter table ventas                 enable row level security;
alter table venta_items            enable row level security;
alter table pagos                  enable row level security;
alter table cierres_caja           enable row level security;
alter table cierre_caja_detalle    enable row level security;

-- Perfiles: todo el personal lee la lista (se necesita para asignar tecnico);
-- solo el administrador crea y modifica.
create policy perfil_propio on perfiles for select to authenticated
  using (true);
create policy perfil_admin_ins on perfiles for insert to authenticated
  with check (es_admin());
create policy perfil_admin_upd on perfiles for update to authenticated
  using (es_admin()) with check (es_admin());

-- Configuracion: lectura para todo el personal, escritura solo administrador.
create policy config_sel on configuracion for select to authenticated using (true);
create policy config_upd on configuracion for update to authenticated
  using (es_admin()) with check (es_admin());
create policy config_ins on configuracion for insert to authenticated with check (es_admin());

-- Auditoria: solo el administrador lee. Se escribe por trigger (security definer).
create policy auditoria_sel on auditoria for select to authenticated using (es_admin());

-- Clientes y equipos
create policy clientes_sel on clientes for select to authenticated using (true);
create policy clientes_ins on clientes for insert to authenticated with check (puede_operar());
create policy clientes_upd on clientes for update to authenticated using (puede_operar()) with check (puede_operar());

create policy equipos_sel on equipos for select to authenticated using (true);
create policy equipos_ins on equipos for insert to authenticated with check (puede_operar());
create policy equipos_upd on equipos for update to authenticated using (puede_operar()) with check (puede_operar());

-- Guias: el tecnico puede leer todas y cambiar el estado; recepcion crea.
create policy ordenes_sel on ordenes_servicio for select to authenticated using (true);
create policy ordenes_ins on ordenes_servicio for insert to authenticated with check (puede_operar());
create policy ordenes_upd on ordenes_servicio for update to authenticated
  using (fn_rol() is not null) with check (fn_rol() is not null);

create policy historial_sel on orden_historial for select to authenticated using (true);
create policy historial_ins on orden_historial for insert to authenticated with check (true);

create policy orden_rep_sel on orden_repuestos for select to authenticated using (true);
create policy orden_rep_ins on orden_repuestos for insert to authenticated with check (fn_rol() is not null);
create policy orden_rep_del on orden_repuestos for delete to authenticated using (puede_operar());

create policy garantias_sel on garantias for select to authenticated using (true);
create policy garantias_ins on garantias for insert to authenticated with check (puede_operar());
create policy garantias_upd on garantias for update to authenticated using (puede_operar()) with check (puede_operar());

-- Catalogo
create policy servicios_sel on servicios for select to authenticated using (true);
create policy servicios_ins on servicios for insert to authenticated with check (puede_operar());
create policy servicios_upd on servicios for update to authenticated using (puede_operar()) with check (puede_operar());

create policy productos_sel on productos for select to authenticated using (true);
create policy productos_ins on productos for insert to authenticated with check (puede_operar());
create policy productos_upd on productos for update to authenticated using (puede_operar()) with check (puede_operar());

create policy unidades_sel on unidades_serializadas for select to authenticated using (true);
create policy unidades_ins on unidades_serializadas for insert to authenticated with check (puede_operar());
create policy unidades_upd on unidades_serializadas for update to authenticated using (puede_operar()) with check (puede_operar());

-- Inventario operativo
create policy proveedores_sel on proveedores for select to authenticated using (true);
create policy proveedores_ins on proveedores for insert to authenticated with check (puede_operar());
create policy proveedores_upd on proveedores for update to authenticated using (puede_operar()) with check (puede_operar());

create policy compras_sel on compras for select to authenticated using (true);
create policy compras_ins on compras for insert to authenticated with check (puede_operar());
create policy compras_upd on compras for update to authenticated using (puede_operar()) with check (puede_operar());

create policy compra_items_sel on compra_items for select to authenticated using (true);
create policy compra_items_ins on compra_items for insert to authenticated with check (puede_operar());
create policy compra_items_del on compra_items for delete to authenticated using (puede_operar());

create policy movimientos_sel on movimientos_inventario for select to authenticated using (true);
create policy movimientos_ins on movimientos_inventario for insert to authenticated with check (puede_operar());

-- Cotizaciones
create policy cotiz_sel on cotizaciones for select to authenticated using (true);
create policy cotiz_ins on cotizaciones for insert to authenticated with check (puede_operar());
create policy cotiz_upd on cotizaciones for update to authenticated using (puede_operar()) with check (puede_operar());

create policy cotiz_opc_sel on cotizacion_opciones for select to authenticated using (true);
create policy cotiz_opc_ins on cotizacion_opciones for insert to authenticated with check (puede_operar());
create policy cotiz_opc_upd on cotizacion_opciones for update to authenticated using (puede_operar()) with check (puede_operar());
create policy cotiz_opc_del on cotizacion_opciones for delete to authenticated using (puede_operar());

create policy cotiz_item_sel on cotizacion_items for select to authenticated using (true);
create policy cotiz_item_ins on cotizacion_items for insert to authenticated with check (puede_operar());
create policy cotiz_item_del on cotizacion_items for delete to authenticated using (puede_operar());

-- Ventas y caja: el tecnico no tiene acceso.
create policy ventas_sel on ventas for select to authenticated using (puede_operar());
create policy ventas_ins on ventas for insert to authenticated with check (puede_operar());
create policy ventas_upd on ventas for update to authenticated using (puede_operar()) with check (puede_operar());

create policy venta_items_sel on venta_items for select to authenticated using (puede_operar());
create policy venta_items_ins on venta_items for insert to authenticated with check (puede_operar());
create policy venta_items_del on venta_items for delete to authenticated using (puede_operar());

create policy pagos_sel on pagos for select to authenticated using (puede_operar());
create policy pagos_ins on pagos for insert to authenticated with check (puede_operar());

create policy cierres_sel on cierres_caja for select to authenticated using (puede_operar());
create policy cierres_ins on cierres_caja for insert to authenticated with check (puede_operar());
create policy cierres_upd on cierres_caja for update to authenticated using (puede_operar()) with check (puede_operar());

create policy cierre_det_sel on cierre_caja_detalle for select to authenticated using (puede_operar());
create policy cierre_det_ins on cierre_caja_detalle for insert to authenticated with check (puede_operar());
create policy cierre_det_upd on cierre_caja_detalle for update to authenticated using (puede_operar()) with check (puede_operar());

-- ----------------------------------------------------------------------------
-- 13. PERMISOS DE EJECUCION
-- ----------------------------------------------------------------------------
grant execute on function fn_rol()        to authenticated;
grant execute on function puede_operar()  to authenticated;
grant execute on function es_admin()      to authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
