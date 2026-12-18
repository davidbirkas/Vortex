// VORTEX Studio: page logic.
import { readSTL, weld, massProps } from "./mesh.js";
import { Viewer } from "./viewer.js";
import { PRESETS, RINGS, TIPS, PRINTERS, printerOf, printConfig, materialsFor, setCatalog, um, defaultKit, printList, buyList, guideSteps, migrateKit } from "./kit.js";
import * as meshy from "./meshy.js";
import * as preform from "./preform.js";
import { zip } from "./zip.js";
import { fetchMesh } from "./assets.js";

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const fmt = (n, d = 1) => Number(n).toFixed(d);
const COLORS = { blade: "#c2343b", art: "#b9b3ab", ring: "#3a3f47", tip: "#f5a524", washer: "#b8bcc4" };

// ------------------------------------------------------------------ state
const state = {
  blade: null,      // {id, label, mass, file, bytes, soup, ready}
  art: null,        // {name, filename, triangles, guess, preview}
  kit: defaultKit(),
  font: null, downloads: null,
};
try { const k = JSON.parse(localStorage.getItem("vortex-kit") || "null"); if (k && k.tips) state.kit = { ...state.kit, ...migrateKit(k) }; } catch {}
const saveKit = () => { try { localStorage.setItem("vortex-kit", JSON.stringify(state.kit)); } catch {} };

// ------------------------------------------------------------------ steps
const STEPS = ["blade", "kit", "print", "build"];
const ALIAS = { top: "blade" };   // old link to the former "Top" step
function go(step, { keepScroll = false } = {}) {
  for (const s of STEPS) $(`#step-${s}`).hidden = s !== step;
  for (const b of document.querySelectorAll("nav.steps button")) b.setAttribute("aria-current", b.dataset.go === step ? "step" : "false");
  if (step === "blade") viewer.resize();
  if (step === "print") renderPrint();
  if (step === "build") renderBuild();
  if (location.hash !== "#" + step) history.replaceState(null, "", "#" + step);
  if (!keepScroll) window.scrollTo({ top: 0 });
}
for (const b of document.querySelectorAll("nav.steps button")) b.onclick = () => go(b.dataset.go);

// ------------------------------------------------------------------ worker
let worker = null, nextId = 1; const pending = new Map();
function call(type, payload = {}, transfer = [], onProgress) {
  if (!worker) {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id); if (!p) return;
      if (e.data.type === "progress") p.onProgress?.(e.data.msg, e.data.frac);
      else { pending.delete(e.data.id); e.data.type === "error" ? p.reject(new Error(e.data.message)) : p.resolve(e.data); }
    };
    worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || "The geometry worker stopped")); pending.clear(); worker = null; };
  }
  const id = nextId++;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, type, ...payload }, transfer); });
}

// ------------------------------------------------------------------ viewer
const viewer = new Viewer($("#viewer"));
// the HUD floats over the viewer's right side (not on narrow screens, where it sits below)
viewer.inset = () => (matchMedia("(max-width: 900px)").matches || getComputedStyle($("#hud")).display === "none" ? 0 : $("#hud").offsetWidth);
new ResizeObserver(() => viewer.resize()).observe($("#hud"));
let view = "art";
// Original | Blade switch: on = blade. It only works when there are both (a ready-made blade has no
// original; an upload has no blade until it's converted, and none while loading or converting).
function syncSwitch() {
  const sw = $("#viewSwitch");
  sw.checked = view === "blade";
  sw.disabled = !(state.art && state.blade?.soup);
}
function show(v = view) {
  view = v;
  syncSwitch();
  if (view === "art" && state.art) { viewer.show([{ soup: state.art.preview, color: COLORS.art }], { view: "iso" }); $("#vtag").hidden = true; }
  else if (view === "blade" && state.blade?.soup) { viewer.show([{ soup: state.blade.soup, color: COLORS.blade }], { view: "iso" }); $("#vtag").hidden = true; }   // no name label over the model
}
$("#viewSwitch").onchange = (e) => show(e.target.checked ? "blade" : "art");
// The conversion ring over the 3D view shows while the model on screen is converting.
function syncConvertRing() {
  const m = current(), g = $("#cgen");
  if (!m?.converting) { ringProgress(g, null); return; }
  const ins = viewer.inset() || 0;
  g.style.right = `${ins ? ins + 16 : 0}px`;   // covers only the view left of the controls panel (and its 16px margin)
  ringProgress(g, ...(m.progress || [0, "Starting"]));
}

// ------------------------------------------------------------------ step 1: blade (source, then convert)
function nameFrom(filename) {
  const words = filename.replace(/\.[a-z0-9]+$/i, "").split(/[^A-Za-z]+/).filter((w) =>
    w && !/^(meshy|ai|beyblade|bayblade|blade|top|generate|model|flat|stl|obj|glb|\d+d)$/i.test(w));
  return (words.slice(0, 2).join(" ") || "MY BLADE").toUpperCase().slice(0, 14);
}
// Your own models: one uploaded and one generated with Meshy, each kept with its options and its
// converted blade, so you can look at the finished blades and come back. Each source row shows its
// model on the right; clicking that preview selects it. The geometry worker keeps one mesh per slot.
const SLOTS = ["upload", "meshy"];
const models = { upload: null, meshy: null };   // {filename, triangles, guess, preview, thumb, opts, blade, result, status, failed, converting}
let source = null;   // what the Blade step shows: "upload", "meshy", a preset id, or null
let loadTok = 0;     // drops a finished-blade load that was overtaken by another choice
const current = () => (SLOTS.includes(source) ? models[source] : null);
const guessText = (g) => (g.confident
  ? `The art seems to face ${g.up.toUpperCase()}: the other side is flat. Check the preview.`
  : `Not sure which side is the art; ${g.up.toUpperCase()} is a guess. Check the preview and change it if the back is up.`)
  + (g.axis !== "z" ? " The model stands on its edge; it will be laid flat." : "");
