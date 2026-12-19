-- Privilege-boundary and tenant-isolation tests for SECURITY DEFINER RPCs.
-- Focus: create_restaurant and set_restaurant_member (the two Production Security
-- Advisor warnings). Runs only against a disposable PostgreSQL 17 database after
-- the foundation, secure-order and hardening migrations. Never run on production.
-- All test data is synthetic and rolled back at the end.

BEGIN;

-- Synthetic identities and tenants ----------------------------------------------
INSERT INTO auth.users(id,email) VALUES
 ('b0000000-0000-4000-8000-000000000001','definer-owner-a@example.invalid'),
 ('b0000000-0000-4000-8000-000000000002','definer-owner-b@example.invalid'),
 ('b0000000-0000-4000-8000-000000000003','definer-editor-a@example.invalid'),
 ('b0000000-0000-4000-8000-000000000004','definer-outsider@example.invalid');

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('b1000000-0000-4000-8000-000000000001','definer-tenant-a','أ','Definer Tenant A','ILS',true),
 ('b1000000-0000-4000-8000-000000000002','definer-tenant-b','ب','Definer Tenant B','USD',true),
 ('b1000000-0000-4000-8000-000000000003','definer-tenant-draft','ج','Definer Tenant Draft','ILS',false);

INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role) VALUES
 ('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','owner'),
 ('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000003','editor'),
 ('b1000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002','owner'),
 ('b1000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001','owner');

-- RPC signatures cannot accept a caller-supplied user id for create_restaurant.
DO $$
BEGIN
  IF to_regprocedure('public.create_restaurant(text,text,text,text,uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'create_restaurant must not accept a user id argument';
  END IF;
END $$;

-- Outsider: and an unauthenticated caller cannot manage memberships ------------
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000004',true);

DO $$
DECLARE v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','owner');
    RAISE EXCEPTION 'Outsider must not grant itself owner membership';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Outsider set_restaurant_member must fail'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id IN ('b1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002')
  ) THEN
    RAISE EXCEPTION 'Outsider must not read another tenant memberships';
  END IF;

  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id='b1000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'Outsider must not read unpublished tenant restaurant';
  END IF;
END $$;

-- Editor of tenant A cannot manage memberships or grant roles ----------------
SELECT set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000003',true);
DO $$
DECLARE v_rejected boolean;
BEGIN
  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000003','manager');
    RAISE EXCEPTION 'Editor must not promote itself to manager';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Editor self-promotion must fail'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','editor');
    RAISE EXCEPTION 'Editor must not add members';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Editor member creation must fail'; END IF;
END $$;

-- Owner A can manage non-owner members of tenant A only ----------------------
SELECT set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000001',true);
DO $$
DECLARE v_rejected boolean;
BEGIN
  -- Owner A cannot grant the owner role.
  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','owner');
    RAISE EXCEPTION 'Owner must not assign the owner role';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Owner role assignment must fail'; END IF;

  -- Owner A cannot demote or remove an existing owner membership.
  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','manager');
    RAISE EXCEPTION 'Owner must not demote an owner membership';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Owner demotion must fail'; END IF;

  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001',NULL::public.restaurant_role);
    RAISE EXCEPTION 'Owner must not remove an owner membership';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Owner removal must fail'; END IF;

  -- Owner A cannot manage tenant B.
  v_rejected := false;
  BEGIN
    PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000004','editor');
    RAISE EXCEPTION 'Owner A must not manage tenant B memberships';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Cross-tenant membership management must fail'; END IF;

  -- Owner A can add, update and remove a non-owner member in tenant A.
  PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','editor');
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id='b1000000-0000-4000-8000-000000000001'
      AND user_id='b0000000-0000-4000-8000-000000000004' AND role='editor'
  ) THEN RAISE EXCEPTION 'Owner should add editor member'; END IF;

  PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','manager');
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id='b1000000-0000-4000-8000-000000000001'
      AND user_id='b0000000-0000-4000-8000-000000000004' AND role='manager'
  ) THEN RAISE EXCEPTION 'Owner should update member role'; END IF;

  PERFORM public.set_restaurant_member('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004',NULL::public.restaurant_role);
  IF EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id='b1000000-0000-4000-8000-000000000001'
      AND user_id='b0000000-0000-4000-8000-000000000004'
  ) THEN RAISE EXCEPTION 'Owner should remove member'; END IF;

  -- Owner A still sees tenant A memberships only (RLS tenant isolation).
  IF EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id <> 'b1000000-0000-4000-8000-000000000001'
      AND restaurant_id <> 'b1000000-0000-4000-8000-000000000003'
  ) THEN RAISE EXCEPTION 'Owner A must not see tenant B memberships'; END IF;
END $$;

-- Self-service provisioning: create_restaurant derives identity from auth.uid() --
SELECT set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000004',true);
DO $$
DECLARE
  v_id uuid;
  v_rejected boolean;
BEGIN
  v_id := public.create_restaurant('definer-self-service','مطعم جديد','Self Service Restaurant','ILS');
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_memberships
    WHERE restaurant_id=v_id AND user_id=auth.uid() AND role='owner'
  ) THEN RAISE EXCEPTION 'create_restaurant must create owner membership for auth.uid()'; END IF;
  IF (SELECT is_published FROM public.restaurants WHERE id=v_id) THEN
    RAISE EXCEPTION 'create_restaurant must create an unpublished restaurant';
  END IF;
  IF (SELECT count(*) FROM public.restaurant_memberships WHERE restaurant_id=v_id) <> 1 THEN
    RAISE EXCEPTION 'create_restaurant must create exactly one owner membership';
  END IF;

  -- New owner cannot use direct table writes to bypass the RPC.
  v_rejected := false;
  BEGIN
    INSERT INTO public.restaurants(slug,name_ar,name_en,currency_code)
    VALUES('definer-direct-insert','x','Direct Insert','ILS');
    RAISE EXCEPTION 'authenticated must not insert restaurants directly';
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Direct restaurant insert must be denied'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.restaurant_memberships(restaurant_id,user_id,role)
    VALUES(v_id,'b0000000-0000-4000-8000-000000000001','owner');
    RAISE EXCEPTION 'authenticated must not insert memberships directly';
  EXCEPTION WHEN insufficient_privilege THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Direct membership insert must be denied'; END IF;

  -- The newly created owner still cannot read another tenant's unpublished tenant.
  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id='b1000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'New owner must not read another tenant unpublished restaurant';
  END IF;
END $$;

-- A signed-in role without a subject (no auth.uid()) cannot create restaurants.
SELECT set_config('request.jwt.claim.sub','',true);
DO $$
DECLARE v_rejected boolean := false;
BEGIN
  BEGIN
    PERFORM public.create_restaurant('definer-no-subject','بدون مستخدم','No Subject','ILS');
    RAISE EXCEPTION 'create_restaurant must require auth.uid()';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'Missing auth subject must be rejected'; END IF;
END $$;

-- Anonymous role cannot read unpublished restaurants or memberships ------------
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.restaurants WHERE NOT is_published) THEN
    RAISE EXCEPTION 'anon must not read unpublished restaurants';
  END IF;

  BEGIN
    PERFORM 1 FROM public.restaurant_memberships LIMIT 1;
    RAISE EXCEPTION 'anon must not read restaurant_memberships';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

ROLLBACK;
SELECT 'definer RPC privilege boundary and tenant isolation checks passed' AS result;
