const STORAGE_PREFIX = "zolarwind";
const THEME_STORAGE_KEY = "color-scheme";
const SCROLL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const htmlElement = document.documentElement;
const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const safeStorage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  },
};

const getSystemScheme = () => (darkMediaQuery.matches ? "dark" : "light");

const getRenderedScheme = () => {
  const stored = safeStorage.get(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : getSystemScheme();
};

const applyColorScheme = () => {
  const stored = safeStorage.get(THEME_STORAGE_KEY);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored === "light" || stored === "dark" ? stored : "light dark";
  }
  const resolved = getRenderedScheme();
  htmlElement.setAttribute("data-theme", resolved);

  const lightHighlight = document.getElementById("code-highlighting-light");
  const darkHighlight = document.getElementById("code-highlighting-dark");
  if (lightHighlight && darkHighlight) {
    const useDark = resolved === "dark";
    lightHighlight.disabled = useDark;
    darkHighlight.disabled = !useDark;
  }
};

// Apply immediately on script execution
applyColorScheme();

darkMediaQuery.addEventListener("change", () => {
  // Never erase a user-pinned scheme; only re-resolve when following system
  applyColorScheme();
});

window.addEventListener("storage", (event) => {
  if (event.key === THEME_STORAGE_KEY) {
    applyColorScheme();
  }
});

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