// The blade's name (for its file and the summary) comes from the file name or Meshy description (nameFrom).
// Nothing is engraved under the blade any more.
let bladeName = "";
const readOpts = () => ({ name: bladeName, up: $("#up").value, rot: $("#rot").value, mirror: $("#mirror").checked });
function writeOpts(o) { bladeName = o.name; $("#up").value = o.up; $("#rot").value = o.rot; $("#rotv").textContent = o.rot + "°"; $("#mirror").checked = o.mirror; }
function saveCurrent() { const m = current(); if (m) { m.opts = readOpts(); if (!m.converting) m.status = $("#cstatus").textContent; } }
const failNote = (msg) => el("div", { className: "note bad", textContent: "Conversion failed: " + msg +
  (/closed solid/.test(msg) ? ". The model has holes or loose surfaces. Download it from Meshy again as STL, or remesh it in Meshy first." : "") });

function renderSources() {
  $("#dropTitle").textContent = models.upload ? "Drop a different model to replace it" : "Drop an STL, OBJ or GLB here";
  for (const slot of SLOTS) {
    const m = models[slot], b = $(`#prev-${slot}`), img = b.querySelector("img");
    b.disabled = !m; b.setAttribute("aria-pressed", String(!!m && source === slot));
    img.hidden = !m?.thumb; if (m?.thumb) img.src = m.thumb;
    b.querySelector(".ph").hidden = !!m?.thumb;
    b.querySelector("b").textContent = m ? m.filename : "";
    b.querySelector("small").textContent = !m ? "" : m.converting ? "Converting…"
      : m.blade ? `Converted: ${m.blade.label}, ~${fmt(m.blade.mass)} g`
      : m.failed ? "Conversion failed"
      : `${m.triangles.toLocaleString()} triangles, not converted yet`;
    // the tiles hide their caption, so screen readers get the same words as a label
    if (m) b.setAttribute("aria-label", `${m.filename}: ${b.querySelector("small").textContent}`); else b.removeAttribute("aria-label");
  }
}
for (const slot of SLOTS) $(`#prev-${slot}`).onclick = () => selectModel(slot);
// Both previews are squares as tall as the Meshy row's controls (capped at 45% of the row), so the
// two rows line up. CSS can't size a width from a neighbour's height, hence --prev. The size only
// grows the preview while the controls column narrows, so this settles after a pass or two.
function sizePreviews() {
  const card = $("#meshyCard"), ctl = card.querySelector(":scope > .controls"), root = document.documentElement;
  if (!card.offsetParent || matchMedia("(max-width: 700px)").matches) return;
  const v = Math.round(Math.min(ctl.getBoundingClientRect().height, card.clientWidth * 0.45));
  const cur = parseFloat(root.style.getPropertyValue("--prev")) || 0;
  if (v > 0 && Math.abs(cur - v) > 1) root.style.setProperty("--prev", v + "px");
}
{ const ro = new ResizeObserver(sizePreviews); ro.observe($("#meshyCard")); ro.observe($("#meshyCard > .controls")); }

function selectModel(slot) {
  const m = models[slot];
  if (!m || source === slot) return;
  saveCurrent();
  loadTok++; source = slot; markPreset(null);
  state.art = { filename: m.filename, triangles: m.triangles, guess: m.guess, preview: m.preview };
  state.blade = m.blade;
  busy = m.converting ? "converting" : m.failed ? "failed" : null;
  $("#convertPanel").hidden = false;
  writeOpts(m.opts); $("#guess").textContent = guessText(m.guess);
  $("#convert").disabled = m.converting;
  $("#cprog").hidden = true; $("#cstatus").textContent = m.converting ? "" : m.status || "";
  if (m.blade) { renderResult(m.result); show("blade"); }
  else {
    $("#result").hidden = !m.failed;
    if (m.failed) $("#notes").replaceChildren(failNote(m.failed));
    show("art");
    if (m.converting) { view = "blade"; syncSwitch(); }
  }
  syncConvertRing();
  updateNext(); renderSources();
}

