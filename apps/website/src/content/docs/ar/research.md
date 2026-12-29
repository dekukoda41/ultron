---
title: ملاحظات هندسية
description: المصادر والمقارنات والمقايضات وراء قرارات ULTRON في البنية المعمارية وCI/CD والتغليف والموقع الإلكتروني.
---

يوثّق هذا المستند الممارسات الخارجية وملاحظات المشروع التي وجّهت قرارات ULTRON في البنية المعمارية وCI/CD والتغليف والموقع الإلكتروني (ديسمبر 2026).

## الإرشادات الرسمية

- [Tauri v2 — خط أنابيب GitHub Actions](https://v2.tauri.app/distribute/pipelines/github/): تعدّ بناءات المصفوفة حسب نظام التشغيل ضرورية لأن الحزم الأصلية لا يمكن تصريفها لمنصة أخرى (cross-compiled)؛ ويوصي بـ `tauri-action` والتخزين المؤقت لـ Node/npm والتخزين المؤقت لـ Rust واعتماديات نظام Linux. يستخدم ULTRON أداة Tauri CLI الرسمية ومصفوفة GitHub Actions قابلة لإعادة الاستخدام بحيث يخدم بناء المنصة نفسه كلاً من CI والإصدار.
- [Tauri v2 — الموارد](https://v2.tauri.app/develop/resources/) و[ملفات الإعدادات](https://v2.tauri.app/develop/configuration-files/): يحافظ `bundle.resources` بصيغة الخريطة على مسارات الوجهة ضمن مجلد موارد المنصة، وتُدمج ملفات إعدادات المنصة في `tauri.conf.json`. يستخدم ULTRON ملف `tauri.<platform>.conf.json` لوضع مكتبة PDFium المثبّتة في مجلد موارد Linux، ومجلد الملف التنفيذي في Windows، و`Contents/Resources` في macOS.
- [مرجع الاستخدام الآمن لـ GitHub Actions](https://docs.github.com/en/actions/reference/security/secure-use): أذونات `GITHUB_TOKEN` بأقل امتياز، وتثبيت إجراءات الطرف الثالث على تجزئة commit SHA كاملة، وعناصر تحكم في التزامن، وعدم سحب الكود غير الموثوق عبر `pull_request_target`. تثبّت جميع سير العمل الإجراءات على تجزئات SHA كاملة، وتمنح `contents: write` لمهمة النشر فقط، وتحافظ على مجموعات التزامن في CI/الإصدارات.
- [كتاب Cargo — التكامل المستمر](https://doc.rust-lang.org/cargo/guide/continuous-integration.html): افحص التنسيق، وشغّل Clippy مع اعتبار التحذيرات أخطاءً، واختبر ملف القفل (`--locked`)، وحافظ على بناء خالٍ من التحذيرات.
- [Tauri v2 — توقيع كود macOS](https://v2.tauri.app/distribute/sign/macos/): يجب أن يتطابق التوقيع العشوائي (ad-hoc) أو توقيع المطوّر والحد الأدنى لإصدار النظام مع الاعتماديات الأصلية. يضبط ULTRON الحد الأدنى لـ macOS على 13.4 ويربط compiler-rt الخاص بـ clang بكائنات ONNX Runtime CoreML في بناءات الإصدار مع LTO (المنبع `pykeio/ort#681` و`rust-lang/rust#164915`).

## مقارنات مع مشاريع ناضجة

| المشروع | الممارسة الملاحظة | التطبيق في ULTRON |
|---|---|---|
| Spacedrive | إجراءات إعداد مركّبة، و`Swatinem/rust-cache`، وأذونات كتابة للإصدار فقط، والتحقق من المجموع الاختباري في مهام التدخين (smoke jobs). | تثبيت `Swatinem/rust-cache` لكل وضع/منصة، وسير عمل قابل لإعادة الاستخدام، ونطاق كتابة للنشر فقط، و`SHA256SUMS.txt`. |
| GitButler | سير عمل قابلة لإعادة الاستخدام ومهام بناء لكل هدف؛ وحزم أصلية لـ Linux/macOS/Windows إضافةً إلى CLI. | سير عمل واحد `.github/workflows/desktop-build.yml` تستدعيه CI وRelease؛ ويُبنى CLI ويُحزَّم مع التطبيق المكتبي. |
| Clash Verge Rev / CC-Switch | مهام إصدار بمصفوفة، وملف zip محمول لـ Windows، وAppImage/deb/rpm لـ Linux، وdmg وأرشيف `.app` لـ macOS، وتسمية ثابتة للمنتجات (artifacts). | أرشيفات سطح مكتب وCLI محمولة بعلامة الوضع المحمول، وحزم `.deb`/`.rpm`/AppImage أصلية، ومثبّت `.msi`/NSIS، و`.dmg`/zip `.app` لـ macOS. |
| Yaak | وقت تشغيل أصلي مُضمَّن (vendored) في `bundle.resources`، وتجزئة SHA-256 مثبّتة أثناء الجلب، ومنتجات للمصدر/المجموع الاختباري. | التحقق من PDFium لكل منصة وتضمينه عبر خرائط موارد Tauri؛ وإنشاء مجاميع التحقق للإصدار بعد انتهاء جميع المهام. |
| أمثلة Tauri الرسمية / linXiv | جلب `pdfium` من إصدار `bblanchon/pdfium-binaries` المثبّت ووضعه في الموارد. | يتحقق `scripts/fetch-pdfium.sh` من قيم SHA-256 لجميع الأرشيفات الخمسة المدعومة؛ وتضع إعدادات المنصات المكتبة في الحزم. |
| تحليل Graphify لـ ULTRON | كانت النواة وCLI وخلفية Tauri مصممة بطبقات بالفعل، لكن القالب المبدئي تجاوز حدود الحِزم وخلط `pipeline.rs` مسؤوليات التخطيط/التطبيق/الفحص. | نُقلت المساعدات المشتركة للقالب والتحقق من متغيرات البيئة والمساعدات الذرية إلى `ultron-core`؛ وقُسّمت خط المعالجة إلى وحدات `plan` و`apply` و`inspect` مع الحفاظ على واجهة API العامة. |

## مقايضات متعمدة

- **macOS arm64 فقط**: لا تحتوي حزمة ONNX Runtime / `oar-ocr` المثبّتة على ملف ثنائي مُعدّ مسبقًا لـ `x86_64-apple-darwin`، لذا يستهدف CI والإصدار Apple Silicon بدلًا من الإعلان عن حزمة Intel غير قابلة للبناء.
- **فصل سير عمل CI والإصدار**: تختلف المحفزات والأذونات (التحقق من طلبات السحب مقابل النشر بالوسوم). وقد جُمّعت منطقية البناء المشتركة في سير عمل واحد من نوع `workflow_call` بدلًا من فرض سير عمل واحد بشروط هشة.
- **الوضع المحمول عبر علامة**: تتحقق الملفات الثنائية لسطح المكتب وCLI من وجود `ultron.portable` (أو `ULTRON_PORTABLE`) حتى تحتفظ الأرشيفات المستخرجة بالإعدادات والأسرار وقوائم الأسماء ونماذج OCR والسجل داخل المجلد؛ وتستمر الحزم المثبّتة في استخدام مجلدات ملفات تعريف نظام التشغيل.
- **التحقق قبل الحفظ**: تُطبَّق تغييرات الإعدادات على مرشح في الذاكرة ويُتحقق منها باستخدام `ultron_core::config::validate_base` قبل استبدال `.env` أو `config.yaml`. تبقى مشكلات جاهزية المزوّد مرئية دون منع حفظ الإعدادات غير المرتبطة.

## أساس الموقع الإلكتروني (ديسمبر 2026)

نُقل موقع المشروع ووثائقه من صفحة ثابتة مكتوبة يدويًا مع مجلد `docs/` في الجذر إلى تطبيق Astro + Starlight واحد ضمن `apps/website`.

| الخيار | سبب اختياره أو عدم اختياره |
|---|---|
| **Astro 7 + Starlight 0.43** (مختار) | HTML ثابت افتراضيًا دون وقت تشغيل لأي إطار عمل على صفحة الهبوط؛ وبحث Pagefind مدمج وشريط جانبي وخريطة موقع وقشرة وثائق قابلة للسمات؛ ومكوّنات Astro مخصصة لصفحة الهبوط. يشغّل مشروع Tauri نفسه موقعه ووثائقه على Astro + Starlight. |
| Docusaurus 4 | ناضج، لكنه يشحن تطبيق React أحادي الصفحة (SPA) وهو الأثقل لصفحة هبوط وخمس صفحات وثائق. لا حاجة إلى نظام الإصدارات المدمج فيه خلال مرحلة الإصدار التجريبي (beta). |
| VitePress | سريع ونظيف، لكن الفرع المستقر 1.6 لم يُحدَّث منذ 2025 بينما لا يزال 2.0 في مرحلة alpha؛ وتخصيص صفحة هبوط يعني كتابة سمة Vue. |
| Next.js + Nextra / Fumadocs | وقت تشغيل React وتقلّبات إطارية لموقع ثابت في معظمه؛ ولم يصدر Nextra إصدارًا أو commit على الفرع الرئيسي لعدة أشهر. |
| MkDocs Material | سلسلة أدوات Python في مستودع Rust + Node، وأُعلن عن نهاية دعمه من المنبع في مايو 2027. |
| Docsify | يعرض Markdown في المتصفح، مما يضعف الرسم الأول والوصول بدون JavaScript وتحسين محركات البحث (SEO). |

### ما الذي تغيّر

- **مصدر واحد للوثائق**: تعيش `guide` و`providers` و`cli` و`architecture` و`research` في `apps/website/src/content/docs/` وتُبنى إلى مسارات الوثائق المنشورة. أُزيل مجلد `site/` القديم.
- **Astro + Starlight**: يفحص `astro check` أنواع المحتوى والمكوّنات؛ ويُخرج البناء `dist/` وخريطة الموقع وبحث Pagefind والمسارات الثابتة تحت مسار الأساس `/ultron/`. صفحة الهبوط ملف مستقل `src/pages/index.astro`؛ وتستخدم الوثائق Starlight مع تجاوزات صغيرة في Header/Footer.
- **نظام هوية بدلًا من سمة مانغا ملصقة**: تحتفظ صفحة الهبوط بلوحة الحبر/الورق/الأحمر الإشاري وخط العرض Anton والظلال الإزاحية الصلبة، لكنها تستبدل فقاعات الكلام والملصقات المائلة ونموذج التطبيق الكامل المزيف باقتراح إعادة تسمية ملموس، ومخطط حدود الخصوصية، ومصفوفة منصات صادقة، وخطوط مستضافة ذاتيًا (Anton وSpace Grotesk وJetBrains Mono عبر Fontsource). لا تُجرى أي طلبات لأطراف ثالثة أثناء التشغيل.
- **رموز وصول متاحة**: قُسّم الأحمر الإشاري إلى أحمر تعبئة (`#c91432`، تباين النص الأبيض 5.69:1) وأحمر نص (`#a30f26`، 6.9:1 على الورق). يقتصر السماوي (Cyan) على الأسطح الداكنة؛ وتستخدم الأسطح الفاتحة سماويًا عميقًا (`#0b6f7c`). حلقات التركيز داكنة على الورق وصفراء على الأشرطة الداكنة. تحترم الحركات `prefers-reduced-motion`.
- **أمثلة صحيحة**: الأوامر المعروضة في الوثائق وعلى الموقع أوامر CLI حقيقية (`inspect` و`rename --dry-run` و`rename --plan plan.json` و`apply plan.json` و`undo`). أمر الموقع السابق `rename … --apply` لم يكن موجودًا.
- **محتوى الإصدار وقت البناء**: الإصدار وقائمة المنصات والمجموع الاختباري وروابط الإصدار مجرد روابط عادية تُعرض وقت البناء. لا يستدعي المتصفح واجهة GitHub API.
- **تحقق دون دفع ثمن إطار عمل**: يفحص `apps/website/scripts/validate-build.mjs` المسارات المطلوبة، وبيانات canonical/OG الوصفية، ومسار الأساس، والروابط الداخلية والمقاطع (fragments)، وأصول مسار الأساس، وتطابق الأيقونة مع `assets/icon.svg`، والأصول المستضافة ذاتيًا فقط، والنصوص المطلوبة، وميزانية gzip لـ HTML صفحة الهبوط. ويفحص Biome النمط لـ TypeScript والإعدادات وJSON وCSS.
- **CI والنشر**:
  - يشغّل `ci.yml` مهمة **فحوصات الموقع** (التثبيت، والفحص، والبناء، والتحقق) على كل طلب سحب ودفع إلى `main`، ويُدقّق ملف قفل الموقع في مهمة تدقيق التبعيات.
  - يتولى `pages.yml` النشر عند الدفعات إلى `main` التي تمسّ `apps/website/**` أو `assets/icon.svg`. يبني ويتحقق ويرفع منتج Pages وينشر في مهمة منفصلة تحمل `pages: write` و`id-token: write`. مجموعة التزامن الخاصة بـ Pages مُسلسَلة ولا يُلغيها أبدًا `cancel-in-progress` الخاص بـ CI.
  - لا يعمل سير عمل النشر على طلبات السحب لأن هذا المستودع ليس لديه خدمة معاينة نشر عامة لـ Pages؛ وتبقى بناءات طلبات السحب في **فحوصات الموقع**. ولا يستخدم `pages.yml` عوامل تصفية للمسارات على طلبات السحب، تجنبًا لمصيدة الفحص المطلوب المتخطّى.
  - يراقب Dependabot المسار `/apps/website` بشكل منفصل عن `/apps/desktop` لأن لكل تطبيق ملف قفل خاصًا به.

### معايير المستودع

أضافت المراجعة نفسها [سياسة الدعم](https://github.com/dekukoda41/ultron/blob/main/SUPPORT.md)، و[وثيقة حوكمة](https://github.com/dekukoda41/ultron/blob/main/GOVERNANCE.md) قصيرة، و[بيان إمكانية الوصول](https://github.com/dekukoda41/ultron/blob/main/ACCESSIBILITY.md)، وملف CODEOWNERS، وفئات ملاحظات الإصدار، وقوالب issue/PR محدّثة، ونصوص تراخيص خطوط كاملة ضمن `assets/licenses/`. لم يعد `THIRD_PARTY_NOTICES.md` يصف مشروعًا مختلفًا أو يحتوي خطوط egui المحذوفة.

### المصادر وقراءات إضافية

- [وثائق Astro](https://docs.astro.build/) و[النشر إلى GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)
- [وثائق Starlight](https://starlight.astro.build/)، و[CSS والسمات](https://starlight.astro.build/guides/css-and-tailwind/)، و[تجاوز المكوّنات](https://starlight.astro.build/guides/overriding-components/)
- [مستودع موقع Tauri](https://github.com/tauri-apps/tauri-docs) (Astro + Starlight) و[دليل GitHub Actions لـ Tauri v2](https://v2.tauri.app/distribute/pipelines/github/)
- [GitHub Pages: استخدام سير عمل مخصصة](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) و[استكشاف أخطاء فحوصات الحالة المطلوبة](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)
- [ملفات صحة المجتمع في GitHub](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories) و[ملاحظات الإصدار المُولَّدة تلقائيًا](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes)
- [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) و[Semantic Versioning](https://semver.org/)
