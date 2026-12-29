-- ICOMPUTEC - Vincular repuestos incluidos en el cobro de una guia
-- Ejecutar despues de 008_reingresos_y_cobros_repuestos.sql

-- Una venta de guia puede incluir varias filas de repuesto.
drop index if exists orden_repuestos_venta_idx;

-- Recuperar asociaciones de cierres anteriores sin incluir repuestos agregados despues.
update orden_repuestos r
   set venta_id = v.id
  from ventas v
 where v.orden_id = r.orden_id
   and v.estado = 'completada'
   and v.fecha >= r.creado_en
   and r.venta_id is null;

create or replace function registrar_venta(
  p_cliente_id        uuid,
  p_orden_id          uuid,
  p_items             jsonb,
  p_pagos             jsonb default '[]'::jsonb,
  p_fecha_vencimiento date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_venta_id          uuid;
  v_numero            text;
  v_item              jsonb;
  v_item_id           uuid;
  v_producto          uuid;
  v_servicio          uuid;
  v_orden_repuesto_id uuid;
  v_unidad            uuid;
  v_cantidad          int;
  v_precio            numeric(12,2);
  v_costo             numeric(12,2) := 0;
  v_descripcion       text;
  v_control           control_stock;
  v_total             numeric(12,2) := 0;
  v_pagado            numeric(12,2) := 0;
  v_pago              jsonb;
  v_monto             numeric(12,2);
  v_metodo            metodo_pago;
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

    v_producto          := nullif(v_item ->> 'producto_id', '')::uuid;
    v_servicio          := nullif(v_item ->> 'servicio_id', '')::uuid;
    v_orden_repuesto_id := nullif(v_item ->> 'orden_repuesto_id', '')::uuid;
    v_unidad            := nullif(v_item ->> 'unidad_id', '')::uuid;
    v_precio            := coalesce((v_item ->> 'precio_unitario')::numeric, 0);
    v_descripcion       := nullif(btrim(coalesce(v_item ->> 'descripcion', '')), '');
    v_costo             := 0;
    v_control           := null;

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

    if v_orden_repuesto_id is not null then
      if p_orden_id is null or v_producto is not null then
        raise exception 'repuesto_no_existe';
      end if;

      update orden_repuestos
         set venta_id = v_venta_id
       where id = v_orden_repuesto_id
         and orden_id = p_orden_id
         and venta_id is null
         and cantidad * precio_unitario = v_cantidad * v_precio;

      if not found then
        if exists (
          select 1 from orden_repuestos
           where id = v_orden_repuesto_id and venta_id is not null
        ) then
          raise exception 'repuesto_ya_cobrado';
        end if;
        raise exception 'repuesto_no_existe';
      end if;
    end if;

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
