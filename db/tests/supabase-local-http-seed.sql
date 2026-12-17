-- Synthetic local Supabase HTTP/RPC fixture only. Never run against production.
-- CUSTOMER_ID is an Auth-created UUID supplied by CI. No real customer data.
\set ON_ERROR_STOP on
INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('a1000000-0000-4000-8000-000000000001','local-http-ci','مطعم اختبار CI','Local CI Restaurant','ILS',true);
INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,is_published) VALUES
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','فرع CI','CI Branch','Asia/Gaza',true);
INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('a3000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001','وجبات','Meals',true);
INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('a4000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000002','وجبة CI','CI Meal',25,true,true);
INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('a3000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','منطقة CI','CI Zone',5,10,true);
