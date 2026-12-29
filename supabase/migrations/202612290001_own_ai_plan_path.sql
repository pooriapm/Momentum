begin;

-- The user's own AI is the way to a plan again: Momentum gives a prompt with the computed targets
-- and allowed catalog, the user brings the file back, and account-data validates it before this
-- function stores it. Momentum's own generator stays available behind its server switches.
alter table public.profiles drop constraint if exists profiles_plan_source_preference_check;
alter table public.profiles
  add constraint profiles_plan_source_preference_check
  check (plan_source_preference in ('external', 'momentum'));

-- Replaces the retired version: no plan-source choice is needed any more, and the prompt version
-- is stored with the plan.
drop function if exists public.persist_external_plan(
  uuid, text, uuid, text, date, date, text, text, text, text, jsonb, text
);

create function public.persist_external_plan(
  p_user_id uuid,
  p_idempotency_key text,
  p_goal_id uuid,
  p_plan_name text,
  p_valid_from date,
  p_valid_to date,
  p_locale text,
  p_schema_version text,
  p_catalog_release text,
  p_source_kind text,
  p_content jsonb,
  p_content_sha256 text,
  p_prompt_version text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_existing private.account_mutation_keys%rowtype;
  v_profile public.profiles%rowtype;
  v_plan_id uuid;
  v_version_id uuid;
  v_import_id uuid;
  v_response jsonb;
begin
  if p_user_id is null
    or char_length(p_idempotency_key) not between 8 and 128
    or char_length(trim(p_plan_name)) not between 1 and 240
    or p_valid_to - p_valid_from <> 29
    or p_locale not in ('fa-IR', 'en-US')
    or p_schema_version !~ '^1\.[0-9]+\.[0-9]+$'
    or char_length(p_catalog_release) not between 1 and 80
    or p_source_kind not in ('external_ai', 'existing_plan')
    or jsonb_typeof(p_content) <> 'object'
    or p_content_sha256 !~ '^[a-f0-9]{64}$'
    or char_length(p_prompt_version) not between 1 and 80
  then
    raise exception 'invalid_external_plan' using errcode = '22023';
  end if;

  -- The profile lock comes first, so two requests with the same key can't both store a plan.
  select * into v_profile from public.profiles where user_id = p_user_id for update;
  if v_profile.user_id is null then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  select * into v_existing
  from private.account_mutation_keys
  where user_id = p_user_id
    and action = 'import-external-plan'
    and idempotency_key = p_idempotency_key;
  if v_existing.user_id is not null then
    if v_existing.request_sha256 <> p_content_sha256 then
      raise exception 'idempotency_key_reused' using errcode = 'P0001';
    end if;
    return v_existing.response_payload;
  end if;

  if v_profile.onboarding_status <> 'complete' or v_profile.automation_block_reason is not null then
    raise exception 'onboarding_incomplete' using errcode = 'P0001';
  end if;

  insert into public.plans(user_id, goal_id, name, status, valid_from, valid_to, locale)
  values (p_user_id, p_goal_id, trim(p_plan_name), 'draft', p_valid_from, p_valid_to, p_locale)
  returning id into v_plan_id;

  insert into public.plan_versions(
    plan_id, user_id, version, schema_version, source, prompt_version, model, content, content_sha256
  ) values (
    v_plan_id, p_user_id, 1, p_schema_version, 'external_import',
    p_prompt_version, null, p_content, p_content_sha256
  ) returning id into v_version_id;

  update public.plans
  set status = 'archived'
  where user_id = p_user_id and id <> v_plan_id and status = 'active'
    and daterange(valid_from, valid_to, '[]') && daterange(p_valid_from, p_valid_to, '[]');

  update public.plans
  set active_version_id = v_version_id, status = 'active'
  where id = v_plan_id;

  update public.profiles
  set plan_source_preference = 'external'
  where user_id = p_user_id and plan_source_preference <> 'external';

  insert into public.external_plan_imports(
    user_id, plan_id, plan_version_id, source_kind, schema_version, catalog_release, content_sha256
  ) values (
    p_user_id, v_plan_id, v_version_id, p_source_kind, p_schema_version, p_catalog_release, p_content_sha256
  ) returning id into v_import_id;

  v_response := jsonb_build_object(
    'import_id', v_import_id,
    'plan_id', v_plan_id,
    'plan_version_id', v_version_id,
    'imported_at', statement_timestamp()
  );

  insert into private.account_mutation_keys(
    user_id, action, idempotency_key, request_sha256, response_payload
  ) values (
    p_user_id, 'import-external-plan', p_idempotency_key, p_content_sha256, v_response
  );

  insert into private.account_audit_events(user_id, event_type, actor_type, metadata)
  values (
    p_user_id, 'plan.external_imported', 'user',
    jsonb_build_object('plan_id', v_plan_id, 'plan_version_id', v_version_id, 'source_kind', p_source_kind)
  );

  return v_response;
end;
$$;

revoke all on function public.persist_external_plan(
  uuid, text, uuid, text, date, date, text, text, text, text, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.persist_external_plan(
  uuid, text, uuid, text, date, date, text, text, text, text, jsonb, text, text
) to service_role;

commit;
