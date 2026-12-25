# DAWQLY — تقرير الحالة الهندسية والأمنية بعد PR #147

**تاريخ الفحص:** 25 ديسمبر 2026  
**المستودع:** ppomp179-ui/dawqly-marketplace-foundation  
**الفرع الأساسي:** main  
**آخر Commit تغييرات التطبيق والأمن:** 1398ff471c517283fbedb5ebbe9af4a0afd6cc28 (PR #147).  
**تغييرات لاحقة:** PRs #148 و#149 توثيقية فقط ولا تغيّر سلوك التطبيق.  
**قرار الإطلاق:** غير جاهز للإطلاق العام أو استقبال طلبات إنتاجية.

## 1. الخلاصة التنفيذية

تمت متابعة البناء حتى PR #147 ودمج إصلاحين فعليين في سياسة CSP: عرض صور الكتالوج من Supabase Storage، وتحميل Cloudflare Turnstile. اجتاز آخر Commit على main CI وCloudflare dry-run. كما أُجريت مراجعة مباشرة للبيئتين المستضافتين Staging وProduction، بما يشمل عدّ البيانات وتغطية RLS والصلاحيات الفعلية وتحذيرات SECURITY DEFINER.

**المثبت بالأدلة:**

- PRs #144 و#145 و#146 و#147 و#148 و#149 مدمجة في main؛ PRs #148 و#149 توثيقيتان فقط.
- Main CI بعد التغيير البرمجي في PR #147 [51801438615](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438615) نجح بالكامل، وCloudflare dry-run [51801438602](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438602) نجح.
- Main CI بعد PR #149 [51803164258](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51803164258) نجح: 53 ملف اختبار و394 اختباراً، دون إخفاقات.
- تدقيق 517 حزمة لم يجد ثغرات معلنة.
- نجح TypeScript وESLint وPrettier و53 ملف اختبار / 394 اختبار Vitest.
- نجح Worker smoke: ثمانية مسارات SSR، و17 مرجعاً للأصول، وستة ملفات PWA/static، واختبار 404 وترويسات الأمان.
- نجح Chromium على Worker الناتج، بما في ذلك انتظار hydration، وتفاعلات Demo، وتدقيق أسماء الأزرار والروابط والوجهات الداخلية.
- نجح Cloudflare Workers dry-run؛ لم يحدث نشر فعلي.
- تم إصلاح CSP للسماح بأصل Supabase الموثوق في img-src، ومصدر Turnstile الرسمي في script-src وframe-src، مع إبقاء unsafe-eval غير مسموح في الإنتاج.
- نجح اختبار مراجعة 20 دالة SECURITY DEFINER على Staging داخل معاملة انتهت بـROLLBACK.
- لم تُجر أي تغييرات DDL أو بيانات أو ACL على Production.

**الحكم:** المنصة لديها أساس برمجي واختبارات جيدة، لكن لم تتحول بعد إلى خدمة حية. لا توجد هويات Auth مستضافة أو مطاعم أو قوائم أو طلبات حقيقية، ولم يُنشر DAWQLY Worker. إصلاح CSP يزيل حواجز المتصفح المحددة لكنه لا يعوّض قبول Staging أو معالجة Production.

## 2. أحدث تغييرات GitHub

| PR   | التغيير                                                                                 | الحالة |
| ---- | --------------------------------------------------------------------------------------- | ------ |
| #140 | إصلاح stylesheet href فارغ في SSR، اختبار رجوعي، وتحديث إجراءات CI المتوافقة مع Node 24 | مدمج   |
| #141 | إضافة Chromium smoke ضد Worker الناتج واختبار المسارات والسلة والتخصيص والتنقل          | مدمج   |
| #142 | اختبار الحساب عند تعطيل Auth، البحث العربي، المحافظات، وروابط التذييل                   | مدمج   |
| #143 | تدقيق الروابط والأزرار الظاهرة في المسارات الثمانية                                     | مدمج   |
| #144 | علامة hydration readiness لمنع تفاعل Chromium قبل جاهزية React، وتحديث وثائق التسليم    | مدمج   |
| #145 | إضافة تقرير ACL آمن للقراءة فقط وتشغيله في PostgreSQL مؤقت ضمن CI                       | مدمج   |
| #146 | تحديث README والـroadmap إلى أحدث main بعد PR #145                                      | مدمج   |
| #147 | إصلاح CSP لصور Supabase Storage ومصدر Cloudflare Turnstile                              | مدمج   |

### آخر CI وartifact

- CI بعد PR #147: [51801438615](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438615) — Success.
- Cloudflare dry-run: [51801438602](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51801438602) — Success.
- Main CI بعد PR #149: [51803164258](https://github.com/ppomp179-ui/dawqly-marketplace-foundation/actions/runs/51803164258) — Success، وتضمن بناء Worker وحفظ artifact مؤقت.
- يتم الاحتفاظ بحزمة `dawqly-cloudflare-preview-bundle` كـartifact مؤقت في GitHub Actions، وتنتهي صلاحيتها بعد يوم واحد تقريباً. لا نثبت معرفاً ثابتاً لها في هذا التقرير لأن كل تشغيل رئيسي يولّد artifact جديداً.
- Cloudflare Preview deployment ظل متخطياً بسبب بوابة النشر غير المفعلة.

حزمة CI artifact ليست موقعاً منشوراً على workers.dev أو نطاق عام؛ لم يتم نشر DAWQLY Worker حتى الآن.

### إصلاح CSP بعد PR #147

- كانت صور الكتالوج العامة تُبنى على أصل Supabase Storage، لكن CSP لم تكن تسمح بذلك الأصل في img-src؛ لذلك كان المتصفح سيحجب الصور عند الانتقال إلى كتالوج مستضاف يحتوي صوراً فعلية.
- كان Turnstile يُحمّل من challenges.cloudflare.com، بينما script-src وframe-src لا تسمحان بذلك؛ لذلك كان Guest Checkout سيفشل في تحميل التحقق حتى عند تهيئة مفاتيحه.
- PR #147 يضيف أصل Supabase الموثوق والمتحقق منه إلى img-src فقط. لا يُسمح بمضيف عشوائي أو مسار أو query، وHTTP loopback مقصور على التطوير.
- يضيف challenges.cloudflare.com إلى script-src وframe-src وفق متطلبات Cloudflare الرسمية. لا يضيف unsafe-eval إلى الإنتاج ولا يوسّع connect-src لميزة pre-clearance غير المفعّلة.
- اختبارات CSP تغطي الأصل الموثوق، ورفض المضيف غير الآمن، واستخدام loopback في التطوير فقط، ومتطلبات Turnstile. اجتاز CI 53 ملف اختبار و394 اختباراً.
- لم يُختبر تحميل صورة فعلية من حساب مطعم حي أو تحدي Turnstile ضد sitekey حقيقي، لأن Staging لا يحتوي حسابات مطاعم ولا بيانات أو إعدادات Guest Checkout مستضافة مكتملة.

## 3. فحوص الواجهة والمتصفح

يشغل CI حزمة Worker الناتجة من .output/server/index.mjs في Runner محلي، ويستخدم Chromium headless. بناء CI يفرض وضع Demo مع تعطيل Auth وcheckout وguest checkout والتحويل اليدوي وإضافة المطاعم وتشغيل الطلبات.

السيناريوهات الناجحة تشمل:

1. فتح المسارات الثمانية الأساسية.
2. 404 واستعادة رابط العودة للرئيسية.
3. تخصيص الوجبة وحفظ خيارها في السلة المحلية.
4. زيادة الكمية وخفضها وحذف الوجبة.
5. فلترة المطاعم حسب الفئة.
6. فتح نافذة الحساب وإظهار سبب تعطيل Auth في Demo.
7. البحث العربي وتحديث URL.
8. اختيار المحافظة وحفظها وتصفية المطاعم حسب النطاق.
9. التنقل من رابط «للمطاعم» إلى قسم الشركاء.
10. قائمة الهاتف وإغلاقها بـEscape واستعادة التركيز.
11. التحويل بين RTL وLTR.
12. إبقاء سجل الطلبات ولوحة المطعم ولوحة الإدارة مغلقة عندما تكون الخدمات أو الصلاحيات غير متاحة.

كما يفحص الاختبار جميع الروابط والأزرار الظاهرة على المسارات الثمانية: الاسم القابل للوصول، وجهة الرابط، واستجابة HTTP 200 للروابط الداخلية.

**حدود مهمة:** هذه اختبارات Demo للعميل، ولا تعادل قبول Auth مستضاف أو CRUD حقيقي بحسابات مطاعم أو تجربة طلب حي. الاختبار لا يثبت أن كل إجراءات لوحات المطعم والإدارة تعمل ضد Supabase المستضاف.

## 4. DAWQLY-Staging — فحص مباشر في 25 ديسمبر

- Project ref: mpgutfjcfuaudzddkuhw.
- الحالة: ACTIVE_HEALTHY، PostgreSQL 17.12.
- سجل الترحيلات: 32 إدخالاً؛ أحدثها 20261224160930 expand_gaza_service_areas.
- الجداول العامة: 22.
- RLS: مفعّل على 22 من 22، ولا يوجد جدول عام بلا RLS.
- بيانات العملات المرجعية: 14 صفاً.
- Auth users: صفر.
- المطاعم، الملفات الشخصية، الأدوار، العضويات، الفروع، الأقسام، الوجبات، المكونات، الخيارات، ساعات العمل، مناطق التوصيل، الطلبات، بنود الطلب، وسائل الدفع وطلبات التحويل: صفر صفوف.
- Storage objects: صفر.
- لا توجد بيانات تجار أو عملاء فعلية في Staging.

### فحص الصلاحيات

ملف db/tests/production-acl-preflight-readonly.sql شُغّل على Staging وProduction داخل BEGIN TRANSACTION READ ONLY وينتهي بـROLLBACK.

على Staging:

- لم تُظهر الصلاحيات الفعلية لأي من anon أو authenticated امتيازات TRUNCATE أو REFERENCES أو TRIGGER أو MAINTAIN على الجداول العامة الحالية.
- توجد default ACL entries واسعة مرتبطة بدور Supabase-managed باسم supabase_admin للـpublic objects المستقبلية. هذه صلاحيات افتراضية لإنشاء كائنات جديدة وليست دليلاً على امتيازات فعالة مماثلة على الجداول الحالية؛ لكنها تستحق مراجعة محكومة قبل أن تنشأ كائنات جديدة بهذا المالك.
- لم تُغيّر أي صلاحية خلال هذا الفحص.

### SECURITY DEFINER

- Supabase Advisor يعرض 11 تحذيراً لدوال SECURITY DEFINER قابلة للاستدعاء بواسطة authenticated.
- شُغّل db/tests/security-definer-rpc-review.sql مباشرة على Staging في 25 ديسمبر.
- النتيجة: SECURITY DEFINER function-by-function review checks passed.
- الاختبار يراجع 20 دالة، search_path، المالك، غياب صلاحيات anon/PUBLIC، قائمة الاستدعاء المسموح بها، الهوية المفقودة، جلسات Anonymous Auth، أدوار admin/owner/manager/editor وحدود عزل مطعمين.
- ينتهي الاختبار بـROLLBACK ولم يترك حسابات أو مطاعم أو طلبات تجريبية.
- نجاح اختبار SQL لا يلغي تحذيرات Advisor؛ ما زال يلزم human sign-off موثق لكل دالة ومدى قبول المخاطر.

## 5. DAWQLY-Production — فحص مباشر في 25 ديسمبر

- Project ref: ryilcsjaeykbtkcdmncr.
- الحالة: ACTIVE_HEALTHY، PostgreSQL 17.12.
- سجل الترحيلات: إدخالان فقط.
- الجداول العامة: 16.
- RLS: مفعّل على 16 من 16.
- بيانات العملات المرجعية: 14 صفاً.
- Auth users، المطاعم، العضويات، الفروع، القوائم، الطلبات وStorage objects: صفر.
- لا يوجد orders/order_items schema الحديث، ولا branches.service_area، ولا جداول الدفع أو حاوية إثباتات التحويل، ولا bucket صور الكتالوج.

### مانع الإطلاق الأمني: صلاحيات الجداول الحالية

الفحص المباشر باستخدام has_table_privilege وpg_catalog أكد:

- anon يملك TRUNCATE وREFERENCES وTRIGGER وMAINTAIN على كل واحد من الجداول العامة الـ16.
- authenticated يملك الامتيازات الأربعة نفسها على الجداول العامة الـ16.
- هذا يساوي 64 امتيازاً بنيوياً لكل دور، و128 امتيازاً إجمالياً.
- RLS لا تمنع TRUNCATE.

كما أظهر preflight default ACL entries واسعة مرتبطة بكل من postgres وsupabase_admin للكائنات العامة المستقبلية.

هذه النتائج تمنع إطلاق Production. وجود RLS على جميع الجداول لا يكفي مع هذه المنح. ملف least-privilege ACL migration موجود في المستودع، لكنه ليس مبرراً لتطبيقه منفرداً على Production. المطلوب مصالحة كاملة بين تاريخ الترحيلات ومخطط الجداول والوظائف والصلاحيات الافتراضية، مع backup/restore وrollback plan وموافقة مالك قبل أي DDL.

Production Advisor يعرض تحذيرين إضافيين لدالتي create_restaurant وset_restaurant_member.

**لم يتم تغيير Production**: لا DDL، لا REVOKE/GRANT، لا بيانات، لا Auth، لا إعدادات ولا feature flags.

## 6. ملف فحص Production الآمن

أضيف db/tests/production-acl-preflight-readonly.sql. الملف:

- يبدأ بمعاملة READ ONLY.
- يطبع عدد الجداول العامة وتغطية RLS.
- يحدد الصلاحيات البنيوية الفعلية لدوري anon وauthenticated.
- يسرد دوال SECURITY DEFINER وصلاحيات EXECUTE.
- يسرد default ACL entries في public وdawqly_private.
- ينتهي بـROLLBACK.
- لا ينفذ GRANT أو REVOKE أو ALTER أو DROP أو تغييرات بيانات.
- أُضيف تشغيل الملف إلى secure-checkout-staging.yml على قاعدة PostgreSQL مؤقتة بعد تطبيق كامل سلسلة المخطط وقبل rollback النهائي؛ CI على PR #145 يتحقق من قابلية إعادة تشغيله في بيئة معزولة.

يمكن إعادة استخدامه في مراجعة قبل أي خطة تغيير، لكنه تقرير تشخيصي وليس migration تصحيحياً.

## 7. Cloudflare والنشر

- فُحص Cloudflare account مباشرة.
- قائمة Workers تحتوي Worker واحداً فقط باسم bybit-bridge، وهو غير تابع لذوقلي ولم يتم تعديله.
- لا يوجد dawqly-marketplace-preview أو DAWQLY Worker أو Pages project أو custom domain.
- CI أنتج artifact صالحاً للاحتفاظ المؤقت، وWrangler dry-run نجح، لكن النشر لم يحدث.
- Preview workflow يتطلب GitHub Actions secret باسم CLOUDFLARE_API_TOKEN ومتغيراً باسم CLOUDFLARE_ACCOUNT_ID، إضافة إلى موافقة يدوية workflow_dispatch أو ضبط DAWQLY_CLOUDFLARE_PREVIEW_DEPLOY_ENABLED=true.
- تشغيل Cloudflare token-verify من الاتصال الحالي أعاد HTTP 401؛ لم يُنشأ أي token.
- لم أتمكن من فحص أسماء أو قيم GitHub Actions Secrets عبر موصل القراءة الحالي؛ لذلك وجود السر من عدمه غير مؤكد.
- المستودع ما زال Public عند آخر تحقق. يجب حسم الخصوصية قبل إضافة بيانات تجار أو أسرار أو إتاحة Preview عام.

## 8. العمل المتبقي بالترتيب

### P0 — حماية البيانات وبوابات الإصدار

- [ ] حسم تحويل GitHub repo إلى Private قبل إضافة بيانات مطاعم حقيقية.
- [ ] توثيق human sign-off لتحذيرات SECURITY DEFINER الإحدى عشرة في Staging والتحذيرين في Production.
- [ ] مراجعة default ACL entries الخاصة بـsupabase_admin على Staging وProduction، والتأكد من مالك الكائنات المستقبلية.
- [ ] مصالحة كاملة للـ16 جدولاً القديمة وصلاحيات Production؛ لا تطبق ACL migration وحدها.
- [ ] اعتماد خطة backup/restore وrollback ونافذة تغيير وموافقة المالك.

### P1 — قبول Staging بحسابات اختبار مستضافة

- [ ] توفير هويات Staging منفصلة customer وowner وmanager وeditor وplatform-admin.
- [ ] اختبار signup/login/email confirmation/session refresh/logout على Supabase Auth المستضاف.
- [ ] إضافة بيانات مطعم اختبار اصطناعية مع فرعين، فئات، وجبات، مكونات، خيارات، ساعات ومناطق توصيل.
- [ ] اختبار عزل tenants على القراءة والكتابة والصور وRPC.
- [ ] اختبار رفع واستبدال وحذف الصور من حساب مطعم فعلي.

### P2 — قبول الطلبات

- [ ] رحلة Delivery كاملة من العميل إلى المطعم وسجل العميل.
- [ ] رحلة Dine-in مستقلة لا تتضمن عنواناً أو منطقة أو رسوم توصيل.
- [ ] اختبار تعديل السعر والتوفر والتزامن وidempotency.
- [ ] اختبار انتقالات الطلب وصلاحيات المحرر والمدير والمالك.
- [ ] اختبار التحويل البنكي اليدوي بمطابقة مرجع المبلغ والعملة على كشف الحساب، لا اعتماد لقطة الشاشة وحدها.

### P3 — Demo Preview

- [ ] إعداد least-privilege Cloudflare API token في GitHub Actions Secrets من لوحة المالك.
- [ ] تسجيل Account ID في Variables.
- [ ] تشغيل Preview عبر workflow_dispatch مع deploy_preview=true بعد التأكد من Demo flags.
- [ ] اختبار HTTPS والمسارات وPWA والأصول وسجلات Worker والrollback.

### P4 — Production

- [ ] خطة migration chain كاملة من baseline الحالي، لا مجموعة migrations منتقاة.
- [ ] إثبات backup/restore على بيئة مطابقة.
- [ ] اختبار ACL/RLS/RPC/Auth/Storage بعد تطبيق الخطة على Staging أولاً.
- [ ] موافقة المالك قبل تغيير Production أو فتح أي live feature flag.

### P5 — الميزات المستقبلية

- [ ] 3D/AR menu viewer.
- [ ] AI phone/WhatsApp call center مع human handoff.
- [ ] بوابة دفع إلكترونية، courier dispatch/tracking، table QR/session، subscriptions وnotifications.
- [ ] إطلاق Pilot صغير بعد إغلاق البوابات السابقة.

## 9. الحكم النهائي

DAWQLY لديه الآن اختبار بناء وChromium قوي يغطي الصفحات الأساسية وروابطها وأسماء أزرارها، مع أساس طلبات وكتالوج وإدارة مطاعم في الشيفرة. لكن لا توجد بعد هويات أو بيانات مطاعم مستضافة، ولا طلبات حية مقبولة، ولا Worker منشور.

أهم مانع ليس واجهة المستخدم؛ بل Production ACL الحالي وسلامة نشر Preview وقبول Staging الحقيقي. الخطوة الصحيحة هي إغلاق P0 ثم P1/P2 قبل نشر نسخة Preview تجريبية أو إدخال بيانات مطاعم حقيقية.
