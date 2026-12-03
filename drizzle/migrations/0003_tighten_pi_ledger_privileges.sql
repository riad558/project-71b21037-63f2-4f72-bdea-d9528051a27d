REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.pi_identities, public.pi_escrows, public.pi_escrow_payments, public.pi_escrow_events FROM anon, authenticated;
REVOKE ALL ON public.pi_identities, public.pi_escrows, public.pi_escrow_payments, public.pi_escrow_events FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.pi_escrow_events FROM service_role;