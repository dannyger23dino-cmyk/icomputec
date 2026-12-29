-- ============================================================================
-- ICOMPUTEC - Ventas y caja
-- Ejecutar DESPUES de 005_inventario.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Numeracion automatica
-- ----------------------------------------------------------------------------

-- Numero de venta con formato V-2026-0001.
create or replace function nuevo_numero_venta() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio text := to_char(now(), 'YYYY');
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(numero, '^V-\d{4}-', ''), '')::int), 0) + 1
    into v_siguiente
    from ventas
   where numero like 'V-' || v_anio || '-%';

  return 'V-' || v_anio || '-' || lpad(v_siguiente::text, 4, '0');
end $$;

-- Numero de cotizacion con formato COT-2026-0001.
create or replace function nuevo_numero_cotizacion() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio text := to_char(now(), 'YYYY');
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(numero, '^COT-\d{4}-', ''), '')::int), 0) + 1
    into v_siguiente
    from cotizaciones
   where numero like 'COT-' || v_anio || '-%';

  return 'COT-' || v_anio || '-' || lpad(v_siguiente::text, 4, '0');
end $$;

grant execute on function nuevo_numero_venta() to authenticated;
grant execute on function nuevo_numero_cotizacion() to authenticated;

-- ----------------------------------------------------------------------------
-- Registrar una venta (mostrador o cobro de una guia)
-- ----------------------------------------------------------------------------
-- p_items = [{"producto_id": "...", "cantidad": 1, "precio_unitario": 180,
--             "descripcion": "...", "unidad_id": "..."}]
--   - Los servicios van con "servicio_id" y los cobros de mano de obra con
--     "descripcion" y "precio_unitario" sin producto ni servicio.
--   - "unidad_id" es obligatorio solo para productos con control por serie.
-- p_pagos = [{"metodo": "efectivo", "monto": 100, "referencia": "opcional"}]
--   - Si los pagos suman menos que el total, queda saldo en cuentas por cobrar.
create or replace function registrar_venta(
  p_cliente_id        uuid,
  p_orden_id          uuid,
  p_items             jsonb,
  p_pagos             jsonb default '[]'::jsonb,
  p_fecha_vencimiento date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_venta_id    uuid;
  v_numero      text;
  v_item        jsonb;
  v_item_id     uuid;
  v_producto    uuid;
  v_servicio    uuid;
  v_unidad      uuid;
  v_cantidad    int;
  v_precio      numeric(12,2);
  v_costo       numeric(12,2) := 0;
  v_descripcion text;
  v_control     control_stock;
  v_total       numeric(12,2) := 0;
  v_pagado      numeric(12,2) := 0;
  v_pago        jsonb;
  v_monto       numeric(12,2);
  v_metodo      metodo_pago;
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'venta_sin_items';
  end if;

  if p_orden_id is not null
     and exists (select 1 from ventas where orden_id = p_orden_id and estado = 'completada') then
    raise exception 'orden_ya_cobrada';
  end if;

  v_numero := nuevo_numero_venta();

  insert into ventas (numero, tipo, orden_id, cliente_id, subtotal, descuento, total,
                      fecha_vencimiento, estado, usuario_id)
  values (v_numero,
          case
            when p_orden_id is null then 'mostrador'::tipo_venta
            else 'orden_servicio'::tipo_venta
          end,
          p_orden_id, p_cliente_id, 0, 0, 0,
          p_fecha_vencimiento, 'completada', auth.uid())
  returning id into v_venta_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cantidad := coalesce((v_item ->> 'cantidad')::int, 1);
    if v_cantidad <= 0 then
      raise exception 'cantidad_invalida';
    end if;

    v_producto    := nullif(v_item ->> 'producto_id', '')::uuid;
    v_servicio    := nullif(v_item ->> 'servicio_id', '')::uuid;
    v_unidad      := nullif(v_item ->> 'unidad_id', '')::uuid;
    v_precio      := coalesce((v_item ->> 'precio_unitario')::numeric, 0);
    v_descripcion := nullif(btrim(coalesce(v_item ->> 'descripcion', '')), '');
    v_costo       := 0;
    v_control     := null;

    if v_producto is not null then
      select coalesce(costo_ultimo, 0), control_stock, nombre
        into v_costo, v_control, v_descripcion
        from productos
       where id = v_producto;

      if not found then
        raise exception 'producto_no_existe';
      end if;

      if v_control = 'serie' and v_cantidad <> 1 then
        raise exception 'serie_una_unidad';
      end if;

      if v_control = 'serie' and v_unidad is null then
        raise exception 'falta_unidad';
      end if;
    elsif v_servicio is not null then
      select nombre into v_descripcion from servicios where id = v_servicio;
    end if;

    if v_descripcion is null then
      raise exception 'item_sin_descripcion';
    end if;

    insert into venta_items (venta_id, producto_id, servicio_id, descripcion, cantidad,
                             precio_unitario, costo_unitario, subtotal)
    values (v_venta_id, v_producto, v_servicio, v_descripcion, v_cantidad,
            v_precio, v_costo, v_cantidad * v_precio)
    returning id into v_item_id;

    v_total := v_total + (v_cantidad * v_precio);

    if v_producto is not null then
      if v_control = 'serie' then
        update unidades_serializadas
           set estado = 'vendido', fecha_venta = current_date, venta_item_id = v_item_id
         where id = v_unidad and producto_id = v_producto and estado = 'disponible';

        if not found then
          raise exception 'unidad_no_disponible';
        end if;
      end if;

      -- El trigger fn_aplicar_movimiento descuenta del stock.
      insert into movimientos_inventario
        (producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, usuario_id, nota)
      values
        (v_producto, 'salida_venta', -v_cantidad, v_costo, 'venta', v_venta_id, auth.uid(),
         'Venta ' || v_numero);
    end if;
  end loop;

  update ventas set subtotal = v_total, total = v_total where id = v_venta_id;

  for v_pago in select * from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) loop
    v_monto  := coalesce((v_pago ->> 'monto')::numeric, 0);
    v_metodo := coalesce((v_pago ->> 'metodo')::metodo_pago, 'efectivo');

    if v_monto > 0 then
      insert into pagos (venta_id, monto, metodo, referencia, usuario_id, nota)
      values (v_venta_id, v_monto, v_metodo, nullif(v_pago ->> 'referencia', ''),
              auth.uid(), nullif(v_pago ->> 'nota', ''));

      v_pagado := v_pagado + v_monto;
    end if;
  end loop;

  if v_pagado > v_total + 0.01 then
    raise exception 'pago_excede_total';
  end if;

  return jsonb_build_object('venta_id', v_venta_id, 'numero', v_numero, 'total', v_total,
                            'pagado', v_pagado, 'saldo', v_total - v_pagado);
