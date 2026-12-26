-- ============================================================================
-- ICOMPUTEC - Reingresos por equipo y cobro individual de repuestos
-- Ejecutar despues de 007_informes.sql
-- ============================================================================

alter table ordenes_servicio
  add column if not exists motivo_reingreso text not null default 'nuevo',
  add column if not exists orden_origen_id uuid references ordenes_servicio (id) on delete restrict;

alter table ordenes_servicio
  drop constraint if exists ordenes_reingreso_motivo_check,
  add constraint ordenes_reingreso_motivo_check
    check (motivo_reingreso in ('nuevo', 'mismo_problema', 'garantia')),
  drop constraint if exists ordenes_reingreso_origen_check,
  add constraint ordenes_reingreso_origen_check
    check (
      (motivo_reingreso = 'nuevo' and orden_origen_id is null)
      or (motivo_reingreso in ('mismo_problema', 'garantia') and orden_origen_id is not null)
    );

create index if not exists ordenes_origen_idx on ordenes_servicio (orden_origen_id);

alter table orden_repuestos
  add column if not exists venta_id uuid references ventas (id) on delete set null;

create unique index if not exists orden_repuestos_venta_idx
  on orden_repuestos (venta_id) where venta_id is not null;

create or replace function crear_guia(
  p_cliente_id uuid,
  p_cliente jsonb,
  p_equipo_id uuid,
  p_equipo jsonb,
  p_orden jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cliente_id uuid := p_cliente_id;
  v_equipo_id uuid := p_equipo_id;
  v_codigo text;
  v_numero text;
  v_orden_id uuid;
  v_orden_origen_id uuid := nullif(p_orden ->> 'orden_origen_id', '')::uuid;
  v_motivo_reingreso text := coalesce(nullif(p_orden ->> 'motivo_reingreso', ''), 'nuevo');
  v_equipo_origen_id uuid;
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;

  if nullif(p_orden ->> 'fecha_compromiso', '') is null then
    raise exception 'fecha_compromiso_obligatoria';
  end if;

  if v_motivo_reingreso not in ('nuevo', 'mismo_problema', 'garantia') then
    raise exception 'motivo_reingreso_invalido';
  end if;

  if (v_motivo_reingreso = 'nuevo') <> (v_orden_origen_id is null) then
    raise exception 'origen_reingreso_obligatorio';
  end if;

  if v_cliente_id is null then
    select id into v_cliente_id
      from clientes
     where tipo_documento = coalesce((p_cliente ->> 'tipo_documento')::tipo_documento, 'DNI')
       and numero_documento = p_cliente ->> 'numero_documento';

    if v_cliente_id is null then
      insert into clientes (tipo_documento, numero_documento, nombre, telefono)
      values (
        coalesce((p_cliente ->> 'tipo_documento')::tipo_documento, 'DNI'),
        p_cliente ->> 'numero_documento',
        p_cliente ->> 'nombre',
        nullif(p_cliente ->> 'telefono', '')
      )
      returning id into v_cliente_id;
    end if;
  end if;

  if v_equipo_id is null then
    v_codigo := nuevo_codigo_equipo();
    insert into equipos (cliente_id, codigo, tipo, marca, modelo, numero_serie)
    values (
      v_cliente_id,
      v_codigo,
      coalesce((p_equipo ->> 'tipo')::tipo_equipo, 'laptop'),
      nullif(p_equipo ->> 'marca', ''),
      nullif(p_equipo ->> 'modelo', ''),
      nullif(p_equipo ->> 'numero_serie', '')
    )
    returning id into v_equipo_id;
  else
    select codigo into v_codigo from equipos where id = v_equipo_id;
    if not found then
      raise exception 'equipo_no_existe';
    end if;
  end if;

  if v_orden_origen_id is not null then
    select equipo_id into v_equipo_origen_id
      from ordenes_servicio
     where id = v_orden_origen_id;

    if v_equipo_origen_id is distinct from v_equipo_id then
      raise exception 'guia_origen_equipo_distinto';
    end if;

    if v_motivo_reingreso = 'garantia'
       and not exists (
         select 1
           from garantias
          where orden_id = v_orden_origen_id
            and estado = 'vigente'
            and fecha_fin >= current_date
       ) then
      raise exception 'garantia_no_vigente';
    end if;
  end if;

  v_numero := nuevo_numero_orden();

  insert into ordenes_servicio (
    numero, equipo_id, servicio_id, tecnico_id, estado, fecha_compromiso,
    procesador, memoria, almacenamiento, placa_madre, pantalla, lector_optico,
    bateria, adaptador, defectos_reportados, observaciones,
    precio_servicio, garantia_dias, creado_por, motivo_reingreso, orden_origen_id
  ) values (
    v_numero,
    v_equipo_id,
    nullif(p_orden ->> 'servicio_id', '')::uuid,
    nullif(p_orden ->> 'tecnico_id', '')::uuid,
    'recibido',
    nullif(p_orden ->> 'fecha_compromiso', '')::timestamptz,
    nullif(p_orden ->> 'procesador', ''),
    nullif(p_orden ->> 'memoria', ''),
    nullif(p_orden ->> 'almacenamiento', ''),
    nullif(p_orden ->> 'placa_madre', ''),
    nullif(p_orden ->> 'pantalla', ''),
    nullif(p_orden ->> 'lector_optico', ''),
    nullif(p_orden ->> 'bateria', ''),
    nullif(p_orden ->> 'adaptador', ''),
    nullif(p_orden ->> 'defectos_reportados', ''),
    nullif(p_orden ->> 'observaciones', ''),
    coalesce((p_orden ->> 'precio_servicio')::numeric, 0),
    coalesce((p_orden ->> 'garantia_dias')::int, 30),
    auth.uid(),
    v_motivo_reingreso,
    v_orden_origen_id
  )
  returning id into v_orden_id;

  return jsonb_build_object(
    'orden_id', v_orden_id,
    'numero', v_numero,
    'equipo_id', v_equipo_id,
    'codigo', v_codigo
  );
end $$;

grant execute on function crear_guia(uuid, jsonb, uuid, jsonb, jsonb) to authenticated;

create or replace function quitar_repuesto(p_item_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_fila orden_repuestos;
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;

  select * into v_fila from orden_repuestos where id = p_item_id;
  if v_fila.id is null then
    return;
  end if;

  if v_fila.venta_id is not null then
    raise exception 'repuesto_ya_cobrado';
  end if;

  insert into movimientos_inventario
    (producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, usuario_id, nota)
  values
    (v_fila.producto_id, 'devolucion', v_fila.cantidad, v_fila.costo_unitario,
     'orden', v_fila.orden_id, auth.uid(), 'Repuesto retirado de la guia');

  delete from orden_repuestos where id = p_item_id;
end $$;

grant execute on function quitar_repuesto(uuid) to authenticated;

create or replace function cobrar_repuesto_orden(
  p_item_id uuid,
  p_pagos jsonb,
  p_fecha_vencimiento date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_item record;
  v_venta_id uuid;
  v_numero text;
  v_total numeric(12,2);
  v_pagado numeric(12,2) := 0;
  v_pago jsonb;
  v_monto numeric(12,2);
  v_metodo metodo_pago;
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  select r.id, r.venta_id, r.cantidad, r.precio_unitario, r.costo_unitario,
         p.nombre as producto_nombre, o.numero as orden_numero, e.cliente_id
    into v_item
    from orden_repuestos r
    join productos p on p.id = r.producto_id
    join ordenes_servicio o on o.id = r.orden_id
    join equipos e on e.id = o.equipo_id
   where r.id = p_item_id
   for update of r;

  if not found then
    raise exception 'repuesto_no_existe';
  end if;
  if v_item.venta_id is not null then
    raise exception 'repuesto_ya_cobrado';
  end if;

  v_total := v_item.cantidad * v_item.precio_unitario;
  if v_total <= 0 then
    raise exception 'repuesto_sin_precio';
  end if;
  if p_pagos is null or jsonb_typeof(p_pagos) <> 'array' or jsonb_array_length(p_pagos) = 0 then
    raise exception 'pago_invalido';
  end if;

  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    v_monto := coalesce((v_pago ->> 'monto')::numeric, 0);
    if v_monto <= 0 then
      raise exception 'monto_invalido';
    end if;
    v_pagado := v_pagado + v_monto;
  end loop;

  if v_pagado > v_total + 0.01 then
    raise exception 'pago_excede_total';
  end if;
  if v_pagado < v_total - 0.01 and p_fecha_vencimiento is null then
    raise exception 'fecha_vencimiento_obligatoria';
  end if;
  if p_fecha_vencimiento is not null and p_fecha_vencimiento < current_date then
    raise exception 'fecha_vencimiento_pasada';
  end if;

  v_numero := nuevo_numero_venta();
  insert into ventas (numero, tipo, cliente_id, subtotal, descuento, total,
                      fecha_vencimiento, estado, usuario_id)
  values (v_numero, 'mostrador', v_item.cliente_id, v_total, 0, v_total,
          p_fecha_vencimiento, 'completada', auth.uid())
  returning id into v_venta_id;

  -- The part's stock was already consumed when it was attached to the guide.
  insert into venta_items (venta_id, descripcion, cantidad, precio_unitario,
                           costo_unitario, subtotal)
  values (v_venta_id, 'Repuesto · ' || v_item.producto_nombre || ' · guía ' || v_item.orden_numero,
          v_item.cantidad, v_item.precio_unitario, v_item.costo_unitario, v_total);

  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    v_monto := (v_pago ->> 'monto')::numeric;
    v_metodo := (v_pago ->> 'metodo')::metodo_pago;
    insert into pagos (venta_id, monto, metodo, referencia, usuario_id, nota)
    values (v_venta_id, v_monto, v_metodo,
            nullif(btrim(v_pago ->> 'referencia'), ''), auth.uid(),
            'Cobro de repuesto de la guía ' || v_item.orden_numero);
  end loop;

  update orden_repuestos set venta_id = v_venta_id where id = p_item_id;

  return jsonb_build_object(
    'venta_id', v_venta_id,
    'numero', v_numero,
    'total', v_total,
    'pagado', v_pagado,
    'saldo', v_total - v_pagado
  );
end $$;

grant execute on function cobrar_repuesto_orden(uuid, jsonb, date) to authenticated;
