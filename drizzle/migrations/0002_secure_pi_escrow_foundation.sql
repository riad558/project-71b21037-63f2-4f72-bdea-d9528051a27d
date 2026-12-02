REVOKE EXECUTE ON FUNCTION public.pi_payment_begin(uuid,text,numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pi_payment_settle(text,text,text,text) FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.pi_payments IS 'DEPRECATED: legacy payment ledger retained without modification; new custody records use pi_escrows and pi_escrow_payments. Legacy paid states are not proof of custody.';

CREATE TABLE public.pi_identities (
 user_id uuid PRIMARY KEY, pi_uid text NOT NULL UNIQUE, verified_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pi_identities TO authenticated;
GRANT ALL ON public.pi_identities TO service_role;
ALTER TABLE public.pi_identities ENABLE ROW LEVEL SECURITY;
CREATE POLICY pi_identity_own_read ON public.pi_identities FOR SELECT TO authenticated USING (user_id=auth.uid());

CREATE TABLE public.pi_escrows (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL UNIQUE,
 poster_id uuid NOT NULL, provider_id uuid, task_title text NOT NULL,
 budget numeric NOT NULL, currency text NOT NULL, unit_price numeric NOT NULL,
 amount numeric NOT NULL, network text NOT NULL DEFAULT 'Pi Testnet' CHECK (network='Pi Testnet'),
 state text NOT NULL DEFAULT 'quoted' CHECK (state IN ('quoted','funding','held','review_required','released','refunded')),
 poster_accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pi_escrows TO authenticated;
GRANT ALL ON public.pi_escrows TO service_role;
ALTER TABLE public.pi_escrows ENABLE ROW LEVEL SECURITY;
CREATE POLICY pi_escrow_participant_read ON public.pi_escrows FOR SELECT TO authenticated USING (poster_id=auth.uid() OR provider_id=auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.pi_escrow_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), escrow_id uuid NOT NULL REFERENCES public.pi_escrows(id),
 payment_id text NOT NULL UNIQUE, payer_id uuid NOT NULL, pi_uid text NOT NULL, amount numeric NOT NULL CHECK(amount>=0.01 AND amount<=99999),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','held','cancelled')),
 txid text UNIQUE, verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pi_escrow_payments TO authenticated;
GRANT ALL ON public.pi_escrow_payments TO service_role;
ALTER TABLE public.pi_escrow_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY pi_escrow_payment_read ON public.pi_escrow_payments FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.pi_escrows e WHERE e.id=escrow_id));
CREATE UNIQUE INDEX pi_one_active_funding ON public.pi_escrow_payments(escrow_id) WHERE status IN ('pending','held');

CREATE TABLE public.pi_escrow_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), escrow_id uuid NOT NULL REFERENCES public.pi_escrows(id),
 kind text NOT NULL, actor_id uuid, payment_id text, amount numeric, txid text, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pi_escrow_events TO authenticated;
GRANT SELECT, INSERT ON public.pi_escrow_events TO service_role;
ALTER TABLE public.pi_escrow_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY pi_escrow_event_read ON public.pi_escrow_events FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.pi_escrows e WHERE e.id=escrow_id));

