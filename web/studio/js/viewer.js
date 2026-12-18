// 3D preview with three.js (global THREE from the page's <script> tags). Z is up.
export class Viewer {
  constructor(host) {
    this.host = host;
    const T = window.THREE;
    this.ok = !!T;
    if (!this.ok) { host.textContent = "3D preview unavailable (three.js didn't load)."; return; }
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.appendChild(this.renderer.domElement);
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(32, 1, 0.5, 5000);
    this.camera.up.set(0, 0, 1);
    this.scene.add(new T.HemisphereLight(0xffffff, 0x445566, 0.85));
    const key = new T.DirectionalLight(0xffffff, 0.75); key.position.set(60, -80, 120); this.scene.add(key);
    const rim = new T.DirectionalLight(0xffffff, 0.35); rim.position.set(-80, 60, 40); this.scene.add(rim);
    this.group = new T.Group(); this.scene.add(this.group);
    this.inset = () => 0;   // px covered on the right (by the HUD); the view is centred in the rest
    this.controls = T.OrbitControls ? new T.OrbitControls(this.camera, this.renderer.domElement) : null;
    if (this.controls) { this.controls.enableDamping = true; this.controls.addEventListener("change", () => this.draw()); this.controls.addEventListener("start", () => { this.userMoved = true; }); }
    if (this.controls) this.cooperativeZoom();
    this.makeGizmo();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize();
    const loop = () => { if (this.controls) this.controls.update(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  /** Cooperative gestures (as in Google Maps), so the page scrolls even when the pointer is on the view:
   *  - mouse/trackpad: a plain scroll scrolls the page; ⌘/Ctrl + scroll zooms, and so does a trackpad
   *    pinch (browsers send it as Ctrl + wheel); dragging turns the model;
   *  - touch: one finger scrolls the page; two fingers turn the model and pinch to zoom.
   *  A gesture that scrolls the page over the view shows a short hint saying how to zoom or turn. */
  cooperativeZoom() {
    const T = window.THREE, el = this.renderer.domElement;
    this.controls.touches = { ONE: null, TWO: T.TOUCH.DOLLY_ROTATE };
    el.style.touchAction = "pan-x pan-y";   // the browser scrolls with one finger; pinches come to us
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    this.hintEl = Object.assign(document.createElement("div"), { className: "zoomhint" });
    this.host.appendChild(this.hintEl);
    // capture-phase listeners run before OrbitControls' own, so they decide what it gets to see
    el.addEventListener("wheel", (e) => {
      e.stopImmediatePropagation();
      if (!(e.ctrlKey || e.metaKey)) { this.zoomHint(`Hold ${mac ? "⌘" : "Ctrl"} and scroll to zoom`); return; }   // let the page scroll
      e.preventDefault();
      if (!this.fitTo) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      const k = Math.exp(Math.max(-150, Math.min(150, dy)) * 0.002);
      const t = this.controls.target, off = this.camera.position.clone().sub(t);
      const len = Math.max(this.fitTo.size * 0.4, Math.min(this.fitTo.size * 8, off.length() * k));
      this.camera.position.copy(t).add(off.setLength(len));
      this.userMoved = true; this.draw();
    }, { capture: true, passive: false });
    const oneFinger = (e) => {
      if (e.touches.length !== 1) return;   // two fingers: OrbitControls turns and zooms
      e.stopImmediatePropagation();         // one finger: hidden from OrbitControls, so the page scrolls
      if (e.type === "touchmove") this.zoomHint("Use two fingers to turn and zoom");
    };
    el.addEventListener("touchstart", oneFinger, { capture: true, passive: true });
    el.addEventListener("touchmove", oneFinger, { capture: true, passive: true });
  }
  zoomHint(text) {
    const w = this.host.clientWidth, ins = Math.max(0, Math.min(w * 0.6, this.inset() || 0));
    this.hintEl.textContent = text;
    this.hintEl.style.left = `${(w - ins) / 2}px`;   // centred in the free part of the view
    this.hintEl.classList.add("on");
    clearTimeout(this.hintTimer); this.hintTimer = setTimeout(() => this.hintEl.classList.remove("on"), 1400);
  }
  resize() {
    if (!this.ok) return;
    const w = this.host.clientWidth || 300, h = this.host.clientHeight || 300;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    const ins = Math.max(0, Math.min(w * 0.6, this.inset() || 0));
    if (ins) this.camera.setViewOffset(w, h, ins / 2, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.fitTo && !this.userMoved) this.refit(); else this.draw();
  }
  /** X/Y/Z arrows in the top-left corner, seen from the same direction as the model, so they turn with it.
   *  They are the model's own axes (the ones "Art faces" names). Red X, green Y, blue Z, as in CAD tools. */
  makeGizmo() {
    const T = window.THREE, s = new T.Scene(), axes = [["X", "#d63c3c", [1, 0, 0]], ["Y", "#2e9a4e", [0, 1, 0]], ["Z", "#2f6fd6", [0, 0, 1]]];
    s.add(new T.Mesh(new T.SphereGeometry(0.09, 16, 12), new T.MeshBasicMaterial({ color: 0x8a919b })));
    for (const [name, color, d] of axes) {
      const dir = new T.Vector3(...d), mat = new T.MeshBasicMaterial({ color });
      const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir);   // cylinders and cones point along +Y
      const shaft = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.72, 12), mat);
      shaft.position.copy(dir).multiplyScalar(0.36); shaft.quaternion.copy(turn);
      const tip = new T.Mesh(new T.ConeGeometry(0.1, 0.26, 16), mat);
      tip.position.copy(dir).multiplyScalar(0.84); tip.quaternion.copy(turn);
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d"); g.fillStyle = color; g.font = "700 46px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(name, 32, 35);
      const label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }));
      label.position.copy(dir).multiplyScalar(1.1); label.scale.setScalar(0.34);
      s.add(shaft, tip, label);
    }
    this.gizmo = { scene: s, camera: new T.OrthographicCamera(-1.3, 1.3, 1.3, -1.3, 0.1, 10), size: 124, margin: 2 };
  }
  draw({ gizmo = true } = {}) {
    if (!this.ok) return;
    this.renderer.render(this.scene, this.camera);
    if (!gizmo || !this.gizmo) return;
    const { scene, camera, margin } = this.gizmo, r = this.renderer;
    const t = this.controls ? this.controls.target : new window.THREE.Vector3();
    camera.position.copy(this.camera.position).sub(t).normalize().multiplyScalar(4);
    camera.up.copy(this.camera.up); camera.lookAt(0, 0, 0);
    const h = this.host.clientHeight || 300, w = this.host.clientWidth || 300;
    const size = Math.min(this.gizmo.size, Math.round(w * 0.24));   // smaller on a phone-width view
    r.autoClear = false; r.clearDepth();
    r.setScissorTest(true); r.setScissor(margin, h - size - margin, size, size); r.setViewport(margin, h - size - margin, size, size);
    r.render(scene, camera);
    r.setScissorTest(false); r.setViewport(0, 0, w, h); r.autoClear = true;
  }
  /** A small square PNG of what the viewer shows now, for thumbnails. */
  snapshot(size = 160) {
    if (!this.ok) return "";
    const off = this.camera.view && this.camera.view.enabled ? { ...this.camera.view } : null;
    if (off) { this.camera.clearViewOffset(); this.camera.updateProjectionMatrix(); }   // thumbnails are centred
    this.draw({ gizmo: false });   // read the canvas in the same task as the render (no preserveDrawingBuffer needed); no axes in thumbnails
    const src = this.renderer.domElement, c = document.createElement("canvas"), s = Math.min(src.width, src.height);
    c.width = c.height = size;
    c.getContext("2d").drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
    if (off) { this.camera.setViewOffset(off.fullWidth, off.fullHeight, off.offsetX, off.offsetY, off.width, off.height); this.camera.updateProjectionMatrix(); this.draw(); }
    return c.toDataURL("image/png");
  }
  /** items: [{soup: Float32Array, color: "#rrggbb", z?: number}] */
  show(items, { view = "iso" } = {}) {
    if (!this.ok) return;
    const T = window.THREE;
    while (this.group.children.length) { const c = this.group.children.pop(); c.geometry.dispose(); c.material.dispose(); }
    const box = new T.Box3();
    for (const it of items) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(it.soup, 3));
      g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: it.color, roughness: 0.55, metalness: 0.05, flatShading: false }));
      if (it.z) m.position.z = it.z;
      this.group.add(m); g.computeBoundingBox(); box.union(g.boundingBox.clone().translate(m.position));
    }
    if (box.isEmpty()) { this.fitTo = null; this.draw(); return; }
    const c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()).length();
    const dir = (view === "top" ? new T.Vector3(0, -0.02, 1) : new T.Vector3(0.6, -1, 0.75)).normalize();
    this.fitTo = { c, size, dir }; this.userMoved = false;
    this.refit();
  }
  /** Places the camera so the model fits the visible area: the full height, and the width left of the inset. */
  refit() {
    if (!this.fitTo) return;
    const { c, size, dir } = this.fitTo;
    const w = this.host.clientWidth || 300, h = this.host.clientHeight || 300;
    const ins = Math.max(0, Math.min(w * 0.6, this.inset() || 0));
    const vt = Math.tan(this.camera.fov * Math.PI / 360), ht = vt * (w - ins) / h;
    this.camera.position.copy(c).add(dir.clone().multiplyScalar(0.445 * size / Math.min(vt, ht)));
    this.camera.near = size / 100; this.camera.far = size * 20; this.camera.updateProjectionMatrix();
    if (this.controls) { this.controls.target.copy(c); this.controls.update(); } else this.camera.lookAt(c);
    this.draw();
  }
}
