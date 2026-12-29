do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.ordenes_servicio'::regclass
       and conname = 'ordenes_servicio_orden_origen_id_fkey'
  ) then
    alter table public.ordenes_servicio
      add constraint ordenes_servicio_orden_origen_id_fkey
      foreign key (orden_origen_id)
      references public.ordenes_servicio (id)
      on delete restrict;
  end if;
end
$$;

notify pgrst, 'reload schema';