CREATE FUNCTION public.pi_fixed_unit_price(_currency text) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE _currency WHEN 'EUR' THEN 0.30 WHEN 'GBP' THEN 0.25 WHEN 'SAR' THEN 1.20 WHEN 'AED' THEN 1.18 WHEN 'EGP' THEN 16 ELSE 0.32 END $$;
REVOKE ALL ON FUNCTION public.pi_fixed_unit_price(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pi_fixed_unit_price(text) TO service_role;

CREATE FUNCTION public.pi_quote_task() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.pi_escrows; price numeric;
BEGIN
 SELECT * INTO e FROM public.pi_escrows WHERE task_id=NEW.id FOR UPDATE;
 IF TG_OP='UPDATE' AND FOUND THEN
  IF e.state<>'quoted' AND (NEW.budget IS DISTINCT FROM OLD.budget OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.poster_id IS DISTINCT FROM OLD.poster_id OR NEW.provider_id IS DISTINCT FROM OLD.provider_id) THEN RAISE EXCEPTION 'funded_task_locked'; END IF;
  UPDATE public.pi_escrows SET provider_id=NEW.provider_id, updated_at=now() WHERE id=e.id;
  IF NEW.status='completed' AND OLD.status='submitted' AND auth.uid()=NEW.poster_id THEN
   UPDATE public.pi_escrows SET poster_accepted_at=now() WHERE id=e.id;
   INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id) VALUES(e.id,'poster_accepted',auth.uid());
  END IF;
  IF NEW.status IN ('cancelled','disputed') AND OLD.status IS DISTINCT FROM NEW.status AND e.state IN ('funding','held') THEN
   UPDATE public.pi_escrows SET state='review_required' WHERE id=e.id;
   INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id) VALUES(e.id,'review_required',auth.uid());
  END IF;
  IF e.state='quoted' AND (NEW.budget IS DISTINCT FROM OLD.budget OR NEW.currency IS DISTINCT FROM OLD.currency) THEN
   price=public.pi_fixed_unit_price(NEW.currency);
   UPDATE public.pi_escrows SET budget=NEW.budget,currency=NEW.currency,unit_price=price,amount=round(NEW.budget/price,2) WHERE id=e.id;
   INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,amount) VALUES(e.id,'quote_updated',auth.uid(),round(NEW.budget/price,2));
  END IF;
  RETURN NEW;
 END IF;
 price=public.pi_fixed_unit_price(NEW.currency);
 INSERT INTO public.pi_escrows(task_id,poster_id,provider_id,task_title,budget,currency,unit_price,amount) VALUES(NEW.id,NEW.poster_id,NEW.provider_id,NEW.title,NEW.budget,NEW.currency,price,round(NEW.budget/price,2)) RETURNING * INTO e;
 INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,amount) VALUES(e.id,'quoted',NEW.poster_id,e.amount);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pi_quote_task() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pi_task_quote AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.pi_quote_task();

INSERT INTO public.pi_escrows(task_id,poster_id,provider_id,task_title,budget,currency,unit_price,amount)
 SELECT id,poster_id,provider_id,title,budget,currency,public.pi_fixed_unit_price(currency),round(budget/public.pi_fixed_unit_price(currency),2) FROM public.tasks;
INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,amount) SELECT id,'quote_imported_no_funds',poster_id,amount FROM public.pi_escrows;

CREATE FUNCTION public.pi_escrow_begin(_task_id uuid,_payer_id uuid,_payment_id text,_pi_uid text,_amount numeric) RETURNS public.pi_escrow_payments LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.pi_escrows; r public.pi_escrow_payments; t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_not_found'; END IF;
 SELECT * INTO e FROM public.pi_escrows WHERE task_id=_task_id FOR UPDATE;
 IF e.id IS NULL THEN RAISE EXCEPTION 'task_not_found'; END IF;
 IF t.poster_id<>_payer_id OR NOT public.is_active_user(_payer_id) THEN RAISE EXCEPTION 'not_poster'; END IF;
 IF t.status NOT IN ('open','in_progress','submitted') THEN RAISE EXCEPTION 'task_not_payable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pi_identities WHERE user_id=_payer_id AND pi_uid=_pi_uid) THEN RAISE EXCEPTION 'identity_mismatch'; END IF;
 IF _amount IS NULL OR _amount<>e.amount OR _amount<0.01 OR _amount>99999 THEN RAISE EXCEPTION 'bad_amount'; END IF;
 IF _payment_id IS NULL OR length(_payment_id)<8 OR length(_payment_id)>120 THEN RAISE EXCEPTION 'bad_payment_id'; END IF;
 SELECT * INTO r FROM public.pi_escrow_payments WHERE payment_id=_payment_id;
 IF FOUND THEN
  IF r.escrow_id<>e.id OR r.payer_id<>_payer_id OR r.amount<>_amount OR r.pi_uid<>_pi_uid THEN RAISE EXCEPTION 'payment_exists'; END IF;
  RETURN r;
 END IF;
 IF e.state<>'quoted' THEN RAISE EXCEPTION 'already_paid'; END IF;
 INSERT INTO public.pi_escrow_payments(escrow_id,payment_id,payer_id,pi_uid,amount) VALUES(e.id,_payment_id,_payer_id,_pi_uid,_amount) RETURNING * INTO r;
 UPDATE public.pi_escrows SET state='funding',updated_at=now() WHERE id=e.id;
 INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,payment_id,amount) VALUES(e.id,'funding_started',_payer_id,_payment_id,_amount);
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.pi_escrow_begin(uuid,uuid,text,text,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pi_escrow_begin(uuid,uuid,text,text,numeric) TO service_role;

CREATE FUNCTION public.pi_escrow_settle(_payment_id text,_payer_id uuid,_status text,_txid text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.pi_escrow_payments; e public.pi_escrows;
BEGIN
 SELECT e1.* INTO e FROM public.pi_escrows e1 JOIN public.pi_escrow_payments p ON p.escrow_id=e1.id WHERE p.payment_id=_payment_id FOR UPDATE OF e1;
 IF NOT FOUND THEN RAISE EXCEPTION 'payment_not_found'; END IF;
 SELECT * INTO r FROM public.pi_escrow_payments WHERE payment_id=_payment_id FOR UPDATE;
 IF r.payer_id<>_payer_id THEN RAISE EXCEPTION 'not_payer'; END IF;
 IF r.status='held' AND _status='held' AND r.txid=_txid THEN RETURN; END IF;
 IF r.status<>'pending' OR _status NOT IN ('held','cancelled') OR _status IS NULL THEN RAISE EXCEPTION 'bad_status'; END IF;
 IF _status='held' AND (_txid IS NULL OR length(_txid)<8) THEN RAISE EXCEPTION 'bad_payment_id'; END IF;
 UPDATE public.pi_escrow_payments SET status=_status,txid=CASE WHEN _status='held' THEN _txid ELSE NULL END,verified_at=now() WHERE id=r.id;
 UPDATE public.pi_escrows SET state=CASE WHEN state='review_required' THEN state WHEN _status='held' THEN 'held' ELSE 'quoted' END,updated_at=now() WHERE id=e.id;
 INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,payment_id,amount,txid) VALUES(e.id,_status,_payer_id,_payment_id,r.amount,CASE WHEN _status='held' THEN _txid ELSE NULL END);
END $$;
REVOKE ALL ON FUNCTION public.pi_escrow_settle(text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pi_escrow_settle(text,uuid,text,text) TO service_role;

CREATE FUNCTION public.pi_escrow_request_review(_task_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.pi_escrows;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
 SELECT * INTO e FROM public.pi_escrows WHERE task_id=_task_id FOR UPDATE;
 IF e.id IS NULL THEN RAISE EXCEPTION 'task_not_found'; END IF;
 IF auth.uid()<>e.poster_id AND auth.uid() IS DISTINCT FROM e.provider_id THEN RAISE EXCEPTION 'not_payer'; END IF;
 IF e.state='review_required' THEN RETURN; END IF;
 IF e.state<>'held' THEN RAISE EXCEPTION 'task_not_payable'; END IF;
 UPDATE public.pi_escrows SET state='review_required',updated_at=now() WHERE id=e.id;
 INSERT INTO public.pi_escrow_events(escrow_id,kind,actor_id,amount) VALUES(e.id,'refund_review_requested',auth.uid(),e.amount);
END $$;
REVOKE ALL ON FUNCTION public.pi_escrow_request_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pi_escrow_request_review(uuid) TO authenticated;

CREATE FUNCTION public.pi_preserve_funded_task() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.pi_escrows e JOIN public.pi_escrow_payments p ON p.escrow_id=e.id WHERE e.task_id=OLD.id) OR EXISTS(SELECT 1 FROM public.pi_payments WHERE task_id=OLD.id) THEN RAISE EXCEPTION 'payment_history_protected'; END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.pi_preserve_funded_task() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pi_preserve_task_payment_history BEFORE DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.pi_preserve_funded_task();
CREATE FUNCTION public.pi_events_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'payment_events_immutable'; END $$;
REVOKE ALL ON FUNCTION public.pi_events_immutable() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pi_events_no_changes BEFORE UPDATE OR DELETE ON public.pi_escrow_events FOR EACH ROW EXECUTE FUNCTION public.pi_events_immutable();