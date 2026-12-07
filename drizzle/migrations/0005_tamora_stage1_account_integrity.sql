CREATE OR REPLACE FUNCTION public.is_active_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT auth.uid() IS NOT NULL AND public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'admin') $$;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.can_reply_or_review() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND status IN ('active','restricted')) $$;
REVOKE ALL ON FUNCTION public.can_reply_or_review() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_reply_or_review() TO authenticated,service_role;
DO $$ DECLARE t text; cols text; BEGIN
 FOREACH t IN ARRAY ARRAY['profiles','tasks','applications','reports'] LOOP
  EXECUTE format('REVOKE UPDATE ON public.%I FROM PUBLIC,anon,authenticated',t);
  SELECT string_agg(quote_ident(attname),',') INTO cols FROM pg_attribute WHERE attrelid=format('public.%I',t)::regclass AND attnum>0 AND NOT attisdropped;
  EXECUTE format('REVOKE UPDATE (%s) ON public.%I FROM PUBLIC,anon,authenticated',cols,t);
 END LOOP;
END $$;
GRANT UPDATE(display_name,headline,bio,skills,services,experience,country,avatar_url) ON public.profiles TO authenticated;
GRANT UPDATE(title,description,category,budget,currency,deadline,requirements) ON public.tasks TO authenticated;
GRANT UPDATE(status) ON public.applications TO authenticated;
GRANT UPDATE(status,admin_note) ON public.reports TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.user_roles,public.pi_identities,public.pi_escrows,public.pi_escrow_payments,public.pi_escrow_events,public.pi_payments FROM PUBLIC,anon,authenticated;
DO $$ DECLARE pol record; q text; c text; stmt text; BEGIN
 FOR pol IN SELECT * FROM pg_policies WHERE schemaname='public' AND concat(qual,' ',with_check) LIKE '%has_role%' LOOP
  q=replace(pol.qual,'has_role(auth.uid(), ''admin''::app_role)','public.is_active_admin()');
  c=replace(pol.with_check,'has_role(auth.uid(), ''admin''::app_role)','public.is_active_admin()');
  IF concat(q,' ',c) LIKE '%has_role%' THEN RAISE EXCEPTION 'Unrecognized role policy: %',pol.policyname; END IF;
  stmt=format('ALTER POLICY %I ON public.%I',pol.policyname,pol.tablename);
  IF q IS NOT NULL THEN stmt=stmt||' USING ('||q||')'; END IF;
  IF c IS NOT NULL THEN stmt=stmt||' WITH CHECK ('||c||')'; END IF;
  EXECUTE stmt;
 END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
