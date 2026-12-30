// Apply the saved theme and language before first paint so the shell never
// flashes the opposite theme or a left-to-right layout for Arabic users.
(function () {
  try {
    var stored = localStorage.getItem("ultron.theme");
    var theme =
      stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
    if (theme === "system") {
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;

    var lang = localStorage.getItem("ultron.language");
    if (lang !== "en" && lang !== "fr" && lang !== "ar") {
      var nav = (navigator.language || "en").toLowerCase();
      lang = nav.indexOf("fr") === 0 ? "fr" : nav.indexOf("ar") === 0 ? "ar" : "en";
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.lang = lang;
    if (lang === "ar") document.documentElement.classList.add("rtl");
  } catch (e) {
    /* storage unavailable — defaults in the stylesheet apply */
  }
})();