async function loadArt(bytes, filename, slot = "upload") {
  saveCurrent();
  go("blade", { keepScroll: true });   // stay where you are; the preview in the row shows the model
  markPreset(null); loadTok++; source = null; renderSources();
  $("#convertPanel").hidden = false; $("#result").hidden = true;
  state.art = null; state.blade = null; busy = "loading"; updateNext(); syncSwitch();
  const prog = $("#cprog"), st = $("#cstatus"); prog.hidden = false; prog.value = 0.02; st.textContent = "Reading the model…";
  try {
    const r = await call("read", { slot, bytes, filename }, [bytes.buffer], (msg, f) => { st.textContent = msg; prog.value = f; });
    const m = models[slot] = { filename, triangles: r.triangles, guess: r.guess, preview: r.preview, thumb: "", opts: null,
      blade: null, result: null, status: "", failed: null, converting: false };
    source = slot;
    state.art = { filename, triangles: r.triangles, guess: r.guess, preview: r.preview };
    busy = null; updateNext();
    writeOpts({ name: nameFrom(filename), up: r.guess.up, rot: "0", mirror: false });
    $("#guess").textContent = guessText(r.guess);
    st.textContent = `${r.triangles.toLocaleString()} triangles loaded.`; prog.hidden = true;
    show("art");
    m.thumb = viewer.snapshot(512); m.opts = readOpts(); m.status = st.textContent;
    renderSources();
  } catch (e) {
    prog.hidden = true; busy = null;
    const msg = "Couldn't read that file: " + e.message;
    if (models[slot]) { selectModel(slot); $("#cstatus").textContent = msg + " Your previous model is still loaded."; }   // the worker still holds it
    else { st.textContent = msg; updateNext(); }
  }
}
$("#file").onchange = async (e) => { const f = e.target.files[0]; if (f) loadArt(new Uint8Array(await f.arrayBuffer()), f.name); e.target.value = ""; };
const drop = $("#drop");
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = async (e) => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) loadArt(new Uint8Array(await f.arrayBuffer()), f.name); };

// Finished blades: picture tiles.
for (const p of PRESETS) {
  // picture only; the name is the image's alt text and the hover tooltip
  const b = el("button", { type: "button", ariaPressed: "false", title: p.label },
    el("img", { src: `assets/presets/blade_${p.id}.png`, alt: p.label, width: 120, height: 120, loading: "lazy" }));
  b.dataset.id = p.id; b.onclick = () => loadPreset(p);
  $("#presets").append(b);
}
function markPreset(id) { for (const b of $("#presets").children) b.setAttribute("aria-pressed", String(b.dataset.id === id)); }
async function loadPreset(p, { navigate = true } = {}) {
  saveCurrent();
  const tok = ++loadTok; source = p.id;
  if (navigate) go("blade", { keepScroll: true });
  markPreset(p.id); renderSources();
  $("#convertPanel").hidden = true; $("#result").hidden = false;
  syncConvertRing();   // a ready-made blade: no conversion ring
  Object.assign($("#vtag"), { textContent: "Loading…", hidden: false });
  state.blade = null; busy = "loading"; updateNext(); syncSwitch();
  const bytes = await fetchMesh(`assets/presets/blade_${p.id}.stl`);
  if (tok !== loadTok) return;   // something else was picked meanwhile
  const soup = readSTL(bytes), w = weld(soup), mp = massProps(w.pos, w.idx);
  let zmax = 0; for (let i = 2; i < soup.length; i += 3) zmax = Math.max(zmax, soup[i]);
  state.art = null;
  state.blade = { id: p.id, label: p.label, file: `blade_${p.id}.stl`, bytes, soup, mass: mp.volume / 1000 * 1.15, ready: true, preset: true };
  busy = null; updateNext();
  $("#smass").textContent = "~" + fmt(mp.volume / 1000 * 1.15) + " g"; $("#sheight").textContent = fmt(zmax) + " mm"; $("#sizz").textContent = "~" + fmt(mp.izz / 1000 * 1.15 / 100, 0) + " g·cm²";
  setChecks([]);   // ready-made blades: no check line
  $("#notes").replaceChildren();
  show("blade");
  if (!$("#step-print").hidden) renderPrint();
}