ALTER POLICY "Posters edit open tasks" ON public.tasks USING(poster_id=auth.uid() AND status='open' AND public.is_active_user(auth.uid())) WITH CHECK(poster_id=auth.uid() AND status='open' AND provider_id IS NULL AND public.is_active_user(auth.uid()));
ALTER POLICY "Posters delete open tasks" ON public.tasks USING(poster_id=auth.uid() AND status IN ('open','cancelled') AND public.is_active_user(auth.uid()));
ALTER POLICY "Applicants withdraw" ON public.applications USING(provider_id=auth.uid() AND status='pending' AND public.is_active_user(auth.uid())) WITH CHECK(provider_id=auth.uid() AND status='withdrawn' AND public.is_active_user(auth.uid()));
ALTER POLICY "Users file reports" ON public.reports WITH CHECK(reporter_id=auth.uid() AND status='open' AND admin_note='' AND public.is_active_user(auth.uid()));
ALTER POLICY "Participants review completed tasks" ON public.reviews WITH CHECK(public.can_reply_or_review() AND reviewer_id=auth.uid() AND EXISTS(SELECT 1 FROM public.tasks t WHERE t.id=task_id AND t.status='completed' AND ((t.poster_id=auth.uid() AND t.provider_id=reviewee_id) OR (t.provider_id=auth.uid() AND t.poster_id=reviewee_id))));
ALTER POLICY "Participants add statements and evidence" ON public.dispute_entries WITH CHECK(author_id=auth.uid() AND ((kind IN ('statement','evidence') AND public.can_reply_or_review() AND public.can_access_dispute(dispute_id,auth.uid())) OR (kind='note' AND public.is_active_admin())));
DO $$ DECLARE fn record; d text; BEGIN
 FOR fn IN SELECT f.oid,f.proname FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='public' AND f.proname IN ('submit_work','accept_work','request_revision','report_problem','pi_escrow_request_review','admin_update_dispute','admin_set_task_hidden','admin_set_user_status') LOOP
  d=pg_get_functiondef(fn.oid);
  IF fn.proname LIKE 'admin_%' THEN
   d=regexp_replace(d,'\mBEGIN\M',E'BEGIN\n IF NOT public.is_active_admin() THEN RAISE EXCEPTION ''Active administrators only'' USING ERRCODE=''42501''; END IF;','i');
  ELSE
   d=regexp_replace(d,'\mBEGIN\M',E'BEGIN\n IF auth.uid() IS NULL OR NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION ''Active account required'' USING ERRCODE=''42501''; END IF;','i');
  END IF;
  EXECUTE d;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.select_provider(_application_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.applications; t public.tasks; target_task uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 SELECT task_id INTO target_task FROM public.applications WHERE id=_application_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=target_task FOR UPDATE;
 IF NOT FOUND OR t.poster_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM public.applications WHERE id=_application_id FOR UPDATE;
 IF NOT FOUND OR a.task_id<>t.id THEN RAISE EXCEPTION 'Application not found'; END IF;
 IF t.status<>'open' THEN RAISE EXCEPTION 'Task is not open'; END IF;
 IF a.status<>'pending' THEN RAISE EXCEPTION 'Application is not pending'; END IF;
 IF NOT public.is_active_user(a.provider_id) THEN RAISE EXCEPTION 'Provider account is not active' USING ERRCODE='42501'; END IF;
 UPDATE public.tasks SET provider_id=a.provider_id,status='in_progress' WHERE id=t.id;
 UPDATE public.applications SET status=CASE WHEN id=a.id THEN 'accepted'::public.application_status ELSE 'rejected'::public.application_status END WHERE task_id=t.id AND status='pending';
 INSERT INTO public.notifications(user_id,kind,task_id,actor_id) VALUES(a.provider_id,'selected',t.id,auth.uid());
END $$;
CREATE OR REPLACE FUNCTION public.cancel_task(_task_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.tasks;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.poster_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF t.status='cancelled' THEN RETURN; END IF;
 IF t.status<>'open' OR t.provider_id IS NOT NULL THEN RAISE EXCEPTION 'Only open tasks can be cancelled'; END IF;
 UPDATE public.tasks SET status='cancelled' WHERE id=t.id;
 INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,amount) SELECT id,'task_cancelled_before_start',auth.uid(),amount FROM public.pi_escrows WHERE task_id=t.id;
END $$;
REVOKE ALL ON FUNCTION public.cancel_task(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_task(uuid) TO authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.select_provider(uuid),public.submit_work(uuid,text,text),public.accept_work(uuid),public.request_revision(uuid,text),public.report_problem(uuid,text),public.admin_update_dispute(uuid,public.dispute_status,text,public.task_status),public.admin_set_user_status(uuid,public.account_status),public.admin_set_task_hidden(uuid,boolean),public.pi_escrow_request_review(uuid) FROM PUBLIC,anon;
REVOKE EXECUTE ON FUNCTION public.pi_payment_begin(uuid,text,numeric),public.pi_payment_settle(text,text,text,text),public.pi_escrow_begin(uuid,uuid,text,text,numeric),public.pi_escrow_settle(text,uuid,text,text) FROM PUBLIC,anon,authenticated;
COMMENT ON FUNCTION public.cancel_task(uuid) IS 'Stage 1: active owner cancels open task transactionally and idempotently; preserves history; does not execute refunds.';