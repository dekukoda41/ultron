---
title: البنية المعمارية
description: حدود مساحة عمل ULTRON، ومسؤوليات محرك Rust، ومهايئات التطبيق المكتبي وCLI، والموقع الإلكتروني.
---

ULTRON هي مساحة عمل Cargo تضم محركًا مستقلًا عن المنصة وعميلين نحيفين، إضافةً إلى موقع إلكتروني ثابت منفصل. تتجه التبعيات إلى الداخل: لا يملك سلوك النطاق (domain behaviour) إلا `ultron-core`.

```
apps/desktop/src             React + TypeScript + Vite UI
        │ Tauri IPC commands and progress events
        ▼
apps/desktop/src-tauri       ultron-desktop: Tauri commands over ultron-core
        │
        ▼
crates/core                  ultron-core: engine, persistence and pipeline
        ▲
        │
crates/cli                   ultron-cli / ultron binary

apps/website                 Astro + Starlight landing page and documentation
        │
        └── static HTML output deployed to GitHub Pages
```

## الحِزم (Crates) والمسؤوليات

| المسار | المسؤولية |
|---|---|
| `crates/core/src/config.rs` | الإعدادات الافتراضية للتكوين، والاكتشاف، وتحميل YAML، والتحقق من الصحة، والإخفاء (redaction)، ونوع `Settings` المُنمّط. |
| `crates/core/src/config_edit.rs` | تعديلات YAML التي تحافظ على التعليقات، ومساعدات `.env` الخاصة المشتركة بين إعداد CLI وإعدادات التطبيق المكتبي. |
| `crates/core/src/extract/` | عرض نصوص PDFium، وتوجيه OCR المحلي، وتجهيز الرؤية، وقارئات DOCX/XLSX، وتقييم الجودة. |
| `crates/core/src/providers/` | مهايئات المزوّدين الحاجزة (blocking) (OpenAI وAnthropic وGemini وxAI وOllama)، واكتشاف النماذج مع الترقيم الصفحي (pagination)، وإعادة المحاولات، والتحقق من المخططات، وطلبات أداة القرار. |
| `crates/core/src/naming.rs` و`harmonize.rs` و`enrich/` | توليد أسماء الملفات ومعالجة التعارضات، ومطابقة/تعلّم قوائم الأسماء، وإثراء بيانات PDF الوصفية. |
| `crates/core/src/journal.rs` و`fsx.rs` | سجل التراجع القابل للعكس، وعمليات نظام الملفات الآمنة الأولية، والقفل (locking). |
| `crates/core/src/pipeline/` | `plan` (الجمع + التحليل الحتمي)، و`apply` (التحقق وإعادة التسمية والإثراء والتعلّم)، و`inspect` (تشخيص للقراءة فقط). |
| `crates/cli/src/` | تعريفات Clap، ومعالجات الأوامر، ومخرجات JSON/NDJSON، وأمر `setup`. |
| `build-support/macos-compiler-rt.rs` | مساعد مشترك لنص البناء يربط وقت تشغيل clang بكائنات ONNX Runtime CoreML في إصدارات macOS النهائية. |
| `apps/desktop/src-tauri/src/` | أوامر Tauri مجمّعة حسب الاختصاص: مساحة العمل، والإعدادات، والأسماء، والسجل، والحالة، وربط أخطاء API. |
| `apps/desktop/src/` | العروض والمكوّنات وقواميس i18n وجسر IPC المُنمّط الوحيد في `lib/api.ts`. |
| `apps/website/` | موقع مشروع Astro + Starlight: صفحة هبوط تحريرية في `src/pages/index.astro`، وأقسام قابلة لإعادة الاستخدام في `src/components/`، والوثائق في `src/content/docs/`، وفحوصات البناء في `scripts/validate-build.mjs`. |
| `assets/` | العلامة التجارية الأساسية (`icon.svg`)، وأيقونات المنصات المُولَّدة، ونصوص تراخيص الأطراف الثالثة. |

## حدود وقت التشغيل

- تستخدم استدعاءات المزوّد `reqwest::blocking` وتعمل على خيوط عمل (worker threads). تغلّفها أوامر Tauri في `tauri::async_runtime::spawn_blocking`؛ ولا يستدعيها `ultron-core` أبدًا من داخل بيئة تشغيل Tokio.
- يُسلسَل الوصول إلى PDFium عبر `ultron_core::extract::pdfium::with_pdfium`.
- تستخدم طفرات نظام الملفات مساعدات `crates/core/src/fsx.rs`. لا تستبدل إعادة التسمية أي مدخلات موجودة أبدًا، وتُفحص عناصر الخطة بالتجزئة (hash) قبل التطبيق.
- تتحقق تعديلات الإعدادات من صحة الإعدادات المرشحة في الذاكرة قبل الكتابة؛ ويُقرأ `.env` بصرامة (لا يُستبدل بصمت أبدًا) وتبقى مفاتيح API في الملف الخاص.
- تعيش قوالب الإعدادات وبيانات إصدار النسخة وقواعد التحقق في النواة أو تُفحص بواسطة `scripts/verify-version.mjs` لمنع الانحراف بين العملاء.

## التحقق والإصدار

- يشغّل CI كلا من `cargo fmt` وClippy واختبارات النواة/CLI وفحوصات Biome للواجهة الأمامية وفحص الأنواع/البناء/الاختبارات وفحص/بناء/تحقق الموقع وسير العمل المشترك `desktop-build.yml`. تُصرّف طلبات السحب قشرة سطح المكتب لنظام Linux x64 فقط؛ أما الدفعات إلى `main` فتشغّل المصفوفة الكاملة Linux x64 وWindows x64 وmacOS arm64.
- تشغّل فحوصات الأمان `cargo-audit` عبر `rustsec/audit-check`، و`npm audit` لمشروعي npm، ومراجعة التبعيات في طلبات السحب.
- يبني GitHub Pages تطبيق `apps/website` من المصدر وينشر فقط ناتج `dist/` المُولَّد عندما تتغير `apps/website/**` أو `assets/icon.svg` أو سير عمل Pages.
- تمر وسوم الإصدار `v<version>` بفحص أولي للبيانات الوصفية وتستدعي سير العمل المشترك نفسه `desktop-build.yml` في وضع الإصدار. يجمع `scripts/package-release.sh` الحزم الأصلية والأرشيفات المحمولة لسطح المكتب وCLI؛ وتُضمَّن PDFium عبر `apps/desktop/src-tauri/tauri.<platform>.conf.json` ويُحدَّد موقعها عبر `ultron_core::extract::pdfium::search_dirs`. تُنشئ مهمة النشر `SHA256SUMS.txt` وتُنشئ إصدارًا مسودة. راجع [مجلد سير العمل](https://github.com/dekukoda41/ultron/tree/main/.github/workflows).