// ------------------------------------------------------------------ step 2: convert
$("#rot").oninput = () => { $("#rotv").textContent = $("#rot").value + "°"; };
// Orientation ↺ Reset: back to the guessed art side, no rotation, no mirror
$("#optReset").onclick = () => { const m = current(); if (m) writeOpts({ name: bladeName, up: m.guess?.up || "+z", rot: "0", mirror: false }); };
$("#convert").onclick = async () => {
  const slot = source, m = current(); if (!m || m.converting) return;
  const here = () => models[slot] === m && source === slot;   // still looking at this model?
  const btn = $("#convert"), st = $("#cstatus");
  btn.disabled = true; st.textContent = "";
  m.opts = readOpts(); m.converting = true; m.failed = null; m.blade = null; m.result = null; m.progress = [0, "Starting"];
  state.blade = null; busy = "converting"; updateNext(); renderSources();
  view = "blade"; syncSwitch(); syncConvertRing();   // the switch goes to Blade; the ring shows over the original until the blade is ready
  try {
    const name = m.opts.name.trim() || "MY BLADE";
    const r = await call("convert", { slot, opts: { up: m.opts.up, rotate: +m.opts.rot, mirror: m.opts.mirror, label: null } }, [],   // no engraved name
      (msg, f) => { m.progress = [f, msg]; if (here()) syncConvertRing(); });
    console.info(`[VORTEX converter] ${name}\n` + r.log.join("\n") + `\n${r.report.sourceFaces.toLocaleString()} → ${r.report.faces.toLocaleString()} triangles`);
    const soup = readSTL(r.stl);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "blade";
    m.blade = { id: slug, label: name, file: `blade_${slug}.stl`, bytes: r.stl, soup, mass: r.report.volume / 1000 * 1.15, ready: true, report: r.report };
    m.result = r; m.status = "";
    if (here()) {
      state.blade = m.blade; busy = null; updateNext();
      renderResult(r);
      st.textContent = m.status;
      m.converting = false; syncConvertRing();
      show("blade");
    }
  } catch (e) {
    m.failed = e.message; m.status = "";
    if (here()) {
      st.textContent = "";
      m.converting = false; syncConvertRing(); show("art");   // back to the original
      busy = "failed"; updateNext();
      $("#notes").replaceChildren(failNote(e.message));
      $("#result").hidden = false;
    }
  } finally {
    m.converting = false; m.progress = null;
    if (here()) { btn.disabled = false; syncConvertRing(); }
    renderSources();
  }
};
// The checks show as one summary line; the list opens by itself when a check fails.
// items: [[ok, text]]; with no items the summary is a plain line, and with no summary either the box hides.
function setChecks(items, summary) {
  const bad = items.filter(([ok]) => !ok).length, box = $("#checksBox");
  $("#checks").replaceChildren(...items.map(([ok, t]) => el("li", { className: ok ? "" : "fail", textContent: t })));
  $("#checksSum").textContent = summary ?? (bad ? `${bad} of ${items.length} checks failed` : `All ${items.length} checks passed`);
  $("#checksBadge").textContent = bad ? "✗" : "✓";
  box.classList.toggle("bad", bad > 0); box.classList.toggle("plain", !items.length);
  box.hidden = !items.length && !summary;
  $("#checksSec").hidden = box.hidden;   // the Checks section goes with it
  box.open = bad > 0;
}
$("#checksBox").addEventListener("click", (e) => { if ($("#checksBox").classList.contains("plain") && e.target.closest("summary")) e.preventDefault(); });
function renderResult({ report: r, checks: c, log }) {
  $("#result").hidden = false;
  $("#smass").textContent = "~" + fmt(r.volume / 1000 * 1.15) + " g";
  $("#sheight").textContent = fmt(r.zMax) + " mm";
  $("#sizz").textContent = "~" + fmt(c.izz * 1.15 / 1.1, 0) + " g·cm²";
  const maxOverlap = Math.max(...c.fit.overlaps.map((o) => o.overlap));
  const items = [
    [maxOverlap < 0.001, `Clears both rings and the tips (overlap ${fmt(maxOverlap, 3)} mm³)`],
    [c.fit.outside < 0.001, `Launcher openings, hub and tip socket intact (outside the allowed space: ${fmt(c.fit.outside, 3)} mm³)`],
    [c.outlineMin >= 24.4, `Covers the ring from above (outline at least ${fmt(c.outlineMin, 2)} mm from the centre)`],
    [c.shells === 1 && c.nonManifoldEdges === 0, `One closed solid, printable (${c.shells} shell, ${c.nonManifoldEdges} open edges)`],
    [c.comOffset < 0.003, `Balanced: centre of mass ${fmt(c.comOffset, 4)} mm off the spin axis`],
  ];
  setChecks(items);
  const notes = [];
  for (const l of log) if (!l.startsWith("pass")) notes.push(el("div", { className: l.startsWith("!!") ? "note bad" : "note", textContent: l.replace(/^!! /, "") }));
  if (r.stretch > 1.25) notes.push(el("div", { className: "note", textContent: `The model is flat, so it was stretched ${fmt(r.stretch, 2)}× in height.` }));
  if (r.teeth.kind === "trailing") notes.push(el("div", { className: "note warn", textContent: "The steep tooth faces trail in a right spin, so this blade deflects rather than attacks. Tick Mirror and convert again for an attack blade." }));
  $("#notes").replaceChildren(...notes);
  if (!items.every(([ok]) => ok)) $("#notes").prepend(el("div", { className: "note bad", textContent: "Some checks failed: print it only after fixing the model or the options above." }));
}
// Next: kit is always shown; while the blade isn't ready it is disabled and says why.
let busy = null;   // "loading" | "converting" | "failed" | null
function updateNext() {
  const why = state.blade ? ""
    : busy === "loading" ? "The model is still loading."
    : busy === "converting" ? "Wait for the conversion to finish."
    : busy === "failed" ? "The conversion failed. Change the options above or try another model, then convert again."
    : state.art ? "Press “Convert into blade” first."
    : "Pick a finished blade, generate one with Meshy, or upload your own model first.";
  const b = $("#toKit");
  b.setAttribute("aria-disabled", String(!!why));
  $("#toKitWhy").textContent = why;
}
$("#toKit").onclick = () => { if (state.blade) go("kit"); };
updateNext();