end $$;

grant execute on function registrar_venta(uuid, uuid, jsonb, jsonb, date) to authenticated;

-- ----------------------------------------------------------------------------
-- Registrar un pago posterior (abono de una cuenta por cobrar)
-- ----------------------------------------------------------------------------
create or replace function registrar_pago(
  p_venta_id   uuid,
  p_monto      numeric,
  p_metodo     metodo_pago,
  p_referencia text default null,
  p_nota       text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_saldo numeric(12,2);
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_monto is null or p_monto <= 0 then
    raise exception 'monto_invalido';
  end if;

  select v.total - coalesce((select sum(p.monto) from pagos p where p.venta_id = v.id), 0)
    into v_saldo
    from ventas v
   where v.id = p_venta_id and v.estado = 'completada';

  if v_saldo is null then
    raise exception 'venta_no_existe';
  end if;

  if p_monto > v_saldo + 0.01 then
    raise exception 'pago_excede_saldo';
  end if;

  insert into pagos (venta_id, monto, metodo, referencia, usuario_id, nota)
  values (p_venta_id, p_monto, p_metodo, nullif(p_referencia, ''), auth.uid(), nullif(p_nota, ''));

  return jsonb_build_object('saldo', v_saldo - p_monto);
end $$;

grant execute on function registrar_pago(uuid, numeric, metodo_pago, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Cotizacion con varias opciones para el mismo trabajo
-- ----------------------------------------------------------------------------
-- p_opciones = [{"nombre": "Opción A", "descripcion": "...",
--                "items": [{"tipo": "servicio", "servicio_id": "...",
--                           "descripcion": "...", "cantidad": 1, "precio_unitario": 120}]}]
create or replace function registrar_cotizacion(
  p_cliente_id   uuid,
  p_opciones     jsonb,
  p_validez_hasta date default null,
  p_notas        text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cot_id       uuid;
  v_numero       text;
  v_opcion       jsonb;
  v_opcion_id    uuid;
  v_item         jsonb;
  v_total_opcion numeric(12,2);
  v_total        numeric(12,2) := 0;
  v_cantidad     int;
  v_precio       numeric(12,2);
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_opciones is null or jsonb_array_length(p_opciones) = 0 then
    raise exception 'cotizacion_sin_opciones';
  end if;

  v_numero := nuevo_numero_cotizacion();

  insert into cotizaciones (numero, cliente_id, validez_hasta, estado, total, notas, usuario_id)
  values (v_numero, p_cliente_id, p_validez_hasta, 'borrador', 0, p_notas, auth.uid())
  returning id into v_cot_id;

  for v_opcion in select * from jsonb_array_elements(p_opciones) loop
    v_total_opcion := 0;

    insert into cotizacion_opciones (cotizacion_id, nombre, descripcion, total)
    values (v_cot_id,
            coalesce(nullif(btrim(coalesce(v_opcion ->> 'nombre', '')), ''), 'Opción'),
            nullif(v_opcion ->> 'descripcion', ''),
            0)
    returning id into v_opcion_id;

    for v_item in select * from jsonb_array_elements(coalesce(v_opcion -> 'items', '[]'::jsonb)) loop
      v_cantidad := coalesce((v_item ->> 'cantidad')::int, 1);
      if v_cantidad <= 0 then
        raise exception 'cantidad_invalida';
      end if;

      v_precio := coalesce((v_item ->> 'precio_unitario')::numeric, 0);

      insert into cotizacion_items (opcion_id, tipo, producto_id, servicio_id, descripcion,
                                    cantidad, precio_unitario, subtotal)
      values (v_opcion_id,
              coalesce((v_item ->> 'tipo')::tipo_item, 'manual'),
              nullif(v_item ->> 'producto_id', '')::uuid,
              nullif(v_item ->> 'servicio_id', '')::uuid,
              coalesce(nullif(btrim(coalesce(v_item ->> 'descripcion', '')), ''), 'Ítem'),
              v_cantidad, v_precio, v_cantidad * v_precio);

      v_total_opcion := v_total_opcion + (v_cantidad * v_precio);
    end loop;

    update cotizacion_opciones set total = v_total_opcion where id = v_opcion_id;
    v_total := greatest(v_total, v_total_opcion);
  end loop;

  update cotizaciones set total = v_total where id = v_cot_id;

  return jsonb_build_object('cotizacion_id', v_cot_id, 'numero', v_numero, 'total', v_total);
end $$;

grant execute on function registrar_cotizacion(uuid, jsonb, date, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Cambiar el estado de una cotizacion (enviada, aceptada, rechazada)
-- ----------------------------------------------------------------------------
create or replace function cambiar_estado_cotizacion(
  p_cotizacion_id uuid,
  p_estado        estado_cotizacion
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  update cotizaciones set estado = p_estado where id = p_cotizacion_id;

  if not found then
    raise exception 'cotizacion_no_existe';
  end if;
end $$;

grant execute on function cambiar_estado_cotizacion(uuid, estado_cotizacion) to authenticated;

-- ----------------------------------------------------------------------------
-- Cierre de caja del dia
-- ----------------------------------------------------------------------------
-- Compara lo que el sistema registra por cada metodo de pago contra lo que se
-- conto en el cajon. Devuelve la diferencia de cada metodo.
create or replace function cerrar_caja(
  p_fecha         date,
  p_monto_inicial numeric default 0,
  p_conteos       jsonb default '{}'::jsonb,
  p_observaciones text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cierre_id     uuid;
  v_metodo        metodo_pago;
  v_sistema       numeric(12,2);
  v_contado       numeric(12,2);
  v_total_sistema numeric(12,2) := 0;
  v_total_contado numeric(12,2) := 0;
  v_detalle       jsonb := '[]'::jsonb;
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_fecha is null then
    raise exception 'fecha_invalida';
  end if;

  if exists (select 1 from cierres_caja where fecha = p_fecha and estado = 'cerrado') then
    raise exception 'caja_ya_cerrada';
  end if;

  insert into cierres_caja (fecha, monto_inicial, estado, abierto_por, observaciones)
  values (p_fecha, coalesce(p_monto_inicial, 0), 'abierto', auth.uid(), p_observaciones)
  on conflict (fecha) do update
     set monto_inicial = excluded.monto_inicial,
         observaciones = coalesce(excluded.observaciones, cierres_caja.observaciones)
  returning id into v_cierre_id;

  delete from cierre_caja_detalle where cierre_id = v_cierre_id;

  for v_metodo in select unnest(enum_range(null::metodo_pago)) loop
    select coalesce(sum(p.monto), 0)
      into v_sistema
      from pagos p
      join ventas v on v.id = p.venta_id and v.estado = 'completada'
     where p.fecha::date = p_fecha and p.metodo = v_metodo;

    -- El efectivo del cajon arranca con el fondo inicial: se suma a lo
    -- esperado para que la diferencia compare montos equivalentes.
    if v_metodo = 'efectivo' then
      v_sistema := v_sistema + coalesce(p_monto_inicial, 0);
    end if;

    v_contado := coalesce(nullif(p_conteos ->> v_metodo::text, '')::numeric, 0);

    insert into cierre_caja_detalle (cierre_id, metodo, monto_sistema, monto_contado)
    values (v_cierre_id, v_metodo, v_sistema, v_contado);

    v_total_sistema := v_total_sistema + v_sistema;
    v_total_contado := v_total_contado + v_contado;

    v_detalle := v_detalle || jsonb_build_object(
      'metodo',     v_metodo,
      'sistema',    v_sistema,
      'contado',    v_contado,
      'diferencia', v_contado - v_sistema
    );
  end loop;

  update cierres_caja
     set estado = 'cerrado', cerrado_por = auth.uid(), cerrado_en = now(),
         observaciones = p_observaciones
   where id = v_cierre_id;

  return jsonb_build_object(
    'cierre_id',     v_cierre_id,
    'fecha',         p_fecha,
    'total_sistema', v_total_sistema,
    'total_contado', v_total_contado,
    'diferencia',    v_total_contado - v_total_sistema,
    'detalle',       v_detalle
  );
end $$;

grant execute on function cerrar_caja(date, numeric, jsonb, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Vistas de consulta
-- ----------------------------------------------------------------------------

-- Cada venta con lo pagado y su saldo. Se usan subconsultas para no duplicar
-- montos al mezclar pagos con items en el mismo join.
create or replace view v_ventas_resumen with (security_invoker = true) as
select v.id,
       v.numero,
       v.fecha,
       v.tipo,
       v.estado,
       v.subtotal,
       v.descuento,
       v.total,
       v.fecha_vencimiento,
       v.cliente_id,
       c.nombre as cliente,
       c.telefono,
       v.orden_id,
       o.numero as orden_numero,
       coalesce((select sum(p.monto) from pagos p where p.venta_id = v.id), 0) as pagado,
       v.total - coalesce((select sum(p.monto) from pagos p where p.venta_id = v.id), 0) as saldo,
       (select count(*) from venta_items vi where vi.venta_id = v.id) as items
  from ventas v
  left join clientes         c on c.id = v.cliente_id
  left join ordenes_servicio o on o.id = v.orden_id;

grant select on v_ventas_resumen to authenticated;

-- Total cobrado por metodo de pago y por dia.
create or replace view v_caja_por_metodo with (security_invoker = true) as
select p.fecha::date as fecha,
       p.metodo,
       sum(p.monto)::numeric(12,2) as total
  from pagos p
  join ventas v on v.id = p.venta_id and v.estado = 'completada'
 group by 1, 2;

grant select on v_caja_por_metodo to authenticated;
