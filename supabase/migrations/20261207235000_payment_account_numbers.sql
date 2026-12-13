insert into public.site_settings (id, bkash_number, rocket_number)
values ('site', '01770780629', '01742538794')
on conflict (id) do update
set bkash_number = excluded.bkash_number,
    rocket_number = excluded.rocket_number,
    updated_at = now();
