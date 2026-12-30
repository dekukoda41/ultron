export const LOCALES = ["en", "fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_META: Record<
  Locale,
  { label: string; short: string; htmlLang: string; dir: "ltr" | "rtl"; ogLocale: string }
> = {
  en: { label: "English", short: "EN", htmlLang: "en", dir: "ltr", ogLocale: "en_US" },
  fr: { label: "Français", short: "FR", htmlLang: "fr", dir: "ltr", ogLocale: "fr_FR" },
  ar: { label: "العربية", short: "AR", htmlLang: "ar", dir: "rtl", ogLocale: "ar_AR" },
};

const en = {
  skip: "Skip to content",
  nav: {
    primaryAria: "Primary",
    mobileAria: "Mobile navigation",
    openNav: "Open navigation",
    closeNav: "Close navigation",
    how: "How it works",
    privacy: "Privacy",
    features: "Features",
    providers: "Providers",
    docs: "Docs",
    github: "GitHub",
    getBeta: "Get beta",
    languageAria: "Change language",
  },
  hero: {
    beta: "public beta",
    titleLine1: "File chaos,",
    accent: "filed.",
    lede: "ULTRON reads invoices and documents on your machine, lets your AI provider propose clean filenames, and waits for your review before a single file moves. Every rename can be undone.",
    download: "Download the beta",
    guide: "Read the guide",
    points: ["Local reading by default", "Bring your own model", "Nothing renames without review"],
    receiptAria: "Example ULTRON rename proposal",
    receiptKicker: "Proposed filename",
    receiptStatus: "Reviewed",
    beforeTag: "Before",
    beforeFile: "scan_0042_final_v2.pdf",
    afterTag: "After",
    afterFile: "20240315 ACME AP EUR 4258.80.pdf",
    fields: [
      { label: "Document", value: "Accounts payable invoice" },
      { label: "Document date", value: "2024-03-15" },
      { label: "Counterparty", value: "ACME GmbH" },
      { label: "Amount", value: "EUR 4,258.80" },
    ],
    receiptFoot: "Reviewed in Workspace · nothing applied yet",
    artCaption: ["Abstract signal channel artwork", "Status: scanning"],
    stamp: "Local by default",
  },
  facts: [
    { value: "04", title: "input formats", detail: "PDF · images · DOCX · XLSX" },
    { value: "05", title: "built-in providers", detail: "cloud APIs and local Ollama" },
    { value: "03", title: "interface languages", detail: "EN · FR · AR with RTL" },
    { value: "01", title: "review gate", detail: "nothing applied without your say-so" },
  ],
  how: {
    eyebrow: "How it works",
    titleLines: ["From messy scan to filed record,", "without the leap of faith."],
    intro:
      "Four deliberate steps. Each one leaves a readable artifact you can inspect before the next one begins.",
    steps: [
      {
        n: "01",
        title: "Read locally",
        body: "PDFium pulls text and page renders. DOCX and XLSX are parsed as Office XML. Images and scans can use local OCR.",
      },
      {
        n: "02",
        title: "Ask your provider",
        body: "Only the extracted text or pages are sent, with a strict JSON schema, to the provider you configured. Keys stay in your local .env.",
      },
      {
        n: "03",
        title: "Review the plan",
        body: "Check the fields, badges and proposed names. Fix a name, deselect a file, or open the original page preview side by side.",
      },
      {
        n: "04",
        title: "Apply, then undo if needed",
        body: "Chosen files are renamed with no-overwrite checks and a journal entry per batch. Undo restores what has not changed since.",
      },
    ],
  },
  privacy: {
    eyebrow: "The privacy boundary",
    titleLines: ["Files stay on your desk.", "Fields cross the line."],
    lede: "ULTRON is local-first, not local-only. Reading, OCR, planning and renaming happen on your machine. When you use a cloud provider, extracted text and any page images you send are shared with that provider for the extraction request.",
    checks: [
      "API keys live in a local .env and are referenced as $\u007bVAR} in config.",
      "Offline mode restricts network requests to loopback addresses, so only a local Ollama is reachable.",
      "Plan files, logs and filenames never contain your API key.",
      "Undo checks file contents before restoring, so an edited file is flagged instead of overwritten.",
    ],
    localTitle: "On your machine",
    localDesc: "Document files · text layers · local OCR · plans · journal",
    localTag: "Local",
    divider: "Only what the extraction needs",
    remoteTitle: "Your chosen provider",
    remoteDesc: "Extracted text, selected page images and a strict JSON schema",
    remoteTag: "Cloud or LAN",
    note: "No account, no telemetry, no hosted ULTRON service. The request goes straight to the provider you configured.",
  },
  features: {
    eyebrow: "Built for real archives",
    titleLines: ["Small surface.", "Serious depth."],
    intro:
      "No dashboards to maintain, no folders to sync, no cloud account. Just the parts a document archivist actually needs, working together in one desktop window and one CLI.",
    items: [
      {
        tag: "Review first",
        title: "A plan you can argue with.",
        body: "Every file arrives with its proposed name, extracted fields and review flags. Edit a name inline, keep only what you trust, then apply. ULTRON validates each name against your profile rules before anything moves.",
      },
      {
        tag: "Formats",
        title: "PDF, images, DOCX, XLSX.",
        body: "One queue for four document families. Text layers first, local OCR for scans, and page previews before the AI is ever called.",
      },
      {
        tag: "Quality",
        title: "Review flags that mean something.",
        body: "Low-quality OCR, missing counterparty or currency, or uncertain direction are surfaced instead of being silently baked into a filename.",
      },
      {
        tag: "Undo journal",
        title: "Moves that know how to come back.",
        body: "Each applied batch is recorded. Undo restores renamed files and learned names while bytes still match. Conflicts are reported and never forced.",
      },
      {
        tag: "Languages",
        title: "English, français, العربية.",
        body: "Interface, Arabic RTL layout and per-output date and amount formats. Your document language and your interface language stay independent.",
      },
      {
        tag: "CLI twin",
        title: "The same engine in your terminal.",
        body: "Inspect, rename and apply from the CLI for scripts and agents. No GUI required, same Rust core, same plan files, same undo history.",
      },
    ],
    badge: "Needs review: low OCR quality",
  },
  providers: {
    eyebrow: "Providers & models",
    titleLines: ["Your model.", "Your keys. Your rules."],
    intro:
      "Choose a hosted model, or keep everything on your network with Ollama. Model lists are fetched from each provider when supported, so pickers reflect what your key can actually reach.",
    items: [
      { name: "OpenAI", meta: "Responses API", key: "OPENAI_API_KEY" },
      { name: "Anthropic", meta: "Messages API", key: "ANTHROPIC_API_KEY" },
      { name: "Google Gemini", meta: "generateContent API", key: "GEMINI_API_KEY" },
      { name: "xAI", meta: "OpenAI-compatible endpoint", key: "XAI_API_KEY" },
      { name: "Ollama", meta: "Local or LAN · no key required", key: "" },
    ],
    noKey: "no key",
    notes: [
      {
        title: "Dynamic discovery.",
        body: "Refresh models from the provider, type a custom ID when discovery is unavailable, and test a model from Settings.",
      },
      {
        title: "Honest connections.",
        body: "Connection tests send a fixed prompt and report the real model and latency. Errors keep the provider's status, request ID and a clear next step.",
      },
      {
        title: "Offline mode.",
        body: "Turn it on to restrict every request to local addresses. Only a local Ollama stays reachable; cloud providers are refused before anything is sent.",
      },
    ],
    docsLink: "Provider setup and troubleshooting",
  },
  cli: {
    eyebrow: "CLI & automation",
    title: "A desktop app with a terminal twin.",
    body: "The same Rust core powers the desktop workspace and the ultron binary. Script a dry run, hand the plan to a person for review, then apply it without calling a model again.",
    bullets: [
      "Human-readable plans and machine-readable -o json output.",
      "Apply refuses files whose contents changed since the plan was written.",
      "Exit codes and error codes designed for scripts and coding agents.",
    ],
    link: "CLI reference",
    bar: "bash — ultron",
    barTag: "read-only plan",
    comments: [
      "# See what ULTRON can read — no model call",
      "# Ask your provider for names, write a plan, change nothing",
      "# Review plan.json, then apply without calling the model again",
      "# Changed your mind? Revert the last batch",
    ],
    output: "Renamed 12 files · 1 needs review · batch 20261229T101500-a1b2c3",
  },
  docs: {
    eyebrow: "Documentation",
    title: "Everything is written down.",
    cards: [
      {
        index: "01",
        title: "Setup guide",
        body: "Install on Linux, Windows or macOS, configure a provider and run your first reviewed batch.",
        more: "Read the guide",
      },
      {
        index: "02",
        title: "Providers & models",
        body: "Default API roots, environment variables, connection tests, offline mode and troubleshooting.",
        more: "Configure a provider",
      },
      {
        index: "03",
        title: "CLI & automation",
        body: "Valid commands for inspect, dry runs, saved plans, apply, undo and machine-readable output.",
        more: "Open the CLI reference",
      },
      {
        index: "04",
        title: "Architecture",
        body: "How the Rust core, CLI, Tauri desktop app and this website fit together — and why.",
        more: "See the map",
      },
    ],
    sourceNote: "Docs are part of this repository.",
    sourceLink: "Edit or improve a page on GitHub",
  },
  faq: {
    eyebrow: "Questions, answered",
    title: "Before you download.",
    items: [
      {
        q: "Are my documents uploaded to ULTRON?",
        a: "No. There is no ULTRON cloud or account. Files are read on your machine; when you use a cloud provider, extracted text and any page images you choose to send go directly to that provider for the request. Offline mode restricts requests to local addresses.",
      },
      {
        q: "Do I need an API key to use it?",
        a: "Not if you use Ollama locally. Cloud providers (OpenAI, Anthropic, Google Gemini, xAI) need a key tied to your own account, stored in a local .env file beside config.yaml. Keys are referenced from config as $\u007bVAR} and never written to plans, logs or filenames.",
      },
      {
        q: "What happens if a file changes before I apply the plan?",
        a: "Apply compares each file with the SHA-256 recorded in the plan and refuses files whose bytes changed. Renames also refuse to overwrite an existing path. Undo checks file contents again before restoring anything.",
      },
      {
        q: "Can I try it without renaming anything?",
        a: "Yes. Use a dry run from the CLI (ultron rename --dry-run) or review and deselect files in the desktop plan. Nothing moves until you apply, and every applied batch is recorded for undo.",
      },
      {
        q: "Does it work offline?",
        a: "Yes, with a local Ollama model. Offline mode blocks cloud providers, proxies and redirects, and restricts network access to local or loopback addresses.",
      },
    ],
  },
  release: {
    eyebrow: "First public beta",
    titlePrefix: "Try ULTRON",
    titleSuffix: ".",
    body: "A real desktop build for Linux, Windows and Apple Silicon, plus a source tree you can read before you run it. Early software: back up an archive before your first large batch and verify the checksums.",
    primary: "Get the beta on GitHub",
    secondary: "Platforms & checksums",
    matrix: [
      { os: "Linux", platform: "Ubuntu 24.04 · x86_64", tags: ["AppImage", ".deb", ".rpm", "CLI"] },
      { os: "Windows", platform: "Windows 10 / 11 · x64", tags: ["NSIS .exe", ".msi", "CLI"] },
      { os: "macOS", platform: "macOS 13.4+ · Apple Silicon", tags: [".dmg", "portable", "CLI"] },
    ],
    disclaimerStrong: "Before you install:",
    disclaimerBefore: "beta builds are not notarized or code-signed yet. Review",
    disclaimerNotes: "release notes",
    disclaimerAfter: "PDFium and OCR components are bundled from pinned upstream releases.",
  },
  footer: {
    intro:
      "Local-first document intelligence for people who would rather keep their archive to themselves.",
    version: "MIT License",
    columns: [
      { title: "Product", links: ["How it works", "Privacy boundary", "Providers", "Releases"] },
      {
        title: "Documentation",
        links: [
          "Setup guide",
          "Providers & models",
          "CLI & automation",
          "Architecture",
          "Engineering notes",
        ],
      },
      { title: "Project", links: ["GitHub", "Issues", "Contributing", "Governance", "Support"] },
      {
        title: "Legal",
        links: ["MIT License", "Security policy", "Third-party notices", "Changelog"],
      },
    ],
    footerAria: "Footer",
    bottom1: "ULTRON contributors. Source available under the MIT License.",
    bottom2:
      "Original abstract project artwork. Not affiliated with Marvel, Disney, or any AI provider named on this site. Provider names are trademarks of their respective owners.",
  },
  docsShell: {
    badge: "Docs",
    home: "Home",
    releases: "Releases",
    github: "GitHub",
    source: "Source",
    notices: "Notices",
    footer:
      "MIT License · Original abstract artwork. Not affiliated with Marvel or any AI provider named in the app or docs.",
  },
  releases: {
    metaTitle: "Releases & downloads — ULTRON",
    description:
      "Download ULTRON beta builds for Linux, Windows and Apple Silicon, and verify them with SHA-256 checksums.",
    eyebrow: "Releases",
    title: "Take the beta for a drive.",
    lede: "ULTRON is in its first public beta. The desktop app and the CLI ship together from the same tagged commit. Every file is listed on the GitHub release with a matching SHA-256 checksum.",
    primary: "Open v{version} on GitHub",
    checksums: "SHA256SUMS.txt",
    all: "All releases",
    cards: [
      {
        title: "Linux · x86_64",
        items: [
          "Ubuntu 24.04 build runner",
          "AppImage, .deb and .rpm",
          "Portable desktop archive + CLI",
          "WebKitGTK system libraries required",
        ],
      },
      {
        title: "Windows · x64",
        items: [
          "Windows 10 / 11",
          "NSIS .exe and .msi",
          "Portable desktop archive + CLI",
          "WebView2 runtime",
        ],
      },
      {
        title: "macOS · arm64",
        items: [
          "Apple Silicon · macOS 13.4+",
          ".dmg and portable archive",
          "No Intel build (OCR runtime is arm64 only)",
          "CLI included in the archive",
        ],
      },
    ],
    noteStrong: "Early beta, unsigned builds.",
    noteBefore:
      "Installers are not yet code-signed or notarized, so your OS may ask for confirmation. Verify downloads against",
    noteAfter: "and keep a backup before your first large batch. Found a problem?",
    noteLink: "Open an issue on GitHub",
    noteTail: "— include your OS and the app version from Settings → About.",
    extra: [
      {
        title: "Build provenance",
        body: "Binaries are built in GitHub Actions on native Linux, Windows and macOS runners, action versions pinned by commit SHA. Release notes are generated from merged pull requests.",
      },
      {
        title: "System requirements",
        body: "Desktop app: Tauri v2 WebView, roughly 150 MB of disk including OCR models and PDFium. On-device OCR uses bundled ONNX Runtime; Ollama runs separately when you choose it.",
      },
      {
        title: "Documentation",
        body: "New here? Start with the setup guide, then connect a provider in Providers & models.",
      },
    ],
    docsGuide: "setup guide",
    docsProviders: "Providers & models",
  },
  errors: {
    notFoundTitle: "Lost in the archive.",
    notFoundBody:
      "That page does not exist — or it was renamed. Let's get you back to something useful.",
    home: "Back to home",
    guide: "Read the guide",
  },
};

export type Dictionary = typeof en;

const fr: Dictionary = {
  skip: "Aller au contenu",
  nav: {
    primaryAria: "Navigation principale",
    mobileAria: "Navigation mobile",
    openNav: "Ouvrir la navigation",
    closeNav: "Fermer la navigation",
    how: "Fonctionnement",
    privacy: "Confidentialité",
    features: "Fonctions",
    providers: "Fournisseurs",
    docs: "Docs",
    github: "GitHub",
    getBeta: "Télécharger la bêta",
    languageAria: "Changer de langue",
  },
  hero: {
    beta: "bêta publique",
    titleLine1: "Le chaos des fichiers,",
    accent: "classé.",
    lede: "ULTRON lit vos factures et documents sur votre machine, laisse votre fournisseur d’IA proposer des noms de fichiers propres, et attend votre validation avant de déplacer quoi que ce soit. Chaque renommage peut être annulé.",
    download: "Télécharger la bêta",
    guide: "Lire le guide",
    points: ["Lecture locale par défaut", "Votre propre modèle", "Aucun renommage sans validation"],
    receiptAria: "Exemple de proposition de renommage ULTRON",
    receiptKicker: "Nom de fichier proposé",
    receiptStatus: "Vérifié",
    beforeTag: "Avant",
    beforeFile: "scan_0042_final_v2.pdf",
    afterTag: "Après",
    afterFile: "20240315 ACME AP EUR 4258.80.pdf",
    fields: [
      { label: "Document", value: "Facture fournisseur" },
      { label: "Date du document", value: "2024-03-15" },
      { label: "Tiers", value: "ACME GmbH" },
      { label: "Montant", value: "4 258,80 EUR" },
    ],
    receiptFoot: "Vérifié dans l’espace de travail · rien n’est encore appliqué",
    artCaption: ["Illustration abstraite du canal de signal", "Statut : analyse"],
    stamp: "Local par défaut",
  },
  facts: [
    { value: "04", title: "formats d’entrée", detail: "PDF · images · DOCX · XLSX" },
    { value: "05", title: "fournisseurs intégrés", detail: "API cloud et Ollama local" },
    { value: "03", title: "langues d’interface", detail: "EN · FR · AR avec RTL" },
    { value: "01", title: "validation humaine", detail: "rien n’est appliqué sans votre accord" },
  ],
  how: {
    eyebrow: "Fonctionnement",
    titleLines: ["D’un scan confus à un dossier classé,", "sans saut dans l’inconnu."],
    intro:
      "Quatre étapes réfléchies. Chacune laisse un artefact lisible que vous pouvez inspecter avant de passer à la suivante.",
    steps: [
      {
        n: "01",
        title: "Lire localement",
        body: "PDFium extrait le texte et le rendu des pages. DOCX et XLSX sont analysés comme du XML Office. Les images et scans peuvent utiliser l’OCR local.",
      },
      {
        n: "02",
        title: "Interroger votre fournisseur",
        body: "Seuls le texte extrait ou les pages sont envoyés, avec un schéma JSON strict, au fournisseur configuré. Les clés restent dans votre fichier .env local.",
      },
      {
        n: "03",
        title: "Relire le plan",
        body: "Vérifiez les champs, les badges et les noms proposés. Corrigez un nom, désélectionnez un fichier ou ouvrez l’aperçu de la page d’origine côte à côte.",
      },
      {
        n: "04",
        title: "Appliquer, puis annuler si besoin",
        body: "Les fichiers choisis sont renommés sans jamais écraser l’existant, avec une entrée de journal par lot. L’annulation restaure ce qui n’a pas changé depuis.",
      },
    ],
  },
  privacy: {
    eyebrow: "La frontière de confidentialité",
    titleLines: ["Les fichiers restent chez vous.", "Les champs traversent la ligne."],
    lede: "ULTRON est local-first, pas uniquement local. Lecture, OCR, planification et renommage se déroulent sur votre machine. Si vous utilisez un fournisseur cloud, le texte extrait et les images de pages envoyés sont transmis à ce fournisseur pour la requête d’extraction.",
    checks: [
      "Les clés API vivent dans un fichier .env local et sont référencées via $\u007bVAR} dans la configuration.",
      "Le mode hors ligne limite les requêtes réseau aux adresses de bouclage : seul un Ollama local reste joignable.",
      "Les fichiers de plan, les journaux et les noms de fichiers ne contiennent jamais votre clé API.",
      "L’annulation vérifie le contenu des fichiers avant de restaurer : un fichier modifié est signalé, jamais écrasé.",
    ],
    localTitle: "Sur votre machine",
    localDesc: "Fichiers · couches de texte · OCR local · plans · journal",
    localTag: "Local",
    divider: "Seulement ce dont l’extraction a besoin",
    remoteTitle: "Le fournisseur choisi",
    remoteDesc: "Texte extrait, images de pages sélectionnées et schéma JSON strict",
    remoteTag: "Cloud ou réseau local",
    note: "Aucun compte, aucune télémétrie, aucun service ULTRON hébergé. La requête part directement vers le fournisseur que vous avez configuré.",
  },
  features: {
    eyebrow: "Pensé pour de vraies archives",
    titleLines: ["Surface réduite.", "Profondeur réelle."],
    intro:
      "Aucun tableau de bord à maintenir, aucun dossier à synchroniser, aucun compte cloud. Uniquement ce dont un archiviste a besoin, réuni dans une fenêtre de bureau et une CLI.",
    items: [
      {
        tag: "Relire d’abord",
        title: "Un plan discutable.",
        body: "Chaque fichier arrive avec son nom proposé, ses champs extraits et ses alertes. Modifiez un nom en ligne, gardez ce qui vous inspire confiance, puis appliquez. ULTRON valide chaque nom selon vos règles avant tout déplacement.",
      },
      {
        tag: "Formats",
        title: "PDF, images, DOCX, XLSX.",
        body: "Une seule file pour quatre familles de documents. Couches de texte d’abord, OCR local pour les scans, aperçus des pages avant tout appel à l’IA.",
      },
      {
        tag: "Qualité",
        title: "Des alertes qui ont du sens.",
        body: "OCR de faible qualité, tiers ou devise manquants, sens incertain : ces points remontent au lieu d’être enfouis dans un nom de fichier.",
      },
      {
        tag: "Journal d’annulation",
        title: "Des déplacements réversibles.",
        body: "Chaque lot appliqué est enregistré. L’annulation restaure les fichiers renommés et les noms appris tant que les octets correspondent. Les conflits sont signalés, jamais forcés.",
      },
      {
        tag: "Langues",
        title: "English, français, العربية.",
        body: "Interface, mise en page RTL arabe et formats de date et de montant par sortie. La langue de vos documents et celle de votre interface restent indépendantes.",
      },
      {
        tag: "Jumeau CLI",
        title: "Le même moteur dans votre terminal.",
        body: "Inspectez, renommez et appliquez depuis la CLI pour vos scripts et agents. Sans interface graphique, même cœur Rust, mêmes plans, même historique d’annulation.",
      },
    ],
    badge: "À vérifier : qualité OCR faible",
  },
  providers: {
    eyebrow: "Fournisseurs et modèles",
    titleLines: ["Votre modèle.", "Vos clés. Vos règles."],
    intro:
      "Choisissez un modèle hébergé ou gardez tout sur votre réseau avec Ollama. Les listes de modèles sont récupérées auprès de chaque fournisseur lorsque c’est possible : votre sélecteur reflète ce que votre clé peut réellement atteindre.",
    items: [
      { name: "OpenAI", meta: "API Responses", key: "OPENAI_API_KEY" },
      { name: "Anthropic", meta: "API Messages", key: "ANTHROPIC_API_KEY" },
      { name: "Google Gemini", meta: "API generateContent", key: "GEMINI_API_KEY" },
      { name: "xAI", meta: "Point de terminaison compatible OpenAI", key: "XAI_API_KEY" },
      { name: "Ollama", meta: "Local ou réseau local · aucune clé requise", key: "" },
    ],
    noKey: "sans clé",
    notes: [
      {
        title: "Découverte dynamique.",
        body: "Actualisez les modèles du fournisseur, saisissez un identifiant personnalisé si la découverte est indisponible, et testez un modèle depuis les réglages.",
      },
      {
        title: "Connexions honnêtes.",
        body: "Les tests envoient une consigne fixe et indiquent le vrai modèle et la latence. Les erreurs conservent le statut, l’identifiant de requête et une prochaine étape claire.",
      },
      {
        title: "Mode hors ligne.",
        body: "Activez-le pour limiter toute requête aux adresses locales. Seul un Ollama local reste joignable ; les fournisseurs cloud sont refusés avant tout envoi.",
      },
    ],
    docsLink: "Configurer un fournisseur et dépanner",
  },
  cli: {
    eyebrow: "CLI et automatisation",
    title: "Une application de bureau avec un jumeau terminal.",
    body: "Le même cœur Rust anime l’espace de travail et le binaire ultron. Lancez une simulation, faites relire le plan par une personne, puis appliquez-le sans rappeler le modèle.",
    bullets: [
      "Des plans lisibles par l’humain et une sortie -o json pour la machine.",
      "L’application refuse les fichiers modifiés depuis l’écriture du plan.",
      "Des codes de sortie et d’erreur pensés pour les scripts et agents de code.",
    ],
    link: "Référence CLI",
    bar: "bash — ultron",
    barTag: "plan en lecture seule",
    comments: [
      "# Voir ce qu’ULTRON peut lire — sans appel au modèle",
      "# Demander des noms au fournisseur, écrire un plan, ne rien modifier",
      "# Relire plan.json, puis appliquer sans rappeler le modèle",
      "# Vous changez d’avis ? Annulez le dernier lot",
    ],
    output: "12 fichiers renommés · 1 à vérifier · lot 20261229T101500-a1b2c3",
  },
  docs: {
    eyebrow: "Documentation",
    title: "Tout est écrit.",
    cards: [
      {
        index: "01",
        title: "Guide d’installation",
        body: "Installez sur Linux, Windows ou macOS, configurez un fournisseur et lancez votre premier lot relu.",
        more: "Lire le guide",
      },
      {
        index: "02",
        title: "Fournisseurs et modèles",
        body: "Racines d’API par défaut, variables d’environnement, tests de connexion, hors ligne et dépannage.",
        more: "Configurer un fournisseur",
      },
      {
        index: "03",
        title: "CLI et automatisation",
        body: "Commandes valides pour inspect, les simulations, les plans enregistrés, apply, undo et la sortie machine.",
        more: "Ouvrir la référence CLI",
      },
      {
        index: "04",
        title: "Architecture",
        body: "Comment le cœur Rust, la CLI, l’application Tauri et ce site s’articulent — et pourquoi.",
        more: "Voir le schéma",
      },
    ],
    sourceNote: "La documentation fait partie de ce dépôt.",
    sourceLink: "Modifier ou améliorer une page sur GitHub",
  },
  faq: {
    eyebrow: "Vos questions",
    title: "Avant de télécharger.",
    items: [
      {
        q: "Mes documents sont-ils envoyés à ULTRON ?",
        a: "Non. Il n’existe ni cloud ni compte ULTRON. Les fichiers sont lus sur votre machine ; avec un fournisseur cloud, le texte extrait et les images de pages que vous choisissez d’envoyer partent directement vers ce fournisseur pour la requête. Le mode hors ligne limite les requêtes aux adresses locales.",
      },
      {
        q: "Faut-il une clé API ?",
        a: "Pas avec Ollama local. Les fournisseurs cloud (OpenAI, Anthropic, Google Gemini, xAI) demandent une clé liée à votre propre compte, stockée dans un fichier .env local à côté de config.yaml. La configuration référence les clés via $\u007bVAR}, jamais dans les plans, journaux ou noms de fichiers.",
      },
      {
        q: "Que se passe-t-il si un fichier change avant l’application du plan ?",
        a: "L’application compare chaque fichier au SHA-256 inscrit dans le plan et refuse ceux dont les octets ont changé. Les renommages refusent aussi d’écraser un chemin existant. L’annulation vérifie de nouveau le contenu avant toute restauration.",
      },
      {
        q: "Puis-je essayer sans rien renommer ?",
        a: "Oui. Utilisez une simulation dans la CLI (ultron rename --dry-run) ou relisez et désélectionnez des fichiers dans le plan de bureau. Rien ne bouge avant l’application, et chaque lot appliqué est consigné pour l’annulation.",
      },
      {
        q: "Fonctionne-t-il hors ligne ?",
        a: "Oui, avec un modèle Ollama local. Le mode hors ligne bloque les fournisseurs cloud, les proxys et les redirections, et limite l’accès réseau aux adresses locales ou de bouclage.",
      },
    ],
  },
  release: {
    eyebrow: "Première bêta publique",
    titlePrefix: "Essayez ULTRON",
    titleSuffix: ".",
    body: "Une vraie version de bureau pour Linux, Windows et Apple Silicon, avec un code source lisible avant exécution. Logiciel jeune : sauvegardez vos archives avant votre premier gros lot et vérifiez les empreintes.",
    primary: "Obtenir la bêta sur GitHub",
    secondary: "Plateformes et empreintes",
    matrix: [
      { os: "Linux", platform: "Ubuntu 24.04 · x86_64", tags: ["AppImage", ".deb", ".rpm", "CLI"] },
      { os: "Windows", platform: "Windows 10 / 11 · x64", tags: ["NSIS .exe", ".msi", "CLI"] },
      { os: "macOS", platform: "macOS 13.4+ · Apple Silicon", tags: [".dmg", "portable", "CLI"] },
    ],
    disclaimerStrong: "Avant d’installer :",
    disclaimerBefore: "les versions bêta ne sont pas encore notariées ni signées. Vérifiez",
    disclaimerNotes: "les notes de version",
    disclaimerAfter: "PDFium et les composants OCR proviennent de versions amont épinglées.",
  },
  footer: {
    intro:
      "Intelligence documentaire locale, pour celles et ceux qui préfèrent garder leurs archives pour eux.",
    version: "Licence MIT",
    columns: [
      {
        title: "Produit",
        links: ["Fonctionnement", "Confidentialité", "Fournisseurs", "Versions"],
      },
      {
        title: "Documentation",
        links: [
          "Guide d’installation",
          "Fournisseurs et modèles",
          "CLI et automatisation",
          "Architecture",
          "Notes d’ingénierie",
        ],
      },
      { title: "Projet", links: ["GitHub", "Tickets", "Contribuer", "Gouvernance", "Support"] },
      {
        title: "Légal",
        links: [
          "Licence MIT",
          "Politique de sécurité",
          "Mentions tierces",
          "Journal des modifications",
        ],
      },
    ],
    footerAria: "Pied de page",
    bottom1: "Contributeurs ULTRON. Code source disponible sous licence MIT.",
    bottom2:
      "Illustration abstraite originale du projet. Sans affiliation avec Marvel, Disney ou un fournisseur d’IA cité sur ce site. Les noms des fournisseurs sont des marques de leurs propriétaires respectifs.",
  },
  docsShell: {
    badge: "Docs",
    home: "Accueil",
    releases: "Versions",
    github: "GitHub",
    source: "Source",
    notices: "Mentions",
    footer:
      "Licence MIT · Illustration abstraite originale. Sans affiliation avec Marvel ou un fournisseur d’IA cité dans l’application ou la documentation.",
  },
  releases: {
    metaTitle: "Versions et téléchargements — ULTRON",
    description:
      "Téléchargez les versions bêta d’ULTRON pour Linux, Windows et Apple Silicon, et vérifiez-les avec des empreintes SHA-256.",
    eyebrow: "Versions",
    title: "Essayez la bêta.",
    lede: "ULTRON est en première bêta publique. L’application de bureau et la CLI proviennent du même commit étiqueté. Chaque fichier figure sur la version GitHub avec son empreinte SHA-256.",
    primary: "Ouvrir v{version} sur GitHub",
    checksums: "SHA256SUMS.txt",
    all: "Toutes les versions",
    cards: [
      {
        title: "Linux · x86_64",
        items: [
          "Compilation sur Ubuntu 24.04",
          "AppImage, .deb et .rpm",
          "Archive bureau portable + CLI",
          "Bibliothèques système WebKitGTK requises",
        ],
      },
      {
        title: "Windows · x64",
        items: [
          "Windows 10 / 11",
          "Installateurs NSIS .exe et .msi",
          "Archive bureau portable + CLI",
          "Environnement WebView2",
        ],
      },
      {
        title: "macOS · arm64",
        items: [
          "Apple Silicon · macOS 13.4+",
          ".dmg et archive portable",
          "Pas de version Intel (OCR arm64 uniquement)",
          "CLI incluse dans l’archive",
        ],
      },
    ],
    noteStrong: "Bêta précoce, versions non signées.",
    noteBefore:
      "Les installateurs ne sont pas encore signés ni notariés : votre système peut demander une confirmation. Vérifiez les fichiers avec",
    noteAfter: "et gardez une sauvegarde avant votre premier gros lot. Un problème ?",
    noteLink: "Ouvrez un ticket sur GitHub",
    noteTail: "— indiquez votre système et la version affichée dans Réglages → À propos.",
    extra: [
      {
        title: "Provenance des builds",
        body: "Les binaires sont compilés dans GitHub Actions sur des exécuteurs natifs Linux, Windows et macOS, avec des actions épinglées par SHA de commit. Les notes de version sont générées à partir des pull requests fusionnées.",
      },
      {
        title: "Configuration requise",
        body: "Application de bureau : WebView Tauri v2, environ 150 Mo sur disque avec les modèles OCR et PDFium. L’OCR sur l’appareil utilise ONNX Runtime embarqué ; Ollama fonctionne séparément si vous le choisissez.",
      },
      {
        title: "Documentation",
        body: "Nouveau ici ? Commencez par le guide d’installation, puis configurez un fournisseur dans Fournisseurs et modèles.",
      },
    ],
    docsGuide: "guide d’installation",
    docsProviders: "Fournisseurs et modèles",
  },
  errors: {
    notFoundTitle: "Perdu dans les archives.",
    notFoundBody:
      "Cette page n’existe pas — ou elle a été renommée. Revenons à quelque chose d’utile.",
    home: "Retour à l’accueil",
    guide: "Lire le guide",
  },
};

const ar: Dictionary = {
  skip: "تخطَّ إلى المحتوى",
  nav: {
    primaryAria: "التنقل الرئيسي",
    mobileAria: "قائمة الجوال",
    openNav: "فتح قائمة التنقل",
    closeNav: "إغلاق قائمة التنقل",
    how: "كيف يعمل",
    privacy: "الخصوصية",
    features: "المزايا",
    providers: "المزوّدون",
    docs: "التوثيق",
    github: "GitHub",
    getBeta: "احصل على الإصدار التجريبي",
    languageAria: "تغيير اللغة",
  },
  hero: {
    beta: "إصدار تجريبي عام",
    titleLine1: "فوضى الملفات،",
    accent: "صارت منظّمة.",
    lede: "يقرأ ULTRON فواتيرك ومستنداتك على جهازك، ويترك لمزوّد الذكاء الاصطناعي الذي تختاره اقتراح أسماء ملفات مرتّبة، ثم ينتظر مراجعتك قبل نقل أي ملف. وكل عملية إعادة تسمية قابلة للتراجع.",
    download: "نزّل الإصدار التجريبي",
    guide: "اقرأ الدليل",
    points: ["قراءة محلية افتراضيًا", "استخدم النموذج الذي تختاره", "لا إعادة تسمية دون مراجعة"],
    receiptAria: "مثال على اقتراح إعادة تسمية من ULTRON",
    receiptKicker: "اسم الملف المقترح",
    receiptStatus: "تمت المراجعة",
    beforeTag: "قبل",
    beforeFile: "scan_0042_final_v2.pdf",
    afterTag: "بعد",
    afterFile: "20240315 ACME AP EUR 4258.80.pdf",
    fields: [
      { label: "المستند", value: "فاتورة مشتريات" },
      { label: "تاريخ المستند", value: "2024-03-15" },
      { label: "الطرف الآخر", value: "ACME GmbH" },
      { label: "المبلغ", value: "4,258.80 EUR" },
    ],
    receiptFoot: "روعي في مساحة العمل · لم يُطبَّق أي تغيير بعد",
    artCaption: ["عمل فني تجريدي لقناة الإشارة", "الحالة: يمسح"],
    stamp: "محلي افتراضيًا",
  },
  facts: [
    { value: "04", title: "صيغ إدخال", detail: "PDF · صور · DOCX · XLSX" },
    { value: "05", title: "مزوّدون مدمجون", detail: "واجهات سحابية وOllama محلي" },
    { value: "03", title: "لغات الواجهة", detail: "EN · FR · AR مع دعم RTL" },
    { value: "01", title: "بوابة مراجعة", detail: "لا يُطبَّق شيء دون موافقتك" },
  ],
  how: {
    eyebrow: "كيف يعمل",
    titleLines: ["من مسحٍ عشوائي إلى ملفٍ منظّم،", "من دون مخاطرة."],
    intro: "أربع خطوات مدروسة. كل خطوة تترك أثرًا مقروءًا يمكنك فحصه قبل بدء الخطوة التالية.",
    steps: [
      {
        n: "01",
        title: "قراءة محلية",
        body: "يستخرج PDFium النص ويعرض الصفحات. تُحلَّل ملفات DOCX وXLSX بوصفها XML من Office. ويمكن للصور والمسوحات استخدام التعرّف الضوئي المحلي.",
      },
      {
        n: "02",
        title: "اسأل مزوّدك",
        body: "لا يُرسَل إلا النص المستخرج أو الصفحات، مع مخطط JSON صارم، إلى المزوّد الذي أعددته. تبقى المفاتيح في ملف .env المحلي.",
      },
      {
        n: "03",
        title: "راجع الخطة",
        body: "افحص الحقول والشارات والأسماء المقترحة. عدّل اسمًا في مكانه، أو ألغِ تحديد ملف، أو افتح معاينة الصفحة الأصلية جنبًا إلى جنب.",
      },
      {
        n: "04",
        title: "طبّق، ثم تراجع عند الحاجة",
        body: "تُعاد تسمية الملفات المختارة مع منع الكتابة فوق الموجود وتسجيل دفعة في السجل. يعيد التراجع ما لم يتغيّر منذ ذلك الحين.",
      },
    ],
  },
  privacy: {
    eyebrow: "حدّ الخصوصية",
    titleLines: ["تبقى الملفات على مكتبك.", "الحقول فقط تعبر الحدّ."],
    lede: "ULTRON محلي أولًا، لا محلي فقط. القراءة والتعرّف الضوئي والتخطيط وإعادة التسمية تجري على جهازك. وعند استخدام مزوّد سحابي، يُشارَك النص المستخرج وأي صور صفحات ترسلها مع ذلك المزوّد لطلب الاستخراج.",
    checks: [
      "مفاتيح API تعيش في ملف .env محلي وتُشار إليها بصيغة $\u007bVAR} في الإعدادات.",
      "يقيّد الوضع دون اتصال طلبات الشبكة بعناوين الاسترجاع المحلية، فلا يبقى متاحًا سوى Ollama المحلي.",
      "ملفات الخطط والسجلات وأسماء الملفات لا تحتوي مفتاح API إطلاقًا.",
      "يتحقق التراجع من محتوى الملف قبل الاستعادة، فيُشار إلى الملف المعدَّل بدل الكتابة فوقه.",
    ],
    localTitle: "على جهازك",
    localDesc: "ملفات المستندات · طبقات النص · التعرّف الضوئي المحلي · الخطط · السجل",
    localTag: "محلي",
    divider: "فقط ما يحتاجه الاستخراج",
    remoteTitle: "المزوّد الذي اخترته",
    remoteDesc: "النص المستخرج وصور الصفحات المختارة ومخطط JSON صارم",
    remoteTag: "سحابة أو شبكة محلية",
    note: "لا حساب ولا تتبّع ولا خدمة ULTRON مستضافة. يذهب الطلب مباشرة إلى المزوّد الذي أعددته.",
  },
  features: {
    eyebrow: "مصمّم لأرشيفات حقيقية",
    titleLines: ["واجهة صغيرة.", "عمق حقيقي."],
    intro:
      "لا لوحات تحكّم تحتاج صيانة، ولا مجلدات تحتاج مزامنة، ولا حساب سحابي. فقط ما يحتاجه أرشيف المستندات فعلًا، ضمن نافذة سطح مكتب واحدة وأداة سطر أوامر واحدة.",
    items: [
      {
        tag: "راجع أولًا",
        title: "خطة قابلة للنقاش.",
        body: "كل ملف يصل باسمه المقترح وحقوله المستخرجة وتنبيهاته. عدّل الاسم في مكانه، وأبقِ ما تثق به، ثم طبّق. يتحقق ULTRON من كل اسم وفق قواعد ملفك قبل أي نقل.",
      },
      {
        tag: "الصيغ",
        title: "PDF وصور وDOCX وXLSX.",
        body: "طابور واحد لأربع عائلات مستندات. طبقات النص أولًا، ثم التعرّف الضوئي المحلي للمسوحات، ومعاينات الصفحات قبل استدعاء الذكاء الاصطناعي إطلاقًا.",
      },
      {
        tag: "الجودة",
        title: "تنبيهات لها معنى.",
        body: "ضعف التعرّف الضوئي، أو غياب الطرف الآخر أو العملة، أو التباس الاتجاه: تظهر هذه النقاط بدل أن تُخفى داخل اسم الملف.",
      },
      {
        tag: "سجل التراجع",
        title: "نقل يعرف كيف يعود.",
        body: "تُسجَّل كل دفعة مطبَّقة. يعيد التراجع الملفات المعاد تسميتها والأسماء المتعلَّمة ما دامت البايتات مطابقة. تُبلَّغ التعارضات ولا تُفرض إطلاقًا.",
      },
      {
        tag: "اللغات",
        title: "English, français, العربية.",
        body: "واجهة عربية بتخطيط RTL، مع تنسيقات تاريخ ومبالغ لكل لغة إخراج. تبقى لغة مستنداتك ولغة الواجهة مستقلتين.",
      },
      {
        tag: "توأم CLI",
        title: "المحرّك نفسه في الطرفية.",
        body: "افحص وأعد التسمية وطبّق من سطر الأوامر للنصوص البرمجية والوكلاء. بلا واجهة رسومية، النواة نفسها بلغة Rust والخطط نفسها وسجل التراجع نفسه.",
      },
    ],
    badge: "يحتاج مراجعة: جودة تعرّف ضوئي منخفضة",
  },
  providers: {
    eyebrow: "المزوّدون والنماذج",
    titleLines: ["نموذجك.", "مفاتيحك. قواعدك."],
    intro:
      "اختر نموذجًا مستضافًا، أو أبقِ كل شيء على شبكتك مع Ollama. تُجلب قوائم النماذج من كل مزوّد عند دعمه، ليعكس المنتقي ما يصل إليه مفتاحك فعلًا.",
    items: [
      { name: "OpenAI", meta: "واجهة Responses", key: "OPENAI_API_KEY" },
      { name: "Anthropic", meta: "واجهة Messages", key: "ANTHROPIC_API_KEY" },
      { name: "Google Gemini", meta: "واجهة generateContent", key: "GEMINI_API_KEY" },
      { name: "xAI", meta: "نقطة طرف متوافقة مع OpenAI", key: "XAI_API_KEY" },
      { name: "Ollama", meta: "محلي أو شبكة محلية · لا حاجة إلى مفتاح", key: "" },
    ],
    noKey: "بلا مفتاح",
    notes: [
      {
        title: "اكتشاف ديناميكي.",
        body: "حدّث النماذج من المزوّد، واكتب مُعرِّفًا مخصصًا عند تعذّر الاكتشاف، واختبر نموذجًا من الإعدادات.",
      },
      {
        title: "اتصالات صادقة.",
        body: "ترسل الاختبارات طلبًا ثابتًا وتُبلّغ بالنموذج الحقيقي وزمن الاستجابة. تحتفظ الأخطاء بحالة المزوّد ومعرِّف الطلب والخطوة التالية بوضوح.",
      },
      {
        title: "الوضع دون اتصال.",
        body: "فعّله لقصر كل الطلبات على العناوين المحلية. لا يبقى متاحًا سوى Ollama المحلي، وتُرفض المزوّدات السحابية قبل إرسال أي شيء.",
      },
    ],
    docsLink: "إعداد المزوّد واستكشاف الأخطاء",
  },
  cli: {
    eyebrow: "سطر الأوامر والأتمتة",
    title: "تطبيق سطح مكتب بتوأم طرفية.",
    body: "المحرّك نفسه بلغة Rust يشغّل مساحة العمل والبرنامج ultron. اكتب تشغيلًا تجريبيًا، واعرض الخطة على إنسان للمراجعة، ثم طبّقها دون استدعاء النموذج مرة أخرى.",
    bullets: [
      "خطط مقروءة للبشر ومخرجات -o json مفهومة للآلات.",
      "يرفض التطبيق الملفات التي تغيّر محتواها منذ كتابة الخطة.",
      "رموز خروج وأخطاء مصمّمة للنصوص البرمجية ووكلاء البرمجة.",
    ],
    link: "مرجع سطر الأوامر",
    bar: "bash — ultron",
    barTag: "خطة للقراءة فقط",
    comments: [
      "# اعرف ما يستطيع ULTRON قراءته — دون استدعاء نموذج",
      "# اطلب أسماء من المزوّد، واكتب خطة، ولا تغيّر شيئًا",
      "# راجع plan.json، ثم طبّق دون استدعاء النموذج مجددًا",
      "# غيّرت رأيك؟ تراجع عن آخر دفعة",
    ],
    output: "أُعيدت تسمية 12 ملفًا · ملف واحد يحتاج مراجعة · الدفعة 20261229T101500-a1b2c3",
  },
  docs: {
    eyebrow: "التوثيق",
    title: "كل شيء موثَّق.",
    cards: [
      {
        index: "01",
        title: "دليل الإعداد",
        body: "ثبّت على Linux أو Windows أو macOS، وأعدّ مزوّدًا، وشغّل أول دفعة مراجَعة.",
        more: "اقرأ الدليل",
      },
      {
        index: "02",
        title: "المزوّدون والنماذج",
        body: "جذور API الافتراضية، ومتغيرات البيئة، واختبارات الاتصال، والوضع دون اتصال، واستكشاف الأخطاء.",
        more: "أعدّ مزوّدًا",
      },
      {
        index: "03",
        title: "سطر الأوامر والأتمتة",
        body: "أوامر صالحة لـ inspect والتشغيل التجريبي والخطط المحفوظة وapply وundo والمخرجات الآلية.",
        more: "افتح مرجع سطر الأوامر",
      },
      {
        index: "04",
        title: "البنية",
        body: "كيف تترابط نواة Rust وأداة سطر الأوامر وتطبيق Tauri وهذا الموقع — ولماذا.",
        more: "شاهد الخريطة",
      },
    ],
    sourceNote: "التوثيق جزء من هذا المستودع.",
    sourceLink: "عدّل صفحة أو حسّنها على GitHub",
  },
  faq: {
    eyebrow: "أسئلة وأجوبة",
    title: "قبل أن تنزّل.",
    items: [
      {
        q: "هل تُرفع مستنداتي إلى ULTRON؟",
        a: "لا. لا توجد سحابة ULTRON ولا حساب. تُقرأ الملفات على جهازك؛ وعند استخدام مزوّد سحابي يُرسَل النص المستخرج وأي صور صفحات تختار إرسالها مباشرة إلى ذلك المزوّد لتنفيذ الطلب. يقيّد الوضع دون اتصال الطلبات بالعناوين المحلية.",
      },
      {
        q: "هل أحتاج إلى مفتاح API؟",
        a: "ليس مع Ollama المحلي. يحتاج المزوّدون السحابيون (OpenAI وAnthropic وGoogle Gemini وxAI) إلى مفتاح مرتبط بحسابك، يُحفظ في ملف .env محلي بجوار config.yaml. تشير الإعدادات إلى المفاتيح بصيغة $\u007bVAR}، ولا تُكتب في الخطط أو السجلات أو أسماء الملفات.",
      },
      {
        q: "ماذا يحدث إذا تغيّر ملف قبل تطبيق الخطة؟",
        a: "يقارن التطبيق كل ملف ببصمة SHA-256 المسجّلة في الخطة ويرفض الملفات التي تغيّرت بايتاتها. كما ترفض إعادة التسمية الكتابة فوق مسار موجود. ويعيد التراجع فحص المحتوى قبل استعادة أي شيء.",
      },
      {
        q: "هل يمكنني التجربة دون إعادة تسمية أي ملف؟",
        a: "نعم. استخدم تشغيلًا تجريبيًا من سطر الأوامر (ultron rename --dry-run) أو راجع الملفات وألغِ تحديدها في خطة سطح المكتب. لا يتحرك شيء قبل التطبيق، وكل دفعة مطبَّقة تُسجَّل للتراجع.",
      },
      {
        q: "هل يعمل دون اتصال بالإنترنت؟",
        a: "نعم مع نموذج Ollama محلي. يحجب الوضع دون اتصال المزوّدات السحابية والوكلاء وإعادة التوجيه، ويقصر الوصول إلى الشبكة على العناوين المحلية أو عنوان الاسترجاع.",
      },
    ],
  },
  release: {
    eyebrow: "أول إصدار تجريبي عام",
    titlePrefix: "جرّب ULTRON",
    titleSuffix: ".",
    body: "إصدار سطح مكتب حقيقي لـ Linux وWindows وApple Silicon، مع شفرة مصدرية يمكنك قراءتها قبل تشغيله. برنامج في بدايته: انسخ احتياطيًا من أرشيفك قبل أول دفعة كبيرة وتحقق من البصمات.",
    primary: "احصل على الإصدار التجريبي من GitHub",
    secondary: "المنصات والبصمات",
    matrix: [
      { os: "Linux", platform: "Ubuntu 24.04 · x86_64", tags: ["AppImage", ".deb", ".rpm", "CLI"] },
      { os: "Windows", platform: "Windows 10 / 11 · x64", tags: ["NSIS .exe", ".msi", "CLI"] },
      { os: "macOS", platform: "macOS 13.4+ · Apple Silicon", tags: [".dmg", "portable", "CLI"] },
    ],
    disclaimerStrong: "قبل التثبيت:",
    disclaimerBefore: "الإصدارات التجريبية ليست موقّعة أو موثّقة بعد. راجع",
    disclaimerNotes: "ملاحظات الإصدار",
    disclaimerAfter: "تُضمَّن مكوّنات PDFium والتعرّف الضوئي من إصدارات مصدرية مثبّتة.",
  },
  footer: {
    intro: "ذكاء مستندات محلي أولًا لمن يفضّل إبقاء أرشيفه لنفسه.",
    version: "رخصة MIT",
    columns: [
      { title: "المنتج", links: ["كيف يعمل", "حدّ الخصوصية", "المزوّدون", "الإصدارات"] },
      {
        title: "التوثيق",
        links: [
          "دليل الإعداد",
          "المزوّدون والنماذج",
          "سطر الأوامر والأتمتة",
          "البنية",
          "ملاحظات هندسية",
        ],
      },
      { title: "المشروع", links: ["GitHub", "المشكلات", "المساهمة", "الحوكمة", "الدعم"] },
      {
        title: "قانوني",
        links: ["رخصة MIT", "سياسة الأمان", "إشعارات الأطراف الثالثة", "سجل التغييرات"],
      },
    ],
    footerAria: "تذييل الصفحة",
    bottom1: "مساهمو ULTRON. الشفرة المصدرية متاحة بموجب رخصة MIT.",
    bottom2:
      "عمل فني تجريدي أصلي للمشروع. لا ارتباط مع Marvel أو Disney أو أي مزوّد ذكاء اصطناعي مذكور في هذا الموقع. أسماء المزوّدين علامات تجارية لأصحابها.",
  },
  docsShell: {
    badge: "التوثيق",
    home: "الرئيسية",
    releases: "الإصدارات",
    github: "GitHub",
    source: "المصدر",
    notices: "الإشعارات",
    footer:
      "رخصة MIT · عمل فني تجريدي أصلي. لا ارتباط مع Marvel أو أي مزوّد ذكاء اصطناعي مذكور في التطبيق أو التوثيق.",
  },
  releases: {
    metaTitle: "الإصدارات والتنزيلات — ULTRON",
    description:
      "نزّل إصدارات ULTRON التجريبية لأنظمة Linux وWindows وApple Silicon، وتحقق منها ببصمات SHA-256.",
    eyebrow: "الإصدارات",
    title: "جرّب الإصدار التجريبي.",
    lede: "ULTRON في أول إصدار تجريبي عام. يُنشر تطبيق سطح المكتب وأداة سطر الأوامر معًا من الوسم نفسه. كل ملف مدرج في إصدار GitHub مع بصمة SHA-256 مطابقة.",
    primary: "افتح v{version} على GitHub",
    checksums: "SHA256SUMS.txt",
    all: "كل الإصدارات",
    cards: [
      {
        title: "Linux · x86_64",
        items: [
          "بناء على Ubuntu 24.04",
          "AppImage و.deb و.rpm",
          "أرشيف سطح مكتب محمول + CLI",
          "يتطلب مكتبات نظام WebKitGTK",
        ],
      },
      {
        title: "Windows · x64",
        items: [
          "Windows 10 / 11",
          "مثبّتات NSIS .exe و.msi",
          "أرشيف سطح مكتب محمول + CLI",
          "بيئة WebView2",
        ],
      },
      {
        title: "macOS · arm64",
        items: [
          "Apple Silicon · macOS 13.4+",
          ".dmg وأرشيف محمول",
          "لا إصدار Intel (محرّك التعرّف الضوئي arm64 فقط)",
          "CLI مدرجة في الأرشيف",
        ],
      },
    ],
    noteStrong: "إصدار تجريبي مبكر غير موقّع.",
    noteBefore: "المثبّتات ليست موقّعة أو موثّقة بعد، لذا قد يطلب نظامك تأكيدًا. تحقق من التنزيلات عبر",
    noteAfter: "واحتفظ بنسخة احتياطية قبل أول دفعة كبيرة. وجدت مشكلة؟",
    noteLink: "افتح مشكلة على GitHub",
    noteTail: "— واذكر نظامك وإصدار التطبيق من الإعدادات ← حول.",
    extra: [
      {
        title: "مصدر البناء",
        body: "تُبنى الملفات التنفيذية في GitHub Actions على مشغّلات Linux وWindows وmacOS أصلية، مع تثبيت إصدارات الإجراءات ببصمة الالتزام. تُولَّد ملاحظات الإصدار من طلبات الدمج.",
      },
      {
        title: "متطلبات النظام",
        body: "تطبيق سطح المكتب: WebView من Tauri v2، وحوالى 150 ميجابايت على القرص تشمل نماذج التعرّف الضوئي وPDFium. يستخدم التعرّف الضوئي المحلي ONNX Runtime المضمّن؛ ويعمل Ollama منفصلًا عند اختياره.",
      },
      {
        title: "التوثيق",
        body: "جديد هنا؟ ابدأ بدليل الإعداد، ثم أعدّ مزوّدًا في المزوّدون والنماذج.",
      },
    ],
    docsGuide: "دليل الإعداد",
    docsProviders: "المزوّدون والنماذج",
  },
  errors: {
    notFoundTitle: "ضعت في الأرشيف.",
    notFoundBody: "هذه الصفحة غير موجودة — أو ربما أُعيدت تسميتها. لنجد لك طريقًا إلى شيء مفيد.",
    home: "العودة إلى الرئيسية",
    guide: "اقرأ الدليل",
  },
};

export const dictionaries: Record<Locale, Dictionary> = { en, fr, ar };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "fr" || value === "ar";
}