window.addEventListener("DOMContentLoaded", () => {
  // Re-sync highlight stylesheets once <head> links are parsed
  applyColorScheme();

  // 1. Two-state color-scheme toggle
  const themeToggle = document.getElementById("theme-toggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const current = getRenderedScheme();
      const target = current === "dark" ? "light" : "dark";
      if (target === getSystemScheme()) {
        safeStorage.remove(THEME_STORAGE_KEY);
      } else {
        safeStorage.set(THEME_STORAGE_KEY, target);
      }
      applyColorScheme();
    });
  }

  // 2. Swipeable mobile navigation drawer (<dialog>)
  const drawer = document.getElementById("mobile-drawer");
  const openBtn = document.getElementById("drawer-open");
  const closeBtn = document.getElementById("drawer-close");
  if (drawer && openBtn && closeBtn) {
    const scroller = drawer.querySelector(".Drawer-scroller");
    const sheet = drawer.querySelector(".Drawer-sheet");

    const openDrawer = async () => {
      drawer.showModal();
      if (!CSS.supports("scroll-initial-target", "nearest")) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        );
      }
      scroller.scrollTo({ left: 0, behavior: "auto" });
    };

    const closeDrawer = () => {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
    };

    if (!CSS.supports("animation-timeline: scroll()")) {
      scroller.addEventListener("scroll", () => {
        const width = sheet.offsetWidth || 1;
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
        drawer.style.setProperty("--drawer-backdrop", String(ratio));
      });
    }

    const visibleThreshold = Math.min(0.05, 1 / Math.max(window.innerWidth, 320));
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && drawer.open) {
          drawer.close();
          openBtn.setAttribute("aria-expanded", "false");
        } else if (entry.intersectionRatio >= 0.99 && drawer.open) {
          openBtn.setAttribute("aria-expanded", "true");
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.99] }
    );
    observer.observe(sheet);

    openBtn.addEventListener("click", openDrawer);
    closeBtn.addEventListener("click", closeDrawer);

    drawer.addEventListener("click", (event) => {
      if (!sheet.contains(event.target)) {
        closeDrawer();
      }
    });

    drawer.addEventListener("cancel", (event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    });

    // Close drawer when navigating via a link inside it
    sheet.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        if (drawer.open) drawer.close();
        openBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  // 3. Accessible copy button for code blocks
  const buildClipboardSvg = (title) =>
    `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-5"><title>${title}</title><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z" /></svg>`;
  const buildOkSvg = (title) =>
    `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-5 text-ok-400"><title>${title}</title><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>`;
  const buildErrorSvg = (title) =>
    `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-5 text-fail-400"><title>${title}</title><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" /></svg>`;

  document.querySelectorAll("article.prose pre").forEach((pre) => {
    const code = pre.querySelector("code");
    const article = pre.closest("article");
    const copyLabel = article?.dataset.clipboardCopy || "Copy to clipboard";
    const copiedLabel = article?.dataset.clipboardCopied || "Copied to clipboard";
    const errorLabel = article?.dataset.clipboardError || "Error copying to clipboard";

    if (code && navigator?.clipboard?.writeText) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", copyLabel);
      button.title = copyLabel;
      button.className =
        "p-1.5 text-neutral-400 cursor-pointer hover:text-neutral-100 rounded-md absolute top-2 end-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400 transition";
      button.innerHTML = buildClipboardSvg(copyLabel);

      pre.style.position = "relative";
      pre.appendChild(button);

      button.addEventListener("click", () => {
        navigator.clipboard
          .writeText(code.textContent || "")
          .then(() => {
            button.innerHTML = buildOkSvg(copiedLabel);
            button.setAttribute("aria-label", copiedLabel);
            setTimeout(() => {
              button.innerHTML = buildClipboardSvg(copyLabel);
              button.setAttribute("aria-label", copyLabel);
            }, 2000);
          })
          .catch(() => {
            button.innerHTML = buildErrorSvg(errorLabel);
            button.setAttribute("aria-label", errorLabel);
          });
      });
    }
  });

  // 4. Local state persistence: page scroll position + reading progress + back-to-top
  const scrollKey = `${STORAGE_PREFIX}:scroll:${window.location.pathname}`;
  const progressBar = document.getElementById("reading-progress");
  const backToTopBtn = document.getElementById("back-to-top");
  const resumeToast = document.getElementById("resume-toast");
  const resumeToastText = document.getElementById("resume-toast-text");
  const resumeToastTop = document.getElementById("resume-toast-top");
  const resumeToastDismiss = document.getElementById("resume-toast-dismiss");
  const hasArticle = Boolean(document.querySelector("article.prose"));

  const getMaxScroll = () =>
    Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  const updateScrollUI = () => {
    const y = window.scrollY;
    const maxScroll = getMaxScroll();
    if (progressBar && hasArticle) {
      const pct = Math.min(100, Math.max(0, (y / maxScroll) * 100));
      progressBar.style.width = `${pct.toFixed(1)}%`;
    }
    if (backToTopBtn) {
      backToTopBtn.hidden = y < 400;
    }
  };

  const saveScrollPosition = () => {
    const y = Math.round(window.scrollY);
    if (y <= 40) {
      safeStorage.remove(scrollKey);
      return;
    }
    const maxScroll = getMaxScroll();
    const pct = Math.min(100, Math.max(1, Math.round((y / maxScroll) * 100)));
    safeStorage.set(scrollKey, JSON.stringify({ y, pct, ts: Date.now() }));
  };

  let scrollTimer = null;
  window.addEventListener(
    "scroll",
    () => {
      updateScrollUI();
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(saveScrollPosition, 200);
    },
    { passive: true }
  );

  window.addEventListener("pagehide", saveScrollPosition);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveScrollPosition();
    }
  });

  // Restore scroll position if no URL hash is present
  if (!window.location.hash) {
    const rawSaved = safeStorage.get(scrollKey);
    if (rawSaved) {
      try {
        const parsed = JSON.parse(rawSaved);
        const fresh = parsed && typeof parsed.y === "number" && Date.now() - (parsed.ts || 0) < SCROLL_TTL_MS;
        if (fresh && parsed.y > 120) {
          requestAnimationFrame(() => {
            window.scrollTo({ top: parsed.y, behavior: "instant" });
            updateScrollUI();
            if (resumeToast && resumeToastText) {
              resumeToastText.textContent = `Resumed at ${parsed.pct || 0}%`;
              resumeToast.hidden = false;
              setTimeout(() => {
                resumeToast.hidden = true;
              }, 6000);
            }
          });
        }
      } catch {
        safeStorage.remove(scrollKey);
      }
    }
  }

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: reducedMotionQuery.matches ? "auto" : "smooth",
    });
    safeStorage.remove(scrollKey);
    if (resumeToast) resumeToast.hidden = true;
  };

  if (backToTopBtn) backToTopBtn.addEventListener("click", scrollToTop);
  if (resumeToastTop) resumeToastTop.addEventListener("click", scrollToTop);
  if (resumeToastDismiss && resumeToast) {
    resumeToastDismiss.addEventListener("click", () => {
      resumeToast.hidden = true;
    });
  }

  updateScrollUI();

  // 5. Local state persistence: <audio> and <video> playback position
  document.querySelectorAll("audio, video").forEach((media) => {
    const src =
      media.currentSrc ||
      media.getAttribute("src") ||
      media.querySelector("source")?.getAttribute("src");
    if (!src) return;

    const mediaKey = `${STORAGE_PREFIX}:media:${src}`;
    let restored = false;

    const restoreMedia = () => {
      if (restored) return;
      restored = true;
      const raw = safeStorage.get(mediaKey);
      if (!raw) return;
      try {
        const data = JSON.parse(raw);
        const t = Number(data?.time || 0);
        if (t > 1 && (!media.duration || t < media.duration - 2)) {
          media.currentTime = t;
          const wrapper = media.closest(".audio-player") || media.parentElement;
          if (wrapper && !wrapper.querySelector(".media-resume-badge")) {
            const badge = document.createElement("div");
            badge.className = "media-resume-badge mt-1.5 text-xs text-primary-400";
            badge.textContent = `Resumed at ${formatDuration(t)}`;
            wrapper.appendChild(badge);
          }
        }
      } catch {
        safeStorage.remove(mediaKey);
      }
    };

    if (media.readyState >= 1) {
      restoreMedia();
    } else {
      media.addEventListener("loadedmetadata", restoreMedia, { once: true });
    }

    let lastSavedAt = 0;
    const saveMedia = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSavedAt < 1000) return;
      lastSavedAt = now;
      if (media.currentTime > 1 && (!media.duration || media.currentTime < media.duration - 2)) {
        safeStorage.set(mediaKey, JSON.stringify({ time: media.currentTime, ts: now }));
      }
    };

    media.addEventListener("timeupdate", () => saveMedia(false));
    media.addEventListener("pause", () => saveMedia(true));
    media.addEventListener("ended", () => safeStorage.remove(mediaKey));
    window.addEventListener("pagehide", () => saveMedia(true));
  });

  // 6. Keyboard shortcut '/' to jump to search
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }
    const searchLink = document.querySelector('a[href*="/pages/search/"]');
    if (searchLink) {
      event.preventDefault();
      window.location.href = searchLink.getAttribute("href");
    }
  });
});
