import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const site = "https://dekukoda41.github.io";
const base = "/ultron/";
const ogImage = `${site}${base}og.png`;

export default defineConfig({
  site,
  base,
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "ULTRON",
      description:
        "Local-first document intelligence for desktop. Read invoices on your machine, let your AI provider propose filenames, review the plan, and rename with undo.",
      defaultLocale: "root",
      locales: {
        root: { label: "English", lang: "en" },
        fr: { label: "Français", lang: "fr" },
        ar: { label: "العربية", lang: "ar", dir: "rtl" },
      },
      logo: { src: "./src/assets/icon.svg", alt: "ULTRON" },
      favicon: "/favicon.svg",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/dekukoda41/ultron",
        },
      ],
      editLink: {
        baseUrl: "https://github.com/dekukoda41/ultron/edit/main/apps/website/src/content/docs/",
      },
      customCss: ["./src/styles/starlight.css"],
      components: {
        Header: "./src/components/site/DocsHeader.astro",
        Footer: "./src/components/site/DocsFooter.astro",
      },
      sidebar: [
        {
          label: "Documentation",
          translations: { fr: "Documentation", ar: "التوثيق" },
          items: [
            {
              slug: "guide",
              label: "Guide",
              translations: { fr: "Guide", ar: "الدليل" },
            },
            {
              slug: "providers",
              label: "Providers & models",
              translations: { fr: "Fournisseurs et modèles", ar: "المزوّدون والنماذج" },
            },
            {
              slug: "cli",
              label: "CLI & automation",
              translations: { fr: "CLI et automatisation", ar: "سطر الأوامر والأتمتة" },
            },
            {
              slug: "architecture",
              label: "Architecture",
              translations: { fr: "Architecture", ar: "البنية" },
            },
            {
              slug: "research",
              label: "Engineering notes",
              translations: { fr: "Notes d’ingénierie", ar: "ملاحظات هندسية" },
            },
          ],
        },
        {
          label: "Project",
          translations: { fr: "Projet", ar: "المشروع" },
          items: [
            {
              label: "Releases",
              translations: { fr: "Versions", ar: "الإصدارات" },
              link: "https://github.com/dekukoda41/ultron/releases",
            },
            {
              label: "Contributing",
              translations: { fr: "Contribuer", ar: "المساهمة" },
              link: "https://github.com/dekukoda41/ultron/blob/main/CONTRIBUTING.md",
            },
            {
              label: "Security",
              translations: { fr: "Sécurité", ar: "الأمان" },
              link: "https://github.com/dekukoda41/ultron/security/policy",
            },
            {
              label: "Support",
              translations: { fr: "Support", ar: "الدعم" },
              link: "https://github.com/dekukoda41/ultron/blob/main/SUPPORT.md",
            },
          ],
        },
      ],
      head: [
        { tag: "meta", attrs: { property: "og:type", content: "website" } },
        { tag: "meta", attrs: { name: "theme-color", content: "#07090d" } },
        { tag: "meta", attrs: { property: "og:image", content: ogImage } },
        {
          tag: "meta",
          attrs: { property: "og:image:width", content: "1200" },
        },
        {
          tag: "meta",
          attrs: { property: "og:image:height", content: "630" },
        },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
        { tag: "meta", attrs: { name: "twitter:image", content: ogImage } },
        {
          tag: "meta",
          attrs: { name: "referrer", content: "strict-origin-when-cross-origin" },
        },
      ],
    }),
  ],
});
