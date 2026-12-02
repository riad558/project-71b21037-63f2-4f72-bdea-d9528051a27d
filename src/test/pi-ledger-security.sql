-- Read-only regression checks. Each assertion raises division by zero on failure.
SELECT
  1 / CASE WHEN NOT has_function_privilege('authenticated','public.pi_payment_settle(text,text,text,text)','execute') THEN 1 ELSE 0 END AS legacy_forgery_blocked,
  1 / CASE WHEN NOT has_function_privilege('authenticated','public.pi_payment_begin(uuid,text,numeric)','execute') THEN 1 ELSE 0 END AS legacy_unverified_begin_blocked,
  1 / CASE WHEN NOT has_function_privilege('authenticated','public.pi_escrow_settle(text,uuid,text,text)','execute') AND NOT has_function_privilege('anon','public.pi_escrow_settle(text,uuid,text,text)','execute') THEN 1 ELSE 0 END AS client_settlement_blocked,
  1 / CASE WHEN has_function_privilege('service_role','public.pi_escrow_settle(text,uuid,text,text)','execute') THEN 1 ELSE 0 END AS server_settlement_allowed,
  1 / CASE WHEN NOT has_table_privilege('authenticated','public.pi_escrow_payments','INSERT') AND NOT has_table_privilege('authenticated','public.pi_escrow_payments','UPDATE') AND NOT has_table_privilege('authenticated','public.pi_escrow_payments','DELETE') THEN 1 ELSE 0 END AS client_money_writes_blocked,
  1 / CASE WHEN NOT has_table_privilege('service_role','public.pi_escrow_events','UPDATE') AND NOT has_table_privilege('service_role','public.pi_escrow_events','DELETE') THEN 1 ELSE 0 END AS audit_changes_blocked,
  1 / CASE WHEN (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('pi_identities','pi_escrows','pi_escrow_payments','pi_escrow_events') AND rowsecurity)=4 THEN 1 ELSE 0 END AS rls_enabled;