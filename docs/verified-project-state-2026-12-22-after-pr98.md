# DAWQLY — تقرير التحقق الهندسي بعد PR #98

**تاريخ التحقق:** 22 ديسمبر 2026  
**المستودع:** ppomp179-ui/dawqly-marketplace-foundation  
**main HEAD (latest code update):** 91abc3c3557e623bd8d6cbc5c1e18ff18b3ebc6a  
**Staging:** DAWQLY-Staging / mpgutfjcfuaudzddkuhw  
**Production:** DAWQLY-Production / ryilcsjaeykbtkcdmncr

## الحكم التنفيذي

المشروع لديه أساس سوق متعدد المطاعم، وقاعدة بيانات معزولة عبر RLS، ومسارات طلب Delivery/Dine-in، وإدارة للمطاعم ومسؤولي المنصة، وصور للكتالوج، وحدود للطلبات، واختبارات أمنية ودمج ناجحة. PR #98 حل تحذير أداء RLS init-plan، وتم تطبيق الهجرة واختبارها على Staging.

**المشروع غير جاهز للنشر العام أو لقبول طلبات عملاء حقيقية.** لا توجد هويات Auth أو مطاعم أو بيانات منيو في Staging، ولم تكتمل اختبارات المتصفح الحقيقية لكل دور، ولا يوجد نشر DAWQLY مؤكد على Cloudflare أو Vercel. إصلاح PR #101 يخص تحقق الهاتف في الواجهة فقط ولا يغيّر قاعدة البيانات أو يفعّل Live Checkout.

## 1. GitHub وحالة المستودع

الـPRs المدمجة ذات الصلة: #89 و#90 و#92 و#94 و#95 و#96 و#98 و#101.

- #89: مراجعة دوال SECURITY DEFINER واختبارات ACL/authorization.
- #90: تحديد معدل تقديم الطلبات لكل حساب.
- #92: صور أغلفة المطاعم والأصناف مع Storage RLS وعزل المستأجر.
- #94: تحديث jsdom وحل مشكلة تبعية parse5 الأمنية.
- #95: إدارة مستخدمي المنصة وأدوار مسؤولي المنصة مع سجل تدقيق.
- #96: لوحة المؤشرات التشغيلية التجميعية لمسؤولي المنصة.
- #98: تحسين RLS init plan لسياسة سجل الأدوار، مع Regression وRollback واختبارات CI.
- #101: إصلاح تحقق رقم الهاتف في نموذج الطلب ليدعم المسافات في الأرقام الدولية، مع اختبار انحدار للواجهة.

يحتوي المستودع على 26 ملف Migration مرتبًا. يحتوي Staging على 27 إدخالًا في ledger بسبب تقسيم تاريخي محفوظ لترحيل تخصيص المكونات. لم يتم تعديل سجلات Migration يدويًا.

## 2. فحوص CI بعد PR #98

على commit PR #98 النهائي 1838299436eef2ef0d2d9fd0c9db7498284597c3:

- CI العام: نجاح.
- PostgreSQL disposable: نجاح سلسلة التطبيق والاختبارات والتراجع الكامل.
- Supabase local Auth/PostgREST: نجاح تشغيل البيئة المحلية من الصفر والاختبارات الكاملة.

بعد الدمج إلى main:

- Main CI بعد PR #101، run 51165957712: نجاح.
- Cloudflare Worker compatibility dry run بعد PR #101، run 51165957811: نجاح دون نشر.
- Main local Supabase/Auth/PostgREST run 51162096787: المحاولة الأولى فشلت مؤقتًا لأن المنفذ 56432 كان مستخدمًا على runner أثناء بدء Docker. تمت إعادة المحاولة على نفس التشغيل واكتملت جميع خطواته بنجاح، بما فيها migration ledger وACL/RLS وAuth/JWT وPostgREST وStorage وDelivery/Dine-in والتزامن والتنظيف.

## 3. فحص DAWQLY-Staging

المشروع ACTIVE_HEALTHY على PostgreSQL 17.12 في eu-west-1.

### Migration ledger

آخر إدخال مستضاف:

- الاسم: optimize_platform_role_audit_rls
- النسخة المسجلة: 20261222202920
- ملف المستودع: db/migrations/20261222140000_optimize_platform_role_audit_rls.sql

المجموع: 27 إدخالًا مستضافًا.

### RLS والجداول والبيانات

- جداول التطبيق العامة: 20.
- جداول RLS المفعّل: 20/20.
- جداول عامة بلا RLS: صفر.
- Auth users: صفر.
- Restaurants: صفر.
- Restaurant memberships: صفر.
- Orders: صفر.
- Order items: صفر.
- Platform role audit rows: صفر.
- Storage objects في dawqly-public-catalog: صفر.

Bucket الصور العامة مضبوط على JPEG/PNG/WebP/AVIF وحد 5 MiB، لكنه فارغ. الصور العامة ليست مخزنًا للمستندات أو المعلومات الحساسة.

### مراجعة Advisor

- الفحص الحرج: صفر Issues حرجة.
- تحذير RLS init-plan السابق لم يعد ظاهرًا.
- بقيت 11 ملاحظة authenticated-callable SECURITY DEFINER لدوال RPC. هذه الملاحظات لم تُخفَ؛ يجب الحفاظ على مراجعة كل دالة، ورفض anon، والتحقق من دور/مستأجر المستدعي داخل الدالة.
- فحص المعلومات يعرض 16 unused-index notices. لا تحذف هذه الفهارس ما دامت قاعدة Staging خالية من حمل واقعي؛ راجعها بعد تجميع workload حقيقي.

### إثبات PR #98

اختبار db/tests/platform-role-audit-rls-performance.sql نجح مباشرة على Staging. تعريف السياسة المخزن يستخدم (SELECT auth.jwt()) مع إبقاء (SELECT dawqly_private.is_platform_admin()). كما تم اختبار forward migration والـrollback داخل معاملة واحدة قبل التطبيق الدائم. الترحيل الدائم طُبق بعد الدمج، ثم نجح اختبار regression بعد التطبيق.

## 4. Production isolation

DAWQLY-Production ما زال ACTIVE_HEALTHY وبسجل Migration الأصلي ذي الإدخالين فقط:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

لا يوجد مخطط الطلبات أو بيانات مطاعم/عملاء في Production. لم يتم تشغيل أي Migration أو DDL أو seed أو grant أو تغيير Auth/feature flag في هذه البيئة. NEXORA لم يتم تعديله.

## 5. النشر والاستضافة

- Cloudflare لا يحتوي Worker أو Pages project لذوقلي؛ يوجد Worker واحد غير متعلق بالمشروع باسم bybit-bridge.
- Vercel لا يحتوي مشروعًا مربوطًا بمستودع DAWQLY.
- Lovable متزامن مع main لكنه غير منشور وحالته تحتاج انتباه بسبب نفاد الرصيد.
- Preview workflow ما زال محميًا ويحتاج credentials في GitHub secure settings وموافقة صريحة. الـdry-run لا يعني أن الموقع منشور.

لا توجد حاليًا URL عامة موثقة للتطبيق.

## 6. تقييم ميزات المنتج

- دليل المطاعم والبحث: موجود في الكود؛ Demo افتراضي والكتالوج الحقيقي فارغ.
- تخصيص الأصناف والمكونات والإضافات: موجود في الكود؛ لا توجد بيانات مطاعم حقيقية.
- حسابات العميل والعنوان المحفوظ: موجودة وراء إعدادات تشغيل؛ لا توجد هويات Staging لاختبارها.
- سلة وDelivery/Dine-in checkout: الواجهة وRPCs الخادمية موجودة؛ SQL/CI مجتاز لكن قبول المتصفح الحقيقي غير مكتمل.
- مساحة المطعم وإدارة الطلبات: موجودة؛ لا يوجد مطعم أو أعضاء لاختبارها.
- إدارة المنصة والمستخدمين: موجودة؛ تحتاج bootstrap أول مسؤول واختبار متصفح.
- رفع صور الكتالوج: الكود والهجرة والـbucket موجودة في Staging؛ لا يوجد رفع مصادق من مستخدم فعلي.
- PWA: shell وoffline fallback فقط؛ لا يوجد offline ordering أو synchronization.
- AI/هاتف/WhatsApp: غير منفذ تشغيليًا.
- 3D/AR: غير منفذ.
- الدفع والاشتراكات والإشعارات: غير منفذ تشغيليًا.
- السائق وتتبع GPS: غير منفذ.
- QR والجلسات والطاولات: غير منفذ.
- Android/iOS native: غير منشور.

## 7. بوابات الإطلاق المتبقية

1. مالك المشروع يحدد حسابًا دائمًا لمسؤول المنصة ويقوم بعملية bootstrap الآمنة على Staging.
2. إنشاء هويات منفصلة على Staging لمسؤول المنصة وOwner وManager وEditor وCustomer وNon-member.
3. اختبار JWT/PostgREST/RLS لكل دور، ثم رفع واستبدال وحذف الصور مع اختبارات cross-tenant.
4. إدخال مطعم تجريبي واحد بموافقة صاحبه، بما يشمل فرعًا وساعات عمل ومناطق توصيل وقائمة أصناف وأسعار ومكونات وإضافات وصورًا.
5. اختبار رحلة Delivery وDine-in كاملة على Android واتصال ضعيف، بما فيها السعر الخادمي وidempotency والطلبات المتزامنة وحد المعدل وانتقالات الحالة.
6. تكوين Cloudflare API token وaccount ID عبر GitHub secure settings ثم نشر Preview يدويًا بعد موافقة صريحة والتحقق من URL وHTTPS والسجلات والرجوع.
7. مراجعة ACL التاريخية في Production، وإعداد backup/restore rehearsal وخطة ترحيل مستقلة قبل طلب الموافقة على أي تغيير Production.
8. تحديد مراحل مستقلة لاحقًا لميزات AI/WhatsApp/الهاتف و3D/AR والدفع والإشعارات والسائق وQR والتطبيقات الأصلية.

## 8. حدود التحقق

تم فحص GitHub API وActions وسجلات PR وSupabase Staging/Production عبر أدوات الإدارة وقاعدة البيانات، إضافة إلى جرد Cloudflare وVercel وLovable. اجتازت الاختبارات البرمجية وسلاسل SQL المحلية. لم يتم تنفيذ رحلة متصفح حقيقية بهويات Auth منفصلة، ولم يتم نشر الموقع للعامة، ولم يتم استيراد بيانات مطاعم.

**قرار الإصدار:** استمر في التطوير على Staging. لا تفتح Live Checkout ولا تعلن الإطلاق العام قبل استكمال كل بوابات Auth/Browser/Restaurant/Cloudflare/Production المذكورة أعلاه.
