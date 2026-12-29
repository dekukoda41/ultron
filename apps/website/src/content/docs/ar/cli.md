---
title: CLI والأتمتة
description: استخدم أداة سطر الأوامر ultron لإعادة تسمية المستندات عبر البرامج النصية، بشكل قابل للمراجعة والتراجع، مع مخرجات JSON وJSON Schema.
---

أداة CLI `ultron` هي محرك Rust نفسه الذي يشغّل التطبيق المكتبي، ومعروضة للطرفيات والبرامج النصية والوكلاء. يُعدّ `ultron --help` و`ultron <command> --help` المرجع الموثوق لكل خيار وأثر جانبي ورمز خروج.

## سير العمل المعتاد

```bash
# 1. Configure provider, credentials and company names (idempotent)
ultron setup --provider openai --api-key-env OPENAI_API_KEY \
  --company "Northwind Trading"

# 2. Inspect how a document will be read (no changes, no AI call)
ultron inspect scan_0042.pdf

# 3. Preview proposed names without changing files
ultron rename --dry-run ~/Documents/Inbox

# 4. Rename, embed metadata in eligible PDFs and learn company spellings
ultron rename ~/Documents/Inbox

# 5. Revert the last batch
ultron undo
```

يطبّق `ultron rename <path>` التغييرات. وللحصول على عملية من خطوتين قابلة للمراجعة، احفظ خطة أولًا:

```bash
ultron rename --plan plan.json ~/Documents/Inbox
ultron apply plan.json
```

يُجري التخطيط الاستخراج واستدعاءات AI ويكتب الخطة دون المساس بمستنداتك. ويتحقق `apply` من تجزئات (hashes) الملفات المصدر وأسماء الأهداف، ثم يعيد التسمية دون أي استدعاءات AI إضافية، بحيث يمكن لكل من الإنسان أو برنامج آخر مراجعة الخطة قبل تنفيذها.

## الأوامر

| الأمر | الغرض |
|---|---|
| `ultron setup` | إعداد المزوّد ووضع الخصوصية وأسماء الشركات والملف التعريفي للتسمية ونماذج OCR اختياريًا. يُبلّغ `--check -o json` عن الخطوات الناقصة. |
| `ultron rename` | تحليل المستندات واقتراح الأسماء أو تطبيقها. استخدم `--dry-run` للمعاينة أو `--plan <file>` لحفظ خطة. |
| `ultron apply <plan>` | تطبيق خطة محفوظة بعد التحقق من الملفات المصدر وأسماء الأهداف. |
| `ultron undo` | التراجع عن آخر دفعة (أو دفعة محددة). يستعيد إعادة التسميات وإثراء PDF والأسماء المتعلَّمة. |
| `ultron inspect <file>` | عرض جودة القراءة لكل صفحة ومسار OCR/الرؤية المختار والحقول المستخرجة. أضف `-o json` للحصول على مخرجات مهيكلة. |
| `ultron names` | إدارة قوائم الأسماء الموحّدة: `list` و`review` و`merge` و`rename` و`add`. |
| `ultron models` | جلب حزم نماذج OCR المحلية أو استيرادها (`ultron models fetch`، `ultron models import <dir>`). |
| `ultron config` | فحص قيم الإعدادات وتحريرها، بما في ذلك مساعدات الإعداد التي تحافظ على التعليقات. |
| `ultron schema` | طباعة مخططات JSON Schemas للمستندات القابلة للقراءة آليًا (الخطط والتقارير والأخطاء والأحداث). |

## مخرجات قابلة للقراءة آليًا

أضف `-o json` إلى أي أمر لطباعة مستند قابل للقراءة آليًا بدلًا من نص موجّه للبشر. يمكن للعمليات الطويلة أن تصدر أحداث NDJSON للتقدم والنتائج. ويطبع `ultron schema` المخططات لتتمكن البرامج النصية من التحقق من المستندات التي تستهلكها.

- رمز الخروج `0` يعني النجاح.
- رمز الخروج `3` يعني أن الإعدادات غير صالحة أو غير جاهزة (مثلًا وضع عدم الاتصال مع مزوّد سحابي).
- الأخطاء مستندات مهيكلة في وضع JSON، مع رموز ترتبط بتلميحات عملية.
- تسجّل الخطط تجزئات الملفات المصدر؛ ويرفض `apply` الخطة إذا تغيّر ملف مصدر بعد التخطيط.
- لا تُستبدل الملفات الموجودة أبدًا. تُحلّ التعارضات باللواحق `_(1)` و`_(2)` أثناء التسمية؛ وتُتحقَّق من صحة الخطط المعدَّلة قبل التطبيق.

## الوكلاء والأتمتة

قاعدتان تحافظان على أمان التشغيلات الآلية:

1. قدّم بيانات الاعتماد عبر `--api-key-env` أو `--api-key-stdin`. لا تضع مفاتيح API مباشرةً على سطر الأوامر.
2. فضّل مراجعة الخطة قبل التطبيق عندما يحتاج إنسان أو وكيل مشرف إلى الموافقة على الأسماء.

```bash
# Machine-readable readiness check
ultron setup --check -o json

# Plan, review, then apply as separate steps
ultron rename --plan plan.json -o json ~/Documents/Inbox
ultron apply plan.json -o json
```

للتشغيلات المعزولة، وجّه `ULTRON_CONFIG` و`ULTRON_DATA_DIR` و`ULTRON_MODELS_DIR` و`ULTRON_PDFIUM_DIR` إلى مجلدات مخصصة. تستخدم الأرشيفات المحمولة `config/` و`data/` إلى جانب الملف التنفيذي عند وجود العلامة `ultron.portable`. راجع [الدليل → البرامج النصية والأتمتة](../guide/) للاطلاع على السلوك الكامل.
