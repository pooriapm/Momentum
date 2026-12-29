begin;
set local role postgres;
set local search_path = extensions, public;
create extension if not exists pgtap with schema extensions;
select extensions.plan(10);

create function pg_temp.import(p_key text, p_name text, p_from date, p_sha text default repeat('a', 64))
returns jsonb
language sql
as $fixture$
  select public.persist_external_plan(
    '88888888-8888-4888-8888-888888888881', p_key, null, p_name, p_from, p_from + 29, 'en-US',
    '1.0.0', 'catalog-test', 'external_ai',
    jsonb_build_object('plan_name', p_name, 'default_targets', '{}'::jsonb, 'days', (
      select jsonb_agg(jsonb_build_object('day_index', day_index) order by day_index)
      from generate_series(0, 29) day_index
    )),
    p_sha, 'own-ai-prompt/1.0.0'
  );
$fixture$;

insert into auth.users(
  id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
  created_at,updated_at,is_sso_user,is_anonymous
) values
  ('88888888-8888-4888-8888-888888888881','own-ai@example.com',statement_timestamp(),'{}','{"locale":"en-US","country_code":"US"}',statement_timestamp(),statement_timestamp(),false,false);

select extensions.throws_ok(
  $$select pg_temp.import('own-ai-key-0', 'Too early', current_date)$$,
  'P0001', 'onboarding_incomplete', 'a plan needs finished onboarding'
);

update public.profiles set
  onboarding_status='complete', automation_block_reason=null, plan_source_preference='momentum'
where user_id='88888888-8888-4888-8888-888888888881';

select extensions.lives_ok(
  $$select pg_temp.import('own-ai-key-1', 'First', current_date - 10)$$,
  'a validated plan is stored without a plan-source choice'
);
select extensions.results_eq(
  $$select version.source, version.prompt_version, plan.status::text
    from public.plans plan join public.plan_versions version on version.id = plan.active_version_id
    where plan.user_id = '88888888-8888-4888-8888-888888888881'$$,
  $$values ('external_import'::text, 'own-ai-prompt/1.0.0'::text, 'active'::text)$$,
  'the plan is active and keeps its prompt version'
);
select extensions.is(
  (select plan_source_preference from public.profiles where user_id='88888888-8888-4888-8888-888888888881'),
  'external', 'the profile follows the path that was used'
);
select extensions.is(
  pg_temp.import('own-ai-key-1', 'First', current_date - 10) ->> 'plan_id',
  (select id::text from public.plans where user_id='88888888-8888-4888-8888-888888888881'),
  'the same request returns the same plan'
);
select extensions.throws_ok(
  $$select pg_temp.import('own-ai-key-1', 'Other', current_date, repeat('b', 64))$$,
  'P0001', 'idempotency_key_reused', 'a key cannot be reused for another plan'
);
select extensions.lives_ok(
  $$select pg_temp.import('own-ai-key-2', 'Second', current_date, repeat('b', 64))$$,
  'a new plan can replace the running one'
);
select extensions.results_eq(
  $$select name, status::text from public.plans
    where user_id = '88888888-8888-4888-8888-888888888881' order by name$$,
  $$values ('First'::text, 'archived'::text), ('Second'::text, 'active'::text)$$,
  'the overlapping plan is archived, not deleted'
);

update public.profiles set onboarding_status='automation_blocked', automation_block_reason='human_review_required'
where user_id='88888888-8888-4888-8888-888888888881';
select extensions.throws_ok(
  $$select pg_temp.import('own-ai-key-3', 'Blocked', current_date, repeat('c', 64))$$,
  'P0001', 'onboarding_incomplete', 'a safety stop blocks importing'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.persist_external_plan(uuid,text,uuid,text,date,date,text,text,text,text,jsonb,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.persist_external_plan(uuid,text,uuid,text,date,date,text,text,text,text,jsonb,text,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.persist_external_plan(uuid,text,uuid,text,date,date,text,text,text,text,jsonb,text,text)', 'EXECUTE'),
  'only the server can store plans'
);
select * from extensions.finish();
rollback;
