-- Accounts belong to Iran unless sign-up says otherwise. Google accounts arrive without any country.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_locale text;
  v_country text;
  v_region text;
  v_source text := 'ip_at_signup';
begin
  v_country := upper(coalesce(new.raw_user_meta_data ->> 'country_code', ''));
  if v_country !~ '^[A-Z]{2}$' then
    v_country := 'IR';
  end if;
  v_region := case when v_country = 'IR' then 'ir' else 'intl' end;
  if new.raw_user_meta_data ->> 'product_region_source' = 'admin' then
    v_source := 'admin';
  end if;

  v_locale := case
    when new.raw_user_meta_data ->> 'locale' in ('en-US', 'fa-IR') then new.raw_user_meta_data ->> 'locale'
    when v_region = 'ir' then 'fa-IR'
    else 'en-US'
  end;

  insert into public.profiles(
    user_id,
    display_name,
    locale,
    timezone,
    country_code,
    product_region,
    product_region_source,
    product_region_locked_at,
    pricing_market
  ) values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 120),
    v_locale,
    case when v_locale = 'fa-IR' then 'Asia/Tehran' else 'UTC' end,
    v_country,
    v_region,
    v_source,
    statement_timestamp(),
    case when v_region = 'ir' then 'ir' else 'global' end
  );

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
