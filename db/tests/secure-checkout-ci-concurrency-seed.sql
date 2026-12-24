-- Seed one synthetic customer/restaurant/menu solely for parallel checkout testing.
-- Runs in the disposable CI PostgreSQL container, not production.
INSERT INTO auth.users(id,email) VALUES
 ('91000000-0000-4000-8000-000000000001','ci-concurrency-customer@example.invalid');

INSERT INTO public.restaurants(id,slug,name_ar,name_en,currency_code,is_published) VALUES
 ('92000000-0000-4000-8000-000000000001','ci-concurrency-tenant','مطعم التزامن','Concurrency Restaurant','ILS',false);

INSERT INTO public.branches(id,restaurant_id,name_ar,name_en,timezone,service_area,is_published) VALUES
 ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','فرع التزامن','Concurrency Branch','Asia/Gaza','gaza',true);

INSERT INTO public.categories(id,restaurant_id,name_ar,name_en,is_published) VALUES
 ('94000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','وجبات','Meals',true);

INSERT INTO public.menu_items(id,restaurant_id,category_id,name_ar,name_en,price,is_available,is_published) VALUES
 ('95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000001','وجبة التزامن','Concurrency Meal',25,true,true);

INSERT INTO public.delivery_zones(id,restaurant_id,branch_id,name_ar,name_en,delivery_fee,minimum_order,is_published) VALUES
 ('96000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','منطقة التزامن','Concurrency Zone',5,10,true);

-- Publication happens only after every required child record exists.
UPDATE public.restaurants
SET is_published = true
WHERE id = '92000000-0000-4000-8000-000000000001';
