/// <reference types="astro/client" />

declare module "virtual:starlight/components/*" {
  import type { AstroComponentFactory } from "astro/runtime/server/index.js";

  const Component: AstroComponentFactory;
  export default Component;
}