// ------------------------------------------------------------------ step 3: kit
function radioCards(host, name, items, current, onPick, sub = (x) => x.note, img = null) {
  host.replaceChildren(...items.map((it) => {
    const inp = el("input", { type: "radio", name, value: it.id, checked: it.id === current });
    inp.onchange = () => onPick(it.id);
    return el("label", { className: "choice" + (img ? " pic" : "") }, inp, ...(img ? [el("img", { src: img(it), alt: "", width: 120, height: 120, loading: "lazy" })] : []),
      el("b", { textContent: it.label }), el("small", { textContent: sub(it) }));
  }));
}
// Rows with a picture and a − n + counter (rings and tips): counts is the kit's {id: n}.
function countRows(host, items, counts, img, noun) {
  host.replaceChildren(...items.map((t) => {
    const out = el("output", { textContent: counts[t.id] || 0 }); out.dataset.n = out.textContent;
    const set = (d) => { counts[t.id] = Math.max(0, Math.min(9, (counts[t.id] || 0) + d)); out.textContent = out.dataset.n = counts[t.id]; saveKit(); };
    const minus = el("button", { type: "button", textContent: "−", ariaLabel: `One fewer ${t.label} ${noun}` }); minus.onclick = () => set(-1);
    const plus = el("button", { type: "button", textContent: "+", ariaLabel: `One more ${t.label} ${noun}` }); plus.onclick = () => set(1);
    const pic = el("img", { src: img(t), alt: `${t.label} ${noun}`, width: 64, height: 64, loading: "lazy" });
    return el("div", { className: "tip" }, pic, el("div", {}, el("b", { textContent: t.label }), el("small", { textContent: t.note })), el("div", { className: "stepper" }, minus, out, plus));
  }));
}
function renderKit() {
  const k = state.kit;
  countRows($("#rings"), RINGS, k.rings, (r) => `assets/rings/${r.id}.png`, "ring");
  countRows($("#tips"), TIPS, k.tips, (t) => `assets/tips/${t.id}.png`, "tip");
  $("#launcher").checked = k.launcher; $("#spares").value = String(k.spareGears); $("#spares").disabled = !k.launcher;
}
$("#launcher").onchange = (e) => { state.kit.launcher = e.target.checked; saveKit(); renderKit(); };
$("#spares").onchange = (e) => { state.kit.spareGears = +e.target.value; saveKit(); };
$("#toPrint").onclick = () => go("print");

// ------------------------------------------------------------------ step 3: print
const rows = () => printList(state.kit, state.blade);
// Short names for the parts a material row covers ("Blade, Launcher body, Lid").
const partWord = (r) => r.id === "blade" ? "Blade" : r.id.startsWith("ring_") ? "Rings" : r.id === "rubber_tip" ? "Rubber pads"
  : r.id.startsWith("driver_") ? "Tips" : ({ launcher_body: "Launcher body", launcher_lid: "Lid", rotor_prongs: "Prong plate", rotor_pinion: "Gear", rack: "Ripcord" })[r.id] || r.label;
