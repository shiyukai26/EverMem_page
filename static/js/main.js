(function () {
  "use strict";
  const SITE = window.SITE;
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") node.textContent = v;
      else if (k === "class") node.className = v;
      else node.setAttribute(k, v);
    }
    for (const c of [].concat(children)) if (c != null) node.append(c);
    return node;
  };
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const f3 = (v) => (v == null ? "–" : v.toFixed(3));

  /* ===================== Shared: tooltip and bar rows ===================== */
  const tip = el("div", { class: "tip", role: "tooltip" });
  document.body.append(tip);
  const showTip = (e, text) => {
    tip.textContent = text; tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; tip.classList.add("on");
  };
  const hideTip = () => tip.classList.remove("on");

  // One metric: a label, then one labelled bar per method. EverMem in red, baselines in gray; the method name and the
  // value are printed on every row, so the colour only marks which row is ours.
  function metricBlock(label, hint, entries, digits = 3) {
    const rows = entries.map(([name, v, ours]) => {
      const fill = el("span", { class: "fill" });
      const row = el("div", { class: `row${ours ? " ours" : ""}${v == null ? " na" : ""}` }, [
        el("span", { text: name }), el("span", { class: "track" }, fill),
        el("span", { class: "v", text: v == null ? "–" : v.toFixed(digits) })]);
      if (v != null) {
        row.addEventListener("mousemove", (e) => showTip(e, `${name} · ${label}: ${v.toFixed(digits)}`));
        row.addEventListener("mouseleave", hideTip);
        requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${Math.max(1, v * 100)}%`; }));
      }
      return row;
    });
    return el("div", { class: "metric" }, [
      el("div", { class: "m" }, [label, hint ? el("small", { text: hint }) : null]), el("div", { class: "rows" }, rows)]);
  }

  /* ===================== Results (paper Table 1 and 2) ===================== */
  const P = SITE.paper;
  const METHOD_ORDER = ["EverMem", "StoryEngine", "MovieAgent"];
  const REVISIT = ["Edit-R", "Edit-P", "ID-Char", "ID-Obj", "ID-Loc", "OES-Tgt", "OES-Ctrl"];
  const BASIC = ["DD", "Aes.", "VQA-G", "VQA-S", "Intra-Cons", "Intra-MS"];
  const HINT = {
    "Edit-R": "edit realized", "Edit-P": "edit persists", "ID-Char": "character identity", "ID-Obj": "object identity",
    "ID-Loc": "location identity", "OES-Tgt": "off-screen target", "OES-Ctrl": "off-screen control", "DD": "dynamic degree",
    "Aes.": "aesthetic quality", "VQA-G": "story alignment", "VQA-S": "shot alignment", "Intra-Cons": "within a shot",
    "Intra-MS": "motion smoothness",
  };

  function renderSubset(name) {
    const data = P.table1[name];
    const col = (m) => P.table1_cols.indexOf(m);
    const block = (metrics) => metrics.map((m) =>
      metricBlock(m, HINT[m], METHOD_ORDER.map((meth) => [meth, data[meth][col(m)], meth === "EverMem"])));
    $("revisit-bars").replaceChildren(...block(REVISIT.filter((m) => data.EverMem[col(m)] != null)));
    $("basic-bars").replaceChildren(...block(BASIC));
    document.querySelectorAll("#subset-tabs button").forEach((b) =>
      b.setAttribute("aria-selected", b.dataset.id === name ? "true" : "false"));
  }
  $("subset-tabs").replaceChildren(...Object.keys(P.table1).map((name) => {
    const b = el("button", { type: "button", role: "tab", "data-id": name, text: name });
    b.addEventListener("click", () => renderSubset(name));
    return b;
  }));
  renderSubset("All");

  // Full Table 1: one block of rows per subset, best value per subset and column in bold red.
  (function table1() {
    const groups = [["Basic", 3], ["Intra-shot", 3], ["Cross-scene revisit", 7]];
    const head = el("thead", {}, [
      el("tr", { class: "grp" }, [el("th"), ...groups.map(([g, n]) => el("th", { colspan: n, text: g }))]),
      el("tr", {}, [el("th", { text: "Method" }), ...P.table1_cols.map((c) => el("th", { text: c }))])]);
    const body = el("tbody");
    for (const [subset, data] of Object.entries(P.table1)) {
      body.append(el("tr", { class: "subset" }, el("td", { colspan: P.table1_cols.length + 1, text: subset })));
      const best = P.table1_cols.map((_, i) => Math.max(...METHOD_ORDER.map((m) => data[m][i] ?? -1)));
      ["MovieAgent", "StoryEngine", "EverMem"].forEach((m) => body.append(el("tr", { class: m === "EverMem" ? "ours" : "" }, [
        el("td", { text: m }),
        ...data[m].map((v, i) => el("td", { class: v != null && v === best[i] ? "best" : "", text: f3(v) }))])));
    }
    $("table1").replaceChildren(head, body);
  })();

  (function table2() {
    const best = P.table2_cols.map((_, i) => Math.max(...P.table2.map(([, v]) => v[i])));
    $("table2").replaceChildren(
      el("thead", {}, el("tr", {}, [el("th", { text: "Configuration" }), ...P.table2_cols.map((c) => el("th", { text: c }))])),
      el("tbody", {}, P.table2.map(([name, vals], r) => el("tr", { class: r === P.table2.length - 1 ? "ours" : "" }, [
        el("td", { text: name }), ...vals.map((v, i) => el("td", { class: v === best[i] ? "best" : "", text: f3(v) }))]))));
  })();

  /* ===================== Shot strip (demo films and comparisons) ===================== */
  function shotStrip(list, shots, onPick) {
    list.replaceChildren(...shots.map((shot, i) => {
      const button = el("button", {
        type: "button", class: shot.revisit ? "revisit" : "",
        title: `Shot ${i + 1} · ${shot.place}${shot.revisit ? " (revisit)" : ""}${shot.cont ? " (continues)" : ""}`,
      }, [el("span", { class: "n", text: `Shot ${i + 1}` }), el("span", { class: "p", text: shot.place }),
          el("span", { class: "bar" })]);
      button.addEventListener("click", () => onPick(i));
      return el("li", {}, button);
    }));
    let current = -1;
    return function update(index, fraction) {
      const buttons = list.querySelectorAll("button");
      if (index !== current) {
        buttons.forEach((b, i) => {
          b.setAttribute("aria-current", i === index ? "true" : "false");
          b.querySelector(".bar").style.width = i < index ? "100%" : "0";
        });
        current = index;
      }
      if (buttons[index]) buttons[index].querySelector(".bar").style.width = `${Math.min(100, fraction * 100)}%`;
    };
  }
  // Shots are equal length, so a time maps to a shot by its share of the clip.
  function shotAt(time, duration, count) {
    if (!duration) return [0, 0];
    const len = duration / count;
    const index = Math.min(count - 1, Math.floor(time / len));
    return [index, (time - index * len) / len];
  }
  const placeText = (shot) => shot.place + (shot.revisit ? " ↺" : "");

  /* ===================== Demo films (section currently left out of the page) ===================== */
  const demoVideo = $("demo-video") || document.createElement("video");
  const hasFilms = !!$("demo-cards");
  let demo = null, demoUpdate = null, demoShot = -1;

  function showDemoShot(index) {
    if (index === demoShot) return;
    demoShot = index;
    $("demo-shot-num").textContent = index + 1;
    $("demo-shot-place").textContent = placeText(demo.shots[index]);
    $("demo-prompt").textContent = demo.shots[index].prompt;
  }
  function loadDemo(d, autoplay) {
    demo = d; demoShot = -1;
    demoVideo.poster = `assets/videos/demo/${d.file}.jpg`;
    demoVideo.src = `assets/videos/demo/${d.file}.mp4`;
    $("demo-count").textContent = `Film ${SITE.demos.indexOf(d) + 1} of ${SITE.demos.length} · ${d.shots.length} shots · ${fmt(d.shots.length * 8)}`;
    $("demo-title").textContent = d.title;
    $("demo-logline").textContent = d.logline;
    $("demo-watch").textContent = d.watch;
    demoUpdate = shotStrip($("demo-shots"), d.shots, (i) => {
      if (!demoVideo.duration) return;
      demoVideo.currentTime = (demoVideo.duration / d.shots.length) * i + 0.05;
      demoVideo.play();
    });
    demoUpdate(0, 0);
    showDemoShot(0);
    document.querySelectorAll("#demo-cards .film-card").forEach((c) =>
      c.setAttribute("aria-selected", c.dataset.id === d.id ? "true" : "false"));
    if (autoplay) demoVideo.play().catch(() => {});
  }
  demoVideo.addEventListener("timeupdate", () => {
    if (!demo) return;
    const [i, f] = shotAt(demoVideo.currentTime, demoVideo.duration, demo.shots.length);
    demoUpdate(i, f);
    showDemoShot(i);
  });
  if (hasFilms) $("demo-cards").replaceChildren(...SITE.demos.map((d) => {
    const card = el("button", { type: "button", class: "film-card", role: "tab", "data-id": d.id }, [
      el("span", { class: "thumb" }, [
        el("img", { src: `assets/videos/demo/${d.file}.jpg`, alt: "", loading: "lazy" }),
        el("span", { class: "len", text: `${d.shots.length} shots · ${fmt(d.shots.length * 8)}` })]),
      el("span", { class: "t", text: d.title })]);
    card.addEventListener("click", () => {
      loadDemo(d, true);
      $("films").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return card;
  }));
  if (hasFilms) loadDemo(SITE.demos[0], false);

  /* ===================== Comparisons ===================== */
  const METHODS = [
    { key: "ours", label: "EverMem", role: "ours" },
    { key: "movieagent", label: "MovieAgent", role: "baseline" },
    { key: "storyengine", label: "StoryEngine", role: "baseline" },
  ];
  const GROUP_INFO = {
    single_character: { lv: "L1", desc: "Realized changes must persist." },
    multi_character: { lv: "L2", desc: "Who holds what, and where it was left." },
    large_scene: { lv: "L3", desc: "Spatial layout under camera motion." },
    dynamic_scene: { lv: "L4", desc: "Processes evolve while unobserved." },
  };
  const grid = $("compare-grid"), playBtn = $("cmp-play"), seek = $("cmp-seek");
  const overview = $("overview-video");
  let cmpCase = null, videos = [], cmpUpdate = null, cmpShot = -1, seeking = false, rate = 2;
  const lead = () => videos[0];
  const playing = () => videos.some((v) => !v.paused);

  function setPlayIcon() {
    const on = playing();
    playBtn.classList.toggle("playing", on);
    playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
  }
  // Each clip has its own length; every video seeks to the same fraction of its own duration.
  function seekAll(fraction) {
    videos.forEach((v) => { if (v.duration) v.currentTime = Math.min(v.duration - 0.05, fraction * v.duration); });
  }
  function seekShot(i) {
    const n = cmpCase.shots.length;
    videos.forEach((v) => { if (v.duration) v.currentTime = (v.duration / n) * i + 0.05; });
  }
  function playAll() {
    const v0 = lead();
    if (v0.duration && v0.currentTime >= v0.duration - 0.1) seekAll(0);
    else if (v0.duration) seekAll(v0.currentTime / v0.duration);
    videos.forEach((v) => { v.playbackRate = rate; v.play().catch(() => {}); });
  }
  function pauseAll() { videos.forEach((v) => v.pause()); }

  function showCmpShot(index) {
    if (index === cmpShot) return;
    cmpShot = index;
    $("cmp-shot-num").textContent = index + 1;
    $("cmp-shot-place").textContent = placeText(cmpCase.shots[index]);
    $("cmp-prompt").textContent = cmpCase.shots[index].prompt;
  }
  function renderScores(c) {
    const rows = c.scores || [];
    $("scores").classList.toggle("empty", !rows.length);
    $("score-rows").replaceChildren(...rows.map((metric) =>
      metricBlock(metric.label, null, METHODS.map((m, i) => [m.label, metric.values[i], m.key === "ours"]), 2)));
  }

  function loadCase(c) {
    pauseAll();
    cmpCase = c; cmpShot = -1;
    $("case-title").textContent = c.title;
    $("case-watch").textContent = c.watch;
    $("case-set").textContent = c.set === "Revisit-Bench" ? "Revisit-Bench · 12 shots" : `Extended set · ${c.shots.length} shots`;
    videos = [];
    grid.replaceChildren(...METHODS.map((m) => {
      const video = el("video", {
        muted: "", playsinline: "", preload: "auto",
        poster: `${c.src}/${m.key}.jpg`,
        src: `${c.src}/${m.key}.mp4`, "aria-label": `${m.label} result`,
      });
      video.muted = true;
      videos.push(video);
      const panel = el("figure", { class: `panel ${m.key}` }, [
        el("div", { class: "vid" }, [video, el("div", { class: "loading", text: "Loading…" })]),
        el("figcaption", {}, [el("i", { class: `sw ${m.key === "ours" ? "ours" : "base"}` }), el("span", { text: m.label }),
          el("span", { class: "role", text: m.role })])]);
      video.addEventListener("waiting", () => panel.classList.add("waiting"));
      video.addEventListener("playing", () => panel.classList.remove("waiting"));
      video.addEventListener("canplay", () => panel.classList.remove("waiting"));
      video.addEventListener("play", () => { setPlayIcon(); overview.pause(); demoVideo.pause(); });
      video.addEventListener("pause", setPlayIcon);
      video.addEventListener("ended", () => { video.pause(); setPlayIcon(); });
      panel.querySelector(".vid").addEventListener("click", () => (playing() ? pauseAll() : playAll()));
      return panel;
    }));
    lead().addEventListener("timeupdate", onCmpTime);
    cmpUpdate = shotStrip($("cmp-shots"), c.shots, (i) => { seekShot(i); if (!playing()) playAll(); });
    cmpUpdate(0, 0);
    showCmpShot(0);
    renderScores(c);
    seek.value = 0;
    setPlayIcon();
    document.querySelectorAll("#case-pills button").forEach((b) =>
      b.setAttribute("aria-selected", b.dataset.id === c.id ? "true" : "false"));
  }
  function onCmpTime() {
    const v0 = lead();
    if (!v0.duration) return;
    if (!seeking) seek.value = Math.round((v0.currentTime / v0.duration) * 1000);
    const [i, f] = shotAt(v0.currentTime, v0.duration, cmpCase.shots.length);
    cmpUpdate(i, f);
    showCmpShot(i);
    // Keep the followers close to the lead's relative position (looser at higher speed, to avoid constant seeking).
    if (!v0.paused) {
      const share = v0.currentTime / v0.duration;
      videos.slice(1).forEach((v) => {
        if (v.duration && !v.ended && Math.abs(v.currentTime - share * v.duration) > 0.25 * Math.max(1, rate)) v.currentTime = share * v.duration;
      });
    }
  }
  playBtn.addEventListener("click", () => (playing() ? pauseAll() : playAll()));
  seek.addEventListener("input", () => { seeking = true; seekAll(seek.value / 1000); });
  seek.addEventListener("change", () => { seeking = false; });
  document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
    rate = Number(b.dataset.rate);
    document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    videos.forEach((v) => { v.playbackRate = rate; });
  }));

  function loadGroup(g) {
    document.querySelectorAll("#group-cards .gcard").forEach((b) =>
      b.setAttribute("aria-selected", b.dataset.id === g.id ? "true" : "false"));
    $("case-pills").replaceChildren(...g.cases.map((c) => {
      const b = el("button", { type: "button", role: "tab", "data-id": c.id, text: c.title });
      b.addEventListener("click", () => loadCase(c));
      return b;
    }));
    loadCase(g.cases[0]);
  }
  $("group-cards").replaceChildren(...SITE.groups.map((g) => {
    const info = GROUP_INFO[g.id] || {};
    const first = g.cases[0];
    const card = el("button", { type: "button", class: "gcard", role: "tab", "data-id": g.id }, [
      el("img", { src: `${first.src}/ours.jpg`, alt: "", loading: "lazy" }),
      el("span", { class: "gb" }, [
        el("span", { class: "lv", text: `${info.lv || ""} · ${g.cases.length} stories` }),
        el("span", { class: "gt", text: g.label }),
        el("span", { class: "gd", text: info.desc || g.blurb })])]);
    card.addEventListener("click", () => loadGroup(g));
    return card;
  }));
  loadGroup(SITE.groups[0]);

  // Pause the comparison when it scrolls out of view, so it does not keep decoding three videos.
  new IntersectionObserver((entries) => entries.forEach((e) => { if (!e.isIntersecting) pauseAll(); }),
    { threshold: 0 }).observe(grid);

  /* ===================== Only one video with sound at a time ===================== */
  overview.addEventListener("play", () => {
    demoVideo.pause(); pauseAll(); document.querySelectorAll(".world video").forEach((v) => v.pause());
  });
  demoVideo.addEventListener("play", () => { overview.pause(); pauseAll(); });

  const allVideos = () => [...document.querySelectorAll("video")];
  document.querySelectorAll(".world video").forEach((v) => v.addEventListener("play", () => {
    allVideos().forEach((o) => { if (o !== v && !videos.includes(o)) o.pause(); });
    pauseAll();
  }));

  /* Requirement clips: muted, play only while on screen. */
  const teaserObs = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
  }), { threshold: 0.35 });
  document.querySelectorAll(".req-vid video").forEach((v) => teaserObs.observe(v));

  /* ===================== Figure lightbox ===================== */
  const box = $("lightbox"), boxImg = box.querySelector("img");
  document.querySelectorAll(".zoom").forEach((b) => b.addEventListener("click", () => {
    const img = b.querySelector("img");
    boxImg.src = img.src; boxImg.alt = img.alt;
    box.hidden = false;
    box.querySelector(".lb-close").focus();
  }));
  const closeBox = () => { box.hidden = true; boxImg.removeAttribute("src"); };
  box.addEventListener("click", closeBox);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden) closeBox(); });

  /* ===================== Nav state, reveal, BibTeX ===================== */
  const navLinks = [...document.querySelectorAll(".nav nav a")];
  const targets = navLinks.map((a) => [a, document.querySelector(a.getAttribute("href"))]).filter(([, t]) => t);
  let navQueued = false;
  function updateNav() {
    navQueued = false;
    const y = window.innerHeight * 0.45;
    let best = null;
    for (const [a, t] of targets) {
      const r = t.getBoundingClientRect();
      if (r.top <= y && r.bottom > y && (!best || r.height < best[1])) best = [a, r.height];
    }
    navLinks.forEach((a) => a.classList.toggle("on", !!best && a === best[0]));
  }
  window.addEventListener("scroll", () => { if (!navQueued) { navQueued = true; requestAnimationFrame(updateNav); } }, { passive: true });
  updateNav();

  const revealObs = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); revealObs.unobserve(e.target); }
  }), { threshold: 0.08 });
  document.querySelectorAll(".reveal").forEach((n) => revealObs.observe(n));

  $("copy-bib").addEventListener("click", () => {
    navigator.clipboard.writeText($("bib-code").textContent).then(() => {
      $("copy-bib").textContent = "Copied";
      setTimeout(() => { $("copy-bib").textContent = "Copy"; }, 1500);
    }).catch(() => {});
  });
})();
