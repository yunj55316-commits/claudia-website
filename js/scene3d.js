/* The 3D stage behind the new chat and login pages: a clay Claudia bloom with orbit rings,
   drifting shapes and dust. It sits on the element marked [data-hero] and follows it.
   If Three.js or WebGL is unavailable the page simply keeps its flat design. */
(function () {
  "use strict";
  var URLS = [
    "https://unpkg.com/three@0.160.0/build/three.module.js",
    "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
  ];
  var hero = document.querySelector("[data-hero]");
  if (!hero) return;
  var host = document.getElementById("main") || document.body;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  async function loadThree() {
    for (var i = 0; i < URLS.length; i++) {
      try { return await import(URLS[i]); } catch (e) { /* try the next CDN */ }
    }
    throw new Error("Three.js could not be loaded");
  }

  function start(T) {
    var canvas = document.createElement("canvas");
    canvas.id = "scene3d";
    canvas.setAttribute("aria-hidden", "true");
    var renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    host.prepend(canvas);

    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.z = 16;

    scene.add(new T.HemisphereLight(0xfff4ea, 0x6b4a7a, 1.7));
    var key = new T.DirectionalLight(0xfff1e4, 2.4); key.position.set(-4, 6, 8); scene.add(key);
    var rim = new T.DirectionalLight(0xff8fb1, 2.2); rim.position.set(6, -2, -3); scene.add(rim);
    var warm = new T.PointLight(0xffa06b, 14, 14); warm.position.set(1.5, -1.5, 3);

    function clay(color, extra) {
      return new T.MeshPhysicalMaterial(Object.assign({ color: color, roughness: 0.32, metalness: 0.04, clearcoat: 0.9, clearcoatRoughness: 0.25 }, extra));
    }

    /* the bloom: three crossed capsules, the Claudia mark in clay (1 unit = its radius) */
    var bloom = new T.Group(), spin = new T.Group(), arms = new T.Group();
    var armGeo = new T.CapsuleGeometry(0.17, 1.66, 10, 24), armMat = clay(0xd97757);
    for (var i = 0; i < 3; i++) {
      var arm = new T.Mesh(armGeo, armMat);
      arm.rotation.z = i * Math.PI / 3;
      arms.add(arm);
    }
    var heart = new T.Mesh(new T.SphereGeometry(0.34, 40, 28), clay(0xf2a183, { emissive: 0x7a2c14, emissiveIntensity: 0.35 }));
    arms.add(heart);
    spin.add(arms);

    function ring(radius, color, tiltX, tiltY) {
      var g = new T.Group();
      g.rotation.set(tiltX, tiltY, 0);
      g.add(new T.Mesh(new T.TorusGeometry(radius, 0.012, 8, 140), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.55 })));
      var moon = new T.Mesh(new T.SphereGeometry(0.1, 24, 16), clay(color));
      g.add(moon);
      g.userData = { moon: moon, radius: radius };
      return g;
    }
    var rings = [ring(1.38, 0xc77ba6, 1.22, 0.2), ring(1.62, 0xe79b74, 1.38, -0.45)];
    bloom.add(spin, rings[0], rings[1], warm);
    scene.add(bloom);

    /* shapes that drift around the edges, placed as fractions of the view so they never cover the text */
    var geos = [
      new T.TorusGeometry(0.42, 0.17, 24, 56), new T.IcosahedronGeometry(0.5, 0),
      new T.BoxGeometry(0.66, 0.66, 0.66), new T.SphereGeometry(0.34, 32, 24),
      new T.CapsuleGeometry(0.2, 0.55, 8, 20), new T.OctahedronGeometry(0.46, 0)
    ];
    var spots = [[-0.41, 0.33], [0.4, 0.29], [-0.44, -0.2], [0.43, -0.27], [-0.25, -0.4], [0.24, -0.41]];
    var tints = [0xc77ba6, 0xe79b74, 0xa98fd0, 0xf0b49a, 0xd97757, 0x9fb8c9];
    var shapes = spots.map(function (s, n) {
      var m = new T.Mesh(geos[n], clay(tints[n], { flatShading: n === 1 || n === 5, transparent: true, opacity: 0.9 }));
      m.userData = { x: s[0], y: s[1], seed: n * 1.7, depth: -1.5 - (n % 3) };
      scene.add(m);
      return m;
    });

    var count = 150, pos = new Float32Array(count * 3);
    for (var p = 0; p < count; p++) {
      pos[p * 3] = (Math.random() - 0.5) * 26;
      pos[p * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[p * 3 + 2] = -Math.random() * 8;
    }
    var dustGeo = new T.BufferGeometry();
    dustGeo.setAttribute("position", new T.BufferAttribute(pos, 3));
    var dust = new T.Points(dustGeo, new T.PointsMaterial({ color: 0xd97757, size: 0.05, transparent: true, opacity: 0.45, depthWrite: false }));
    scene.add(dust);

    var W = 1, H = 1, unit = 1, radius = 1, home = { x: 0, y: 0 };
    var mouse = { x: 0, y: 0 }, look = { x: 0, y: 0 }, kick = 0, raf = 0, clock = 0, last = 0;

    function layout() {
      var box = host.getBoundingClientRect(), spot = hero.getBoundingClientRect();
      W = Math.max(1, box.width); H = Math.max(1, box.height);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      unit = 2 * camera.position.z * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / H; // world units per pixel
      home.x = (spot.left - box.left + spot.width / 2 - W / 2) * unit;
      home.y = -(spot.top - box.top + spot.height / 2 - H / 2) * unit;
      radius = Math.max(0.01, Math.min(spot.height / 2.5, spot.width / 3.4) * unit);
      var small = W < 700;
      shapes.forEach(function (m, n) {
        m.visible = !small || n < 2 || n > 3;
        m.scale.setScalar((small ? 30 : 58) * unit);
      });
    }

    function draw(t) {
      look.x += (mouse.x - look.x) * 0.05;
      look.y += (mouse.y - look.y) * 0.05;
      kick *= 0.95;
      bloom.position.set(home.x, home.y + Math.sin(t * 1.1) * radius * 0.06, 0);
      bloom.scale.setScalar(radius);
      bloom.rotation.set(look.y * 0.35, look.x * 0.45, 0);
      arms.rotation.z += 0.0025 + kick * 0.18;
      spin.rotation.y = Math.sin(t * 0.55) * 0.45;
      rings.forEach(function (r, n) {
        var a = t * (n ? -0.5 : 0.72) + n * 2;
        r.userData.moon.position.set(Math.cos(a) * r.userData.radius, Math.sin(a) * r.userData.radius, 0);
      });
      shapes.forEach(function (m) {
        var d = m.userData, far = (camera.position.z - d.depth) / camera.position.z;
        m.position.set(
          (d.x * W * unit - look.x * d.depth * 0.18) * far,
          (d.y * H * unit + look.y * d.depth * 0.18 + Math.sin(t * 0.7 + d.seed) * 0.22) * far,
          d.depth);
        m.rotation.set(t * 0.21 + d.seed, t * 0.27 + d.seed, 0);
      });
      dust.rotation.y = Math.sin(t * 0.07) * 0.12 + look.x * 0.03;
      dust.position.y = Math.sin(t * 0.2) * 0.2;
      renderer.render(scene, camera);
    }

    function active() { return !document.hidden && !document.body.classList.contains("has-chat"); }
    function frame(now) {
      raf = 0;
      if (!active()) return;
      clock += Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      draw(clock);
      raf = requestAnimationFrame(frame);
    }
    function refresh() {
      canvas.hidden = document.body.classList.contains("has-chat");
      if (!active()) return;
      layout();
      if (still) { draw(0.6); return; }
      draw(clock);
      if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
    }

    new ResizeObserver(refresh).observe(host);
    new ResizeObserver(refresh).observe(hero);
    // the greeting block moves when the message box grows, so follow its parents too
    if (hero.parentElement) new ResizeObserver(refresh).observe(hero.parentElement);
    new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("resize", refresh);
    if (document.fonts) document.fonts.ready.then(refresh);
    setTimeout(refresh, 450); // after the workspace pop-up has settled
    if (!still) {
      window.addEventListener("pointermove", function (e) {
        mouse.x = e.clientX / window.innerWidth * 2 - 1;
        mouse.y = e.clientY / window.innerHeight * 2 - 1;
      }, { passive: true });
      hero.addEventListener("click", function () { kick = 1; });
    }
    canvas.addEventListener("webglcontextlost", function () { document.body.classList.remove("has-3d"); canvas.remove(); });
    document.body.classList.add("has-3d");
    refresh();
  }

  loadThree().then(start).catch(function (e) {
    var c = document.getElementById("scene3d");
    if (c) c.remove();
    console.warn("3D scene skipped:", e);
  });
})();
