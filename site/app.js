(() => {
  const header = document.getElementById("site-header");
  const toggle = document.getElementById("menu-toggle");
  const nav = document.getElementById("site-nav");

  const onScroll = () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 24);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const setMenu = (open) => {
    if (!toggle || !nav) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    nav.classList.toggle("is-open", open);
  };

  toggle?.addEventListener("click", () => {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });

  nav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenu(false));
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle?.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      toggle.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 860) setMenu(false);
  });

  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && reveals.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    reveals.forEach((el, index) => {
      el.style.transitionDelay = `${Math.min(index % 4, 3) * 55}ms`;
      observer.observe(el);
    });
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  const copyButton = document.getElementById("copy-command");
  copyButton?.addEventListener("click", async () => {
    const command = copyButton.dataset.command ?? "";
    if (!command) return;
    const previous = copyButton.textContent;
    try {
      await navigator.clipboard.writeText(command);
      copyButton.textContent = "Copied ✓";
    } catch {
      const field = document.createElement("textarea");
      field.value = command;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        document.execCommand("copy");
        copyButton.textContent = "Copied ✓";
      } catch {
        copyButton.textContent = "Copy failed";
      }
      field.remove();
    }
    window.setTimeout(() => {
      copyButton.textContent = previous;
    }, 1800);
  });

  // Enhance the download panel with real release assets when the public GitHub
  // API is reachable. The static release-page link stays as a fallback.
  const assetList = document.getElementById("asset-list");
  if (assetList) {
    const repo = "dekukoda41/ultron";
    const version = "v0.0.1-beta";
    const renderAssets = (release) => {
      const assets = Array.isArray(release?.assets) ? release.assets : [];
      if (assets.length === 0) {
        assetList.innerHTML =
          '<a class="asset-link" href="https://github.com/' +
          repo +
          '/releases/tag/' +
          version +
          '" target="_blank" rel="noreferrer">Open release page ↗</a>';
        return;
      }
      assetList.replaceChildren();
      for (const asset of assets) {
        if (!asset?.browser_download_url || !asset?.name) continue;
        const link = document.createElement("a");
        link.className = "asset-link";
        link.href = asset.browser_download_url;
        link.target = "_blank";
        link.rel = "noreferrer";
        const name = document.createElement("span");
        name.textContent = asset.name;
        const size = document.createElement("small");
        if (typeof asset.size === "number") {
          size.textContent =
            asset.size > 1024 * 1024
              ? `${(asset.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(asset.size / 1024))} KB`;
        }
        link.append(name, size);
        assetList.appendChild(link);
      }
    };

    fetch(`https://api.github.com/repos/${repo}/releases/tags/${version}`, {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("release"))))
      .then((release) => {
        if (release?.html_url) {
          const link = document.getElementById("release-link");
          if (link) link.href = release.html_url;
        }
        if (release?.tag_name) {
          const label = document.getElementById("release-version");
          if (label) label.textContent = release.tag_name;
        }
        renderAssets(release);
      })
      .catch(() => {
        assetList.innerHTML =
          '<a class="asset-link" href="https://github.com/' +
          repo +
          '/releases/tag/' +
          version +
          '" target="_blank" rel="noreferrer">Open release page ↗</a>';
      });
  }

  const year = document.getElementById("footer-year");
  if (year) year.textContent = `© ${new Date().getFullYear()}`;
})();
