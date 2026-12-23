-- ============================================================================
-- ICOMPUTEC - Inventario
-- Ejecutar DESPUES de 004_garantias.sql
-- ============================================================================

-- Numero de compra con formato C-2026-0001.
create or replace function nuevo_numero_compra() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio text := to_char(now(), 'YYYY');
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(numero, '^C-\d{4}-', ''), '')::int), 0) + 1
    into v_siguiente
    from compras
   where numero like 'C-' || v_anio || '-%';

  return 'C-' || v_anio || '-' || lpad(v_siguiente::text, 4, '0');
end $$;

-- ----------------------------------------------------------------------------
-- Registrar una compra a proveedor
-- ----------------------------------------------------------------------------
-- p_items = [{"producto_id": "...", "cantidad": 5, "costo_unitario": 120.5,
--             "seriales": ["SN1", "SN2", "SN3", "SN4", "SN5"]}]
-- Los seriales son obligatorios solo para productos con control por serie.
create or replace function registrar_compra(
  p_proveedor_id uuid,
  p_items        jsonb,
  p_fecha        date default current_date,
  p_nota         text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_compra_id uuid;
  v_numero    text;
  v_item      jsonb;
  v_item_id   uuid;
  v_producto  uuid;
  v_cantidad  int;
  v_costo     numeric(12,2);
  v_control   control_stock;
  v_total     numeric(12,2) := 0;
  v_serial    text;
  v_serie     text;
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'compra_sin_items';
  end if;

  v_numero := nuevo_numero_compra();

  insert into compras (numero, proveedor_id, fecha, total, estado, usuario_id)
  values (v_numero, p_proveedor_id, coalesce(p_fecha, current_date), 0, 'recibida', auth.uid())
  returning id into v_compra_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_producto := (v_item ->> 'producto_id')::uuid;
    v_cantidad := (v_item ->> 'cantidad')::int;
    v_costo    := coalesce((v_item ->> 'costo_unitario')::numeric, 0);

    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'cantidad_invalida';
    end if;

    select control_stock into v_control from productos where id = v_producto;
    if v_control is null then
      raise exception 'producto_no_existe';
    end if;

    insert into compra_items (compra_id, producto_id, cantidad, costo_unitario, subtotal)
    values (v_compra_id, v_producto, v_cantidad, v_costo, v_cantidad * v_costo)
    returning id into v_item_id;

    v_total := v_total + (v_cantidad * v_costo);

    -- El trigger fn_aplicar_movimiento suma la cantidad al stock.
    insert into movimientos_inventario
      (producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, usuario_id, nota)
    values
      (v_producto, 'entrada_compra', v_cantidad, v_costo, 'compra', v_compra_id, auth.uid(), p_nota);

    update productos set costo_ultimo = v_costo where id = v_producto;

    if v_control = 'serie' then
      if v_item -> 'seriales' is null
         or jsonb_array_length(v_item -> 'seriales') <> v_cantidad then
        raise exception 'faltan_seriales';
      end if;

      for v_serial in select * from jsonb_array_elements_text(v_item -> 'seriales') loop
        v_serie := btrim(v_serial);
        if v_serie = '' then
          raise exception 'serial_vacio';
        end if;

        insert into unidades_serializadas
          (producto_id, numero_serie, estado, costo_unitario, compra_item_id, fecha_ingreso)
        values
          (v_producto, v_serie, 'disponible', v_costo, v_item_id, coalesce(p_fecha, current_date));
      end loop;
    end if;
  end loop;

  update compras set total = v_total where id = v_compra_id;

  return jsonb_build_object('compra_id', v_compra_id, 'numero', v_numero, 'total', v_total);
end $$;

grant execute on function registrar_compra(uuid, jsonb, date, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Ajuste manual de stock (conteo fisico, merma, correccion)
-- ----------------------------------------------------------------------------
create or replace function ajustar_stock(
  p_producto_id uuid,
  p_cantidad    int,
  p_nota        text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_cantidad = 0 then
    raise exception 'cantidad_invalida';
  end if;

  insert into movimientos_inventario
    (producto_id, tipo, cantidad, referencia_tipo, usuario_id, nota)
  values
    (p_producto_id, 'ajuste', p_cantidad, 'manual', auth.uid(), p_nota);
end $$;

grant execute on function ajustar_stock(uuid, int, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Quitar un repuesto de una guia y devolverlo al stock
-- ----------------------------------------------------------------------------
-- Borrar la fila no devuelve el stock (el trigger solo actua al insertar),
-- por eso primero se registra la entrada de vuelta.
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

  insert into movimientos_inventario
    (producto_id, tipo, cantidad, costo_unitario, referencia_tipo, referencia_id, usuario_id, nota)
  values
    (v_fila.producto_id, 'devolucion', v_fila.cantidad, v_fila.costo_unitario,
     'orden', v_fila.orden_id, auth.uid(), 'Repuesto retirado de la guia');

  delete from orden_repuestos where id = p_item_id;
end $$;

grant execute on function quitar_repuesto(uuid) to authenticated;
