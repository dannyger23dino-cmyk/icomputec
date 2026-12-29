create or replace function abrir_caja(
  p_fecha date,
  p_monto_inicial numeric
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cierre_id uuid;
begin
  if not puede_operar() then
    raise exception 'sin_permiso';
  end if;

  if p_fecha is null or p_fecha > current_date then
    raise exception 'fecha_invalida';
  end if;

  if p_monto_inicial is null or p_monto_inicial < 0 then
    raise exception 'monto_inicial_invalido';
  end if;

  insert into cierres_caja (fecha, monto_inicial, estado, abierto_por)
  values (p_fecha, p_monto_inicial, 'abierto', auth.uid())
  on conflict (fecha) do update
    set monto_inicial = excluded.monto_inicial
    where cierres_caja.estado = 'abierto'
  returning id into v_cierre_id;

  if v_cierre_id is null then
    raise exception 'caja_ya_cerrada';
  end if;

  return jsonb_build_object(
    'cierre_id', v_cierre_id,
    'fecha', p_fecha,
    'monto_inicial', p_monto_inicial
  );
end $$;

grant execute on function abrir_caja(date, numeric) to authenticated;

create or replace function cerrar_caja(
  p_fecha         date,
  p_monto_inicial numeric default 0,
  p_conteos       jsonb default '{}'::jsonb,
  p_observaciones text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cierre_id     uuid;
  v_fondo_inicial numeric(12,2);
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

  select id, monto_inicial
    into v_cierre_id, v_fondo_inicial
    from cierres_caja
   where fecha = p_fecha and estado = 'abierto'
   for update;

  if v_cierre_id is null then
    if exists (select 1 from cierres_caja where fecha = p_fecha and estado = 'cerrado') then
      raise exception 'caja_ya_cerrada';
    end if;
    raise exception 'caja_no_abierta';
  end if;

  delete from cierre_caja_detalle where cierre_id = v_cierre_id;

  for v_metodo in select unnest(enum_range(null::metodo_pago)) loop
    select coalesce(sum(p.monto), 0)
      into v_sistema
      from pagos p
      join ventas v on v.id = p.venta_id and v.estado = 'completada'
     where p.fecha::date = p_fecha and p.metodo = v_metodo;

    if v_metodo = 'efectivo' then
      v_sistema := v_sistema + v_fondo_inicial;
    end if;

    v_contado := coalesce(nullif(coalesce(p_conteos, '{}'::jsonb) ->> v_metodo::text, '')::numeric, 0);

    insert into cierre_caja_detalle (cierre_id, metodo, monto_sistema, monto_contado)
    values (v_cierre_id, v_metodo, v_sistema, v_contado);

    v_total_sistema := v_total_sistema + v_sistema;
    v_total_contado := v_total_contado + v_contado;

    v_detalle := v_detalle || jsonb_build_object(
      'metodo', v_metodo,
      'sistema', v_sistema,
      'contado', v_contado,
      'diferencia', v_contado - v_sistema
    );
  end loop;

  update cierres_caja
     set estado = 'cerrado',
         cerrado_por = auth.uid(),
         cerrado_en = now(),
         observaciones = p_observaciones
   where id = v_cierre_id;

  return jsonb_build_object(
    'cierre_id', v_cierre_id,
    'fecha', p_fecha,
    'total_sistema', v_total_sistema,
    'total_contado', v_total_contado,
    'diferencia', v_total_contado - v_total_sistema,
    'detalle', v_detalle
  );
end $$;

grant execute on function cerrar_caja(date, numeric, jsonb, text) to authenticated;
