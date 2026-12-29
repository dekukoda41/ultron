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
      logo: { src: "./src/assets/icon.svg", alt: "ULTRON" },
      favicon: "/icon.svg",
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
          items: [
            { label: "Overview", link: "/" },
            { slug: "guide" },
            { slug: "providers" },
            { slug: "cli" },
            { slug: "architecture" },
            { slug: "research" },
          ],
        },
        {
          label: "Project",
          items: [
            {
              label: "Releases",
              link: "https://github.com/dekukoda41/ultron/releases",
            },
            {
              label: "Contributing",
              link: "https://github.com/dekukoda41/ultron/blob/main/CONTRIBUTING.md",
            },
            {
              label: "Security",
              link: "https://github.com/dekukoda41/ultron/security/policy",
            },
            {
              label: "Support",
              link: "https://github.com/dekukoda41/ultron/blob/main/SUPPORT.md",
            },
          ],
        },
      ],
      head: [
        { tag: "meta", attrs: { property: "og:type", content: "website" } },
        { tag: "meta", attrs: { name: "theme-color", content: "#0b0b0d" } },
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
