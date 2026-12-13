window.addEventListener("DOMContentLoaded", () => {
  const dataEl = document.getElementById("content-data");
  if (!dataEl) return;

  let data;
  try {
    data = JSON.parse(dataEl.textContent || "{}");
  } catch {
    return;
  }

  const STATE_KEY = "zolarwind:explore-state";
  const allItems = [...(data.posts || []), ...(data.pages || [])];
  const tags = data.tags || [];

  const tabs = document.querySelectorAll(".explore-tab");
  const viewGraph = document.getElementById("view-graph");
  const viewGrid = document.getElementById("view-grid");
  const viewTimeline = document.getElementById("view-timeline");
  const filterInput = document.getElementById("explore-filter");
  const sectionSelect = document.getElementById("explore-section-filter");
  const featureSelect = document.getElementById("explore-feature-filter");
  const resetBtn = document.getElementById("explore-reset");
  const countEl = document.getElementById("explore-count");
  const gridContainer = document.getElementById("explore-grid-container");
  const timelineContainer = document.getElementById("explore-timeline-container");
  const graphSvg = document.getElementById("content-graph-svg");

  const inspectorTitle = document.getElementById("inspector-title");
  const inspectorDesc = document.getElementById("inspector-desc");
  const inspectorMeta = document.getElementById("inspector-meta");
  const inspectorConn = document.getElementById("inspector-connections");
  const inspectorActions = document.getElementById("inspector-actions");
  const inspectorLink = document.getElementById("inspector-link");

  const loadState = () => {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };

  const saveState = (state) => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  };

  const state = {
    view: "graph",
    query: "",
    section: "all",
    feature: "all",
    selectedId: data.posts?.[0]?.id || null,
    ...loadState(),
  };

  if (filterInput) filterInput.value = state.query;
  if (sectionSelect) sectionSelect.value = state.section;
  if (featureSelect) featureSelect.value = state.feature;

  const getFilteredItems = () => {
    const q = state.query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (state.section !== "all" && item.section !== state.section) return false;
      if (state.feature !== "all" && !item[state.feature]) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${(item.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  };

  const featureBadgesHtml = (item) => {
    const badges = [];
    if (item.math) badges.push(`<span class="badge badge-primary text-xs">KaTeX</span>`);
    if (item.diagram) badges.push(`<span class="badge badge-ok text-xs">Mermaid</span>`);
    if (item.audio) badges.push(`<span class="badge badge-neutral text-xs">Audio</span>`);
    if (item.interactive) badges.push(`<span class="badge badge-warn text-xs">Interactive</span>`);
    return badges.join("");
  };

  const switchView = (viewName) => {
    state.view = viewName;
    saveState(state);
    tabs.forEach((tab) => {
      const active = tab.dataset.view === viewName;
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    viewGraph.classList.toggle("hidden", viewName !== "graph");
    viewGrid.classList.toggle("hidden", viewName !== "grid");
    viewTimeline.classList.toggle("hidden", viewName !== "timeline");
  };

  const updateInspector = (node) => {
    if (!node) return;
    state.selectedId = node.id;
    saveState(state);

    inspectorTitle.textContent = node.label || node.title || "Node";
    inspectorDesc.textContent = node.description || "Section or tag grouping in Zolarwind content.";

    const metaParts = [];
    if (node.section) metaParts.push(`<span class="badge badge-neutral text-xs">${node.section}</span>`);
    if (node.words) metaParts.push(`<span class="badge badge-neutral text-xs">${node.words} words</span>`);
    if (node.readingTime) metaParts.push(`<span class="badge badge-neutral text-xs">${node.readingTime} min read</span>`);
    metaParts.push(featureBadgesHtml(node));
    if (node.tags && node.tags.length) {
      node.tags.forEach((t) => {
        metaParts.push(`<span class="badge badge-ok text-xs">#${t}</span>`);
      });
    }
    inspectorMeta.innerHTML = metaParts.join("");

    if (node.neighbors && node.neighbors.length) {
      inspectorConn.textContent = `Connected to: ${node.neighbors.join(", ")}`;
    } else {
      inspectorConn.textContent = "";
    }

    if (node.url) {
      inspectorLink.href = node.url;
      inspectorActions.classList.remove("hidden");
    } else {
      inspectorActions.classList.add("hidden");
    }
  };

  const renderGraph = (filtered) => {
    if (!graphSvg) return;
    graphSvg.innerHTML = "";

    const cx = 400;
    const cy = 250;
    const visibleIds = new Set(filtered.map((i) => i.id));

    const nodes = [];
    const edges = [];

    // Root hub
    nodes.push({
      id: "__root__",
      label: "Content",
      x: cx,
      y: cy,
      r: 22,
      kind: "root",
      description: `Root of ${allItems.length} content items across Blog and Pages.`,
      neighbors: ["Blog", "Pages"],
    });

    const blogItems = filtered.filter((i) => i.section === "blog");
    const pageItems = filtered.filter((i) => i.section === "pages");

    // Place blog items on left/top-left arc, page items on right arc, tags on outer ring
    blogItems.forEach((item, idx) => {
      const angle = Math.PI * 0.65 + (idx / Math.max(1, blogItems.length - 1)) * Math.PI * 0.9;
      const dist = 145;
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      nodes.push({
        ...item,
        label: item.title,
        x,
        y,
        r: 14,
        kind: "blog",
        neighbors: item.tags || [],
      });
      edges.push({ from: "__root__", to: item.id });
    });

    pageItems.forEach((item, idx) => {
      const angle = -Math.PI * 0.4 + (idx / Math.max(1, pageItems.length - 1)) * Math.PI * 0.8;
      const dist = 155;
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      nodes.push({
        ...item,
        label: item.title,
        x,
        y,
        r: 11,
        kind: "pages",
        neighbors: [],
      });
      edges.push({ from: "__root__", to: item.id });
    });

    // Tags linked to visible posts
    const activeTags = tags.filter((t) =>
      blogItems.some((p) => (p.tags || []).includes(t.name))
    );
    activeTags.forEach((tag, idx) => {
      const angle = Math.PI * 0.55 + (idx / Math.max(1, activeTags.length - 1 || 1)) * Math.PI * 1.1;
      const dist = 225;
      const x = Math.max(60, Math.min(740, cx + Math.cos(angle) * dist));
      const y = Math.max(40, Math.min(460, cy + Math.sin(angle) * dist));
      const tagId = `tag:${tag.name}`;
      nodes.push({
        id: tagId,
        label: `#${tag.name}`,
        url: tag.url,
        description: `${tag.count} article(s) tagged with "${tag.name}".`,
        x,
        y,
        r: 10,
        kind: "tag",
        neighbors: blogItems.filter((p) => (p.tags || []).includes(tag.name)).map((p) => p.title),
      });
      blogItems.forEach((p) => {
        if ((p.tags || []).includes(tag.name)) {
          edges.push({ from: p.id, to: tagId });
        }
      });
    });

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const ns = "http://www.w3.org/2000/svg";

    // Draw edges
    edges.forEach((e) => {
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) return;
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", a.x.toFixed(1));
      line.setAttribute("y1", a.y.toFixed(1));
      line.setAttribute("x2", b.x.toFixed(1));
      line.setAttribute("y2", b.y.toFixed(1));
      const highlighted = e.from === state.selectedId || e.to === state.selectedId;
      line.setAttribute("stroke", highlighted ? "var(--color-primary-400)" : "var(--color-neutral-700)");
      line.setAttribute("stroke-width", highlighted ? "2" : "1");
      line.setAttribute("stroke-opacity", highlighted ? "0.9" : "0.55");
      graphSvg.appendChild(line);
    });

    const colorForKind = (kind) => {
      if (kind === "blog") return "var(--color-primary-500)";
      if (kind === "tag") return "var(--color-ok-500)";
      if (kind === "pages") return "var(--color-warn-500)";
      return "var(--color-neutral-200)";
    };

    // Draw nodes
    nodes.forEach((n) => {
      const g = document.createElementNS(ns, "g");
      g.style.cursor = "pointer";
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", n.label);

      const isSelected = n.id === state.selectedId;
      const circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", n.x.toFixed(1));
      circle.setAttribute("cy", n.y.toFixed(1));
      circle.setAttribute("r", String(isSelected ? n.r + 3 : n.r));
      circle.setAttribute("fill", colorForKind(n.kind));
      circle.setAttribute("stroke", isSelected ? "var(--color-neutral-50)" : "var(--color-neutral-950)");
      circle.setAttribute("stroke-width", isSelected ? "3" : "2");

      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", n.x.toFixed(1));
      text.setAttribute("y", (n.y + n.r + 14).toFixed(1));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("fill", "var(--color-neutral-200)");
      text.setAttribute("font-size", n.kind === "root" ? "12" : "10.5");
      text.setAttribute("font-weight", isSelected ? "700" : "500");
      const shortLabel = n.label.length > 22 ? `${n.label.slice(0, 20)}…` : n.label;
      text.textContent = shortLabel;

      g.appendChild(circle);
      g.appendChild(text);

      const selectNode = () => {
        updateInspector(n);
        renderGraph(filtered);
      };
      g.addEventListener("click", selectNode);
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          selectNode();
        }
      });

      graphSvg.appendChild(g);
    });

    const selectedNode = nodeMap.get(state.selectedId) || nodeMap.get(filtered[0]?.id) || nodeMap.get("__root__");
    if (selectedNode) updateInspector(selectedNode);
    void visibleIds;
  };

  const renderGrid = (filtered) => {
    if (!gridContainer) return;
    if (!filtered.length) {
      gridContainer.innerHTML = `<p class="col-span-full text-center py-8 text-neutral-400">No matching content items.</p>`;
      return;
    }
    gridContainer.innerHTML = filtered
      .map(
        (item) => `
      <article class="flex flex-col rounded-lg overflow-hidden bg-neutral-900 border border-neutral-800 hover:border-primary-600/70 transition">
        <a href="${item.url}" class="block">
          <img src="${item.image}" alt="${item.title}" loading="lazy" class="block aspect-[16/9] w-full object-cover" />
        </a>
        <div class="flex-1 p-5 flex flex-col justify-between">
          <div>
            <div class="flex flex-wrap gap-1.5 mb-2">
              <span class="badge badge-neutral text-xs">${item.section}</span>
              ${featureBadgesHtml(item)}
            </div>
            <a href="${item.url}" class="block">
              <h3 class="text-lg font-semibold text-neutral-100 hover:text-primary-400 transition">${item.title}</h3>
            </a>
            <p class="mt-2 text-sm text-neutral-400">${item.description || "No description"}</p>
          </div>
          <div class="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400 tabular-nums">
            <span>${item.words} words</span>
            <span>${item.readingTime} min read</span>
          </div>
        </div>
      </article>`
      )
      .join("");
  };

  const renderTimeline = (filtered) => {
    if (!timelineContainer) return;
    const dated = filtered.filter((i) => i.date).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!dated.length) {
      timelineContainer.innerHTML = `<p class="text-center py-8 text-neutral-400">No dated articles match the current filter.</p>`;
      return;
    }
    const maxWords = Math.max(1, ...dated.map((i) => i.words || 1));
    timelineContainer.innerHTML = dated
      .map((item) => {
        const barPct = Math.max(8, Math.round(((item.words || 1) / maxWords) * 100));
        return `
      <div class="rounded-lg border border-neutral-800 bg-neutral-900 p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <time class="text-xs font-mono text-primary-400">${item.date}</time>
            <h3 class="text-lg font-semibold text-neutral-100">
              <a href="${item.url}" class="hover:text-primary-400 transition">${item.title}</a>
            </h3>
          </div>
          <div class="flex flex-wrap gap-1.5">${featureBadgesHtml(item)}</div>
        </div>
        <p class="mt-2 text-sm text-neutral-400">${item.description}</p>
        <div class="mt-3 flex items-center gap-3 text-xs text-neutral-400 tabular-nums">
          <div class="flex-1 h-2 rounded-full bg-neutral-800 overflow-hidden">
            <div class="h-full rounded-full bg-primary-500" style="width: ${barPct}%"></div>
          </div>
          <span class="shrink-0">${item.words} words &middot; ${item.readingTime} min</span>
        </div>
      </div>`;
      })
      .join("");
  };

  const renderAll = () => {
    const filtered = getFilteredItems();
    if (countEl) {
      countEl.textContent = `${filtered.length} of ${allItems.length} items`;
    }
    renderGraph(filtered);
    renderGrid(filtered);
    renderTimeline(filtered);
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  if (filterInput) {
    filterInput.addEventListener("input", () => {
      state.query = filterInput.value;
      saveState(state);
      renderAll();
    });
  }
  if (sectionSelect) {
    sectionSelect.addEventListener("change", () => {
      state.section = sectionSelect.value;
      saveState(state);
      renderAll();
    });
  }
  if (featureSelect) {
    featureSelect.addEventListener("change", () => {
      state.feature = featureSelect.value;
      saveState(state);
      renderAll();
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.query = "";
      state.section = "all";
      state.feature = "all";
      if (filterInput) filterInput.value = "";
      if (sectionSelect) sectionSelect.value = "all";
      if (featureSelect) featureSelect.value = "all";
      saveState(state);
      renderAll();
    });
  }

  switchView(state.view);
  renderAll();
});