const partsOf = (R, key) => [...new Set(R.filter((r) => r.job === key).map(partWord))];
// One row per material the kit needs: the parts it covers, the material, the layer height.
function renderMaterials() {
  const k = state.kit, cfg = printConfig(k), mats = materialsFor(cfg.pr.id), R = rows();
  k.materials ||= {};
  const setOver = (key, v) => { k.materials[cfg.pr.id] = { ...k.materials[cfg.pr.id], [key]: v }; saveKit(); renderPrint(); };
  const used = cfg.slots.filter((sl) => R.some((r) => r.job === sl.key));
  $("#matgrid").replaceChildren(...used.flatMap((sl) => {
    const c = sl.cfg, what = partsOf(R, sl.key).join(", ");
    const matSel = el("select", { ariaLabel: `Material for: ${what}` }), layerSel = el("select", { ariaLabel: `Layer height for: ${what}` });
    matSel.replaceChildren(...[...mats].sort((a, b) => (b.code === c.recCode) - (a.code === c.recCode) || a.name.localeCompare(b.name))
      .map((m) => el("option", { value: m.code, textContent: m.code === c.recCode ? `${m.name} (recommended)` : m.name, selected: m.code === c.code })));
    layerSel.replaceChildren(...mats.find((m) => m.code === c.code).layers.map((l) => el("option", { value: l.layer,
      textContent: c.code === c.recCode && l.layer === c.recLayer ? `${um(l.layer)} (recommended)` : um(l.layer), selected: l.layer === c.layer })));
    matSel.onchange = () => setOver(sl.key, { code: matSel.value });
    layerSel.onchange = () => setOver(sl.key, { code: c.code, layer: +layerSel.value });
    return [el("span", { textContent: what }), matSel, layerSel];
  }));
  const rubberTips = TIPS.filter((t) => t.rubber && k.tips[t.id] > 0), noFlex = !cfg.slotOf("flex");
  $("#padWarn").hidden = !rubberTips.length || !noFlex;
  const names = rubberTips.map((t) => `“${t.label}”`), tipText = names.length > 1 ? `the ${names.slice(0, -1).join(", ")} and ${names.at(-1)} tips` : `the ${names[0]} tip`;
  if (rubberTips.length && noFlex) $("#padWarnText").textContent =
    `You picked ${tipText}, which need${rubberTips.length > 1 ? "" : "s"} a printed rubber pad, but the ${cfg.pr.label} has no flexible material. Print the pads on a resin printer in Flexible 80A V2, or pick a different tip.`;
  const off = used.filter((sl) => !sl.cfg.recommended);
  $("#matNote").textContent = off.length
    ? `Not the recommended settings for: ${off.map((sl) => partsOf(R, sl.key).join(", ")).join("; ")}. The fits are tuned for the recommended ones.`
    : "";
  $("#matReset").hidden = !off.length;
  $("#matReset").onclick = () => { delete k.materials[cfg.pr.id]; saveKit(); renderPrint(); };
}
function renderPrint() {
  const k = state.kit;
  radioCards($("#printers"), "printer", PRINTERS, k.printer, (id) => { k.printer = id; saveKit(); renderPrint(); },
    (p) => `${p.tech === "sls" ? "SLS powder. Build volume" : "Resin. Build plate"} ${p.plate}.${p.note ? " " + p.note : ""}`);
  renderMaterials();
  const R = rows(), cfg = printConfig(k);
  $("#ptable tbody").replaceChildren(...R.map((r) => el("tr", {},
    el("td", { className: "num", textContent: r.qty }), el("td", { textContent: r.label }),
    el("td", { textContent: r.mass ? "~" + fmt(r.mass) + " g" : "–" }))));
  $("#dlhint").textContent = settingsText(cfg, R).join(" ");
  $("#dlblade").disabled = !state.blade;
  prepack();   // pack the kit for PreForm in the background (on this computer only)
}
$("#padWarnKit").onclick = () => go("kit");
$("#toBuild").onclick = () => go("build");
function settingsText(cfg, R) {
  const { pr } = cfg, perMat = new Map();
  for (const r of R) if (r.slot) { const c = r.slot.cfg, m = `${c.name}, ${um(c.layer)}`; if (!perMat.has(m)) perMat.set(m, new Set()); perMat.get(m).add(partWord(r)); }
  const head = `Settings: ${pr.label}, PreForm's default print settings, ${perMat.size > 1 ? "one build per material" : "one build"}: ${[...perMat].map(([m, w]) => `${m} (${[...w].join(", ")})`).join("; ")}.`;
  const how = pr.tech === "sls" ? "No supports: let PreForm pack each build." : "Sculpted blade underside-down, 20° tilt, internal supports off.";
  const other = R.some((r) => r.job === "other") ? "Rubber pads: Flexible 80A V2 on a resin printer (this printer has no flexible material)." : "";
  return [head, how, other].filter(Boolean);
}
function textLists() {
  const R = rows(), B = buyList(state.kit);
  const pl = ["VORTEX print list", "", ...R.map((r) => `${String(r.qty).padStart(2)} × ${r.label.padEnd(30)} ${r.material}  (${r.id === "blade" ? state.blade.file : r.id + ".stl"})`), "",
    ...settingsText(printConfig(state.kit), R), "", "What to buy", "", ...B.map((b) => `${String(b.qty).padStart(2)} × ${b.item}${b.optional ? " (optional)" : ""}: ${b.why}`)];
  return pl.join("\n") + "\n";
}
async function save(filename, data) {
  const st = $("#dlstate");
  if (state.downloads) {   // inside claude.ai
    try { await state.downloads.save({ filename, data }); st.textContent = `Saved ${filename}.`; }
    catch (e) { st.textContent = e.code === "declined" ? "Not saved." : `Couldn't save: ${e.message || e.code}`; }
    return;
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  const a = el("a", { href: url, download: filename }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  st.textContent = `Downloading ${filename}.`;
}
$("#dlblade").onclick = () => state.blade && save(state.blade.file, new Blob([state.blade.bytes]));
$("#dlzip").onclick = async () => {
  const st = $("#dlstate"); st.textContent = "Packing…";
  const R = rows(), files = [];
  if (state.blade) files.push({ name: state.blade.file, data: state.blade.bytes });
  for (const r of R) if (r.id !== "blade") files.push({ name: `${r.id}.stl`, data: await fetchMesh(`assets/parts/${r.id}.stl`) });
  files.push({ name: "PRINT AND BUY LIST.txt", data: textLists() });
  await save(`vortex_${state.blade?.id || "kit"}.zip`, zip(files));
};

// ------------------------------------------------------------------ step 5: build
function renderBuild() {
  $("#btable tbody").replaceChildren(...buyList(state.kit).map((b) => el("tr", {},
    el("td", { className: "num", textContent: b.qty }), el("td", { textContent: b.item + (b.optional ? " (optional)" : "") }), el("td", { textContent: b.why }))));
  let sec = "";
  $("#guide").replaceChildren(...guideSteps(state.kit).flatMap((s, i) => {
    const out = [];
    if (s.section !== sec) { sec = s.section; out.push(el("h3", { textContent: sec })); }
    const body = el("div", { className: "body" }, el("span", { className: "n", textContent: `Step ${i + 1}` }), el("h3", { textContent: (s.optional ? "Optional: " : "") + s.title }),
      ...s.text.map((t) => el("p", { textContent: t })),
      ...(s.check ? [el("div", { className: "note ok", textContent: s.check })] : []),
      ...(s.note ? [el("div", { className: "note warn", textContent: s.note })] : []));
    out.push(el("div", { className: "gstep" + (s.img ? "" : " noimg") }, ...(s.img ? [el("img", { src: `assets/guide/${s.img}`, alt: s.title, loading: "lazy" })] : []), body));
    return out;
  }));
 
}

// ------------------------------------------------------------------ Meshy
// The key box shows the state: a saved key is a locked field with only its last 4 characters
// (the key itself is never put back on the page), Save off, Forget on; no key: an editable field,
// Save on once something is typed, Forget off.
const keyState = () => {
  const k = meshy.getKey(), inp = $("#mkey");
  if (k) {
    Object.assign(inp, { type: "text", value: "••••••••" + k.slice(-4), disabled: true });
    inp.setAttribute("aria-label", `Meshy API key, saved, ending in ${k.slice(-4)}`);
    $("#keystate").textContent = `Key saved in this browser (ending in ${k.slice(-4)}).`;
  } else {
    if (inp.disabled) Object.assign(inp, { type: "password", value: "", disabled: false });
    inp.removeAttribute("aria-label");
    $("#keystate").textContent = "No key saved yet.";
  }
  $("#savekey").disabled = !!k || !inp.value.trim();
  $("#forgetkey").disabled = !k;
};
$("#mkey").addEventListener("input", keyState);
$("#mkey").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#savekey").click(); });
$("#savekey").onclick = () => {
  const k = $("#mkey").value.trim(); if (!k || meshy.getKey()) return;
  try { meshy.setKey(k); keyState(); } catch (e) { $("#keystate").textContent = "Couldn't save the key: " + e.message; }
};
$("#forgetkey").onclick = () => { meshy.forgetKey(); keyState(); $("#mkey").focus(); };
// Progress over the Meshy preview tile: the ring fills to f (0-1), the % in the middle, the stage below.
function genProgress(f, what) { ringProgress($("#mgen"), f, what); }
// A progress ring (Meshy tile or 3D view): f 0-1 fills it, null hides it.
function ringProgress(g, f, what) {
  const pct = Math.max(0, Math.min(100, Math.round((f || 0) * 100)));
  if (f == null) { g.hidden = true; return; }
  g.hidden = false;
  g.style.setProperty("--p", pct);
  g.setAttribute("aria-valuenow", pct);
  g.querySelector(".pct").textContent = pct + "%";
  g.querySelector(".what").textContent = what || "";
}
let originalUrl = null;   // blob: link to the model exactly as Meshy made it
let originalSaved = true;   // false from a generation until its "Original STL" is downloaded
$("#mdl").addEventListener("click", () => { originalSaved = true; });
// Ask before a new generation replaces a Meshy model that was never downloaded. Esc or a click outside = keep it.
function confirmReplace() {
  const d = $("#mreplace");
  d.returnValue = "";
  d.onclick = (e) => { if (e.target === d) d.close("keep"); };   // the backdrop
  d.showModal();
  return new Promise((res) => d.addEventListener("close", () => res(d.returnValue === "replace"), { once: true }));
}
$("#generate").onclick = async () => {
  const st = $("#mstatus"), link = $("#mlink"), dl = $("#mdl");
  link.hidden = true;
  if (!meshy.getKey()) { st.textContent = "Save your Meshy API key first."; $("#mkey").focus(); return; }
  const prompt = $("#prompt").value.trim();
  if (!prompt) { st.textContent = "Describe the top first."; $("#prompt").focus(); return; }   // meshy.generate wraps it in the blade prompt
  if (models.meshy && originalUrl && !originalSaved && !(await confirmReplace())) return;
  $("#generate").disabled = true; st.textContent = ""; dl.hidden = true; genProgress(0, "Sending the request to Meshy");
  try {
    const r = await meshy.generate({ prompt }, (m, f) => genProgress(f, m));
    const name = `${prompt.slice(0, 30) || "meshy"}.stl`;
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (r.bytes) {
      genProgress(1, "Loading the model");
      originalUrl = URL.createObjectURL(new Blob([r.bytes], { type: "model/stl" }));
      await loadArt(r.bytes, name, "meshy");
      Object.assign(dl, { href: originalUrl, download: name, hidden: false });   // over the preview tile
      originalSaved = false;
    } else {
      originalUrl = null;
      st.textContent = "Meshy's file server doesn't let this page download the model. Download it with the link, then drop it on the upload box.";
      Object.assign(link, { href: r.url, textContent: "Download the STL from Meshy", hidden: false });
    }
  } catch (e) { st.textContent = e.message; } finally { $("#generate").disabled = false; genProgress(null); }
};
keyState();

// ------------------------------------------------------------------ PreForm
// Set up in PreForm: pack the kit into one 3MF and upload it (an hour, random address), then the user clicks
// Open in PreForm (a preform://open link: browsers only open apps from a click) and confirms PreForm's
// Download File? dialog; the page waits for the parts through PreForm's local API and sets up the builds.
async function checkPreform() {
  const pf = await preform.findPreform(), p = $("#pfstate");
  $("#pfstateText").textContent = !pf ? "PreForm isn't running. Start it to set up print jobs from here."
    : pf.v1 ? "Connected to PreForm" : `PreForm ${pf.version} is too old for this: update to 3.67 or later.`;
  p.classList.toggle("on", !!pf?.v1); p.classList.toggle("off", !pf?.v1);
  p.title = pf ? `PreForm ${pf.version}, local API on port ${pf.port}` : "";
  return pf;
}
function setupPreform() { checkPreform(); setInterval(() => { if (!document.hidden) checkPreform(); }, 15000); }
// The kit is packed on this computer whenever the Print step changes (nothing is uploaded then), so the
// Set up click only has to upload it and can open PreForm while the browser still counts the click.
let packed = null;   // {sig, promise} for the current kit
function kitPlan() {
  if (!state.blade) return null;
  const slug = state.blade.id.replace(/[^a-z0-9]+/gi, "_").toLowerCase() || "blade", bladePart = `blade_${slug}`;
  const jobs = preform.jobsFor(rows(), printConfig(state.kit), slug, bladePart);
  const sig = JSON.stringify([jobs.map((j) => [j.machine, j.material, j.layer, j.parts]), state.blade.id, state.blade.bytes?.length]);
  return { slug, bladePart, jobs, sig };
}
function packFor(plan, volume) {
  const sig = plan.sig + JSON.stringify(volume);
  if (packed?.sig === sig) return packed.promise;
  const files = {};
  for (const n of new Set(plan.jobs.flatMap((j) => j.parts))) files[n] = n === plan.bladePart ? async () => state.blade.bytes : () => fetchMesh(`assets/parts/${n}.stl`);
  const promise = preform.packKit(plan.jobs, files, `vortex_${plan.slug}`, volume);
  packed = { sig, promise };
  promise.catch(() => { if (packed?.promise === promise) packed = null; });
  return promise;
}
let prepackTimer = 0, lastVolume = null;   // the build volume the kit was last packed for
function prepack() {
  clearTimeout(prepackTimer);
  prepackTimer = setTimeout(async () => {
    if ($("#step-print").hidden) return;
    const p = kitPlan(); if (!p) return;
    lastVolume = await preform.packVolume(); packFor(p, lastVolume).catch(() => {});
  }, 700);
}
let pfRun = null;   // the kit sent to PreForm: {jobs, kit, known, abort}
const pfAdd = (m) => { const log = $("#pflog"); log.textContent += m + "\n"; log.scrollTop = log.scrollHeight; };
$("#openpf").onclick = async () => {
  const log = $("#pflog"), link = $("#pflink"); log.hidden = false; log.textContent = "";
  const plan = kitPlan();
  if (!plan) { pfAdd("Add a blade first (step 1)."); return; }
  pfRun?.abort.abort(); pfRun = null; link.hidden = true;
  $("#openpf").disabled = true;
  try {
    const pf = await checkPreform();
    if (!pf) throw new Error("PreForm isn't running. Start PreForm on this computer, then try again.");
    if (!pf.v1) throw new Error(`PreForm ${pf.version} is too old: update to PreForm 3.67 or later.`);
    const known = preform.knownModels();   // what's open in PreForm now, so the kit's model stands out
    // pack for the smallest open build; reuse the background packing when it still matches
    const volume = await preform.packVolume();
    if (packed?.sig !== plan.sig + JSON.stringify(volume)) pfAdd("Packing the kit…");
    lastVolume = volume;
    const kit = await packFor(plan, volume);
    if (!kit.fits) pfAdd("This kit is bigger than one build, so PreForm will ask about models outside the build volume: click Ignore. The parts are split into several builds anyway.");
    pfAdd(`Uploading ${(kit.blob.size / 1e6).toFixed(1)} MB…`);
    const up = await preform.uploadKit(kit);
    const run = { jobs: plan.jobs, kit: { ...kit, ...up }, known: await known, abort: new AbortController() };
    pfRun = run; link.href = up.link;
    const host = new URL(up.url).host;
    if (navigator.userActivation?.isActive !== false) {   // still within the click: open PreForm now
      location.href = up.link;
      pfAdd(`Opening PreForm. Allow it if your browser asks, then click Download in PreForm (${up.name} from ${host}).`);
      Object.assign(link, { hidden: false, textContent: "" }); link.append(Object.assign(document.createElement("img"), { src: "assets/brand/formlabs-mark.png", alt: "", width: 28, height: 19 }), "Open in PreForm again");
      watchPreform(run);
    } else {
      link.hidden = false; link.focus();
      pfAdd(`Ready. Click Open in PreForm, then click Download in PreForm (${up.name} from ${host}).`);
    }
  } catch (e) { pfAdd("Stopped: " + e.message); } finally { $("#openpf").disabled = false; }
};
$("#pflink").addEventListener("click", () => { if (pfRun && !pfRun.started) watchPreform(pfRun); });   // the browser follows the preform:// link
async function watchPreform(run) {
  if (run.started) return;
  run.started = true;
  pfAdd("Waiting for PreForm…");
  try {
    const models = await preform.waitForKit(run.kit.parts, run.known, { placed: run.kit.placed, stem: run.kit.stem, signal: run.abort.signal, log: pfAdd });
    $("#pflink").hidden = true;
    const res = await preform.arrangeKit(run.jobs, models, pfAdd);
    const n = res.plates.length;
    pfAdd(`Done: ${n} build${n > 1 ? "s" : ""} in PreForm, each in its own tab. Save or print them from PreForm.`);
    const other = rows().filter((r) => r.job === "other");
    if (other.length) pfAdd(`Not included: ${other.map((r) => `${r.qty} × ${r.label}`).join(", ")} (needs a resin printer).`);
    if (pfRun === run) pfRun = null;
  } catch (e) { pfAdd("Stopped: " + e.message); run.started = false; }
}

// ------------------------------------------------------------------ boot
renderKit();
const fromHash = () => { const h = location.hash.slice(1); return ALIAS[h] || (STEPS.includes(h) ? h : null); };
go(fromHash() || "blade");
loadPreset(PRESETS[0], { navigate: false });   // the first finished blade is selected to start with
window.addEventListener("hashchange", () => { const s = fromHash(); if (s && $(`#step-${s}`).hidden) go(s); });
fetch("assets/materials.json").then((r) => r.json()).then((c) => { setCatalog(c); if (!$("#step-print").hidden) renderPrint(); }).catch(() => {});
(async () => { try { state.downloads = window.claude?.use ? await window.claude.use("downloads") : null; } catch { state.downloads = null; } })();
setupPreform();

// Look switch in the header: Studio (theme-studio.css on) or Kit Box (off). Remembered in this browser.
for (const r of document.querySelectorAll('input[name="theme"]')) {
  r.checked = r.value === document.documentElement.dataset.theme;
  r.onchange = () => {
    document.documentElement.dataset.theme = r.value;
    $("#themeCss").disabled = r.value === "kitbox";
    try { localStorage.setItem("vortex-theme", r.value); } catch {}
    const u = new URL(location.href);   // drop ?theme= so a reload keeps this choice
    if (u.searchParams.has("theme")) { u.searchParams.delete("theme"); history.replaceState(null, "", u); }
  };
}
