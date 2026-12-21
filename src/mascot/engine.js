import { CHARACTERS as characters, ANIMATIONS as all } from "./catalog.js";

/**
 * The approved Mr. Dodo artwork and choreography. The same engine drives the
 * companion gallery and the transparent desktop window.
 */
export function createMascotEngine(cv, options = {}) {
  const stageContext = cv.getContext("2d");
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = spriteCanvas.height = 84;
  const spriteContext = spriteCanvas.getContext("2d");
  let ctx = stageContext;
  const desktop = Boolean(options.desktop);
  const thumbnail = Boolean(options.thumbnail);
  const onFrame = options.onFrame;
  let character = characters[options.character] ? options.character : "patch";
  let clip = "idle",
    start = performance.now(),
    active = true,
    frameId = 0;
  let size = options.size ?? 1,
    opacity = options.opacity ?? 1,
    position = options.position ?? "bottom-right";
  let W = 0,
    H = 0,
    D = 1,
    last = 0,
    pointer = { x: 0, y: 0, active: false },
    drag = null,
    tugX = 0,
    tugY = 0,
    posX = 0,
    posY = 0,
    blinkStart = 0,
    nextBlink = 0,
    previousPose = null,
    lastPose = null,
    sceneAnchor = null,
    sceneSeed = 0.5;
  const colors = Object.fromEntries(
    Object.entries(characters).map(([key, value]) => [key, value.color]),
  );
  if (options.color) colors[character] = options.color;
  const TAU = Math.PI * 2,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const pulse = (t, s = 1) => Math.pow(Math.max(0, Math.sin(t * s * TAU)), 2);
  function key(t, period, points) {
    const u = t % period;
    for (let i = 1; i < points.length; i++) {
      if (u <= points[i][0]) {
        const a = points[i - 1],
          b = points[i];
        return lerp(a[1], b[1], smooth((u - a[0]) / (b[0] - a[0])));
      }
    }
    return points[points.length - 1][1];
  }
  const ink = "#49343b";
  const current = () => all.find((a) => a.id === clip);
  const characterType = () => characters[character].type;
  const isSmooth = () => characters[character].style === "smooth";
  function blend(hex, other, amount) {
    const a = parseInt(hex.slice(1), 16),
      b = parseInt(other.slice(1), 16);
    const n = [16, 8, 0].map((k) =>
      Math.round(lerp((a >> k) & 255, (b >> k) & 255, amount)),
    );
    return "#" + n.map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  function ellipse(x, y, rx, ry, fill, stroke = null, width = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function line(points, color, width = 2) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const p of points.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }
  function rounded(x, y, w, h, r, fill, stroke = null, width = 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function shapeGradient(color, x = -25, y = -75, r = 150) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, blend(color, "#fffaf0", 0.32));
    g.addColorStop(0.44, blend(color, "#fffaf0", 0.12));
    g.addColorStop(0.8, color);
    g.addColorStop(1, blend(color, "#76504a", 0.14));
    return g;
  }
  function shadow(x, y, s, opacity = 0.18) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.24);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 92 * s);
    g.addColorStop(0, `rgba(28,24,37,${opacity})`);
    g.addColorStop(1, "rgba(28,24,37,0)");
    ellipse(0, 0, 92 * s, 92 * s, g);
    ctx.restore();
  }
  const cell = 5;
  const runs = {
    boo: [
      [-17, -4, 5],
      [-16, -7, 7],
      [-15, -9, 9],
      [-14, -10, 10],
      [-13, -12, 11],
      [-12, -12, 12],
      [-11, -13, 12],
      [-10, -13, 13],
      [-9, -13, 13],
      [-8, -13, 13],
      [-7, -13, 13],
      [-6, -13, 13],
      [-5, -13, 13],
      [-4, -13, 13],
      [-3, -13, 13],
      [-2, -13, 13],
      [-1, -13, 13],
      [0, -13, 13],
      [1, -14, 14],
      [2, -14, 14],
      [3, -14, 14],
      [4, -15, 15],
      [5, -15, 15],
      [6, -15, 15],
      [7, -14, 15],
      [8, -13, 14],
      [9, -13, -8, -6, 4, 7, 13],
      [10, -12, -9, -4, 2, 8, 12],
      [11, -11, -10, -3, 0, 9, 11],
      [12, -2, -1, 10, 10],
    ],
    patch: [
      [-15, -8, 4],
      [-14, -10, 4],
      [-13, -12, 5],
      [-12, -13, 7],
      [-11, -13, 9],
      [-10, -13, 11],
      [-9, -13, 13],
      [-8, -13, 13],
      [-7, -13, 13],
      [-6, -13, 13],
      [-5, -13, 13],
      [-4, -14, 13],
      [-3, -14, 14],
      [-2, -14, 14],
      [-1, -14, 14],
      [0, -13, 14],
      [1, -13, 13],
      [2, -13, 13],
      [3, -13, 13],
      [4, -13, 13],
      [5, -13, 13],
      [6, -12, 12],
      [7, -12, 12],
      [8, -11, 11],
      [9, -11, -4, 3, 11],
      [10, -11, -5, 4, 11],
      [11, -10, -5, 4, 10],
    ],
    jelly: [
      [-18, 2, 3],
      [-17, 1, 5],
      [-16, -1, 5],
      [-15, -3, 4],
      [-14, -5, 3],
      [-13, -8, 7],
      [-12, -10, 10],
      [-11, -11, 11],
      [-10, -12, 12],
      [-9, -13, 12],
      [-8, -13, 13],
      [-7, -13, 13],
      [-6, -14, 13],
      [-5, -14, 14],
      [-4, -14, 14],
      [-3, -14, 14],
      [-2, -14, 14],
      [-1, -14, 14],
      [0, -14, 14],
      [1, -14, 14],
      [2, -13, 14],
      [3, -13, 13],
      [4, -14, 13],
      [5, -14, 14],
      [6, -13, 14],
      [7, -12, 13],
      [8, -11, 12],
      [9, -10, 11],
      [10, -10, -5, -2, 4, 7, 11],
      [11, -9, -6, -1, 3, 8, 10],
      [12, -1, 2],
    ],
    spirit: [
      [-17, 4, 6],
      [-16, 5, 9],
      [-15, 4, 10],
      [-14, -2, 2, 4, 10],
      [-13, -8, 11],
      [-12, -10, 12],
      [-11, -12, 13],
      [-10, -13, 13],
      [-9, -14, 13],
      [-8, -14, 13],
      [-7, -14, 14],
      [-6, -14, 14],
      [-5, -14, 14],
      [-4, -14, 14],
      [-3, -14, 14],
      [-2, -14, 14],
      [-1, -13, 14],
      [0, -13, 13],
      [1, -12, 13],
      [2, -11, 12],
      [3, -9, 10],
      [4, -7, 9],
      [5, -5, 9],
      [6, -3, 8],
      [7, -2, 7],
      [8, -1, 7],
      [9, -2, 6],
      [10, -4, 5],
      [11, -5, 3],
      [12, -6, 1],
      [13, -7, -1],
      [14, -8, -3],
      [15, -8, -4],
      [16, -7, -3],
      [17, -6, -2],
      [18, -4, -1],
      [19, -2, 0],
    ],
    alien: [
      [-14, -6, 7],
      [-13, -9, 9],
      [-12, -11, 11],
      [-11, -12, 12],
      [-10, -13, 13],
      [-9, -13, 13],
      [-8, -14, 13],
      [-7, -14, 14],
      [-6, -14, 14],
      [-5, -14, 14],
      [-4, -14, 14],
      [-3, -14, 14],
      [-2, -14, 14],
      [-1, -14, 14],
      [0, -14, 14],
      [1, -14, 14],
      [2, -14, 14],
      [3, -13, 13],
      [4, -13, 13],
      [5, -12, 12],
      [6, -12, 12],
      [7, -11, 11],
      [8, -11, 11],
      [9, -10, -3, 3, 10],
      [10, -10, -3, 3, 10],
      [11, -9, -4, 4, 9],
      [12, -8, -4, 4, 8],
    ],
    pika: [
      [-16, -7, 7],
      [-15, -10, 10],
      [-14, -12, 12],
      [-13, -13, 13],
      [-12, -14, 14],
      [-11, -14, 14],
      [-10, -14, 14],
      [-9, -14, 14],
      [-8, -14, 14],
      [-7, -14, 14],
      [-6, -14, 14],
      [-5, -15, 15],
      [-4, -15, 15],
      [-3, -15, 15],
      [-2, -14, 14],
      [-1, -13, 13],
      [0, -11, 11],
      [1, -10, 10],
      [2, -10, 10],
      [3, -11, 11],
      [4, -11, 11],
      [5, -11, 11],
      [6, -11, 11],
      [7, -11, 11],
      [8, -11, 11],
      [9, -10, 10],
      [10, -10, 10],
      [11, -12, -4, 4, 12],
      [12, -12, -4, 4, 12],
    ],
    leaf: [
      [-23, -3, 1],
      [-22, -4, 2],
      [-21, -5, 3],
      [-20, -5, 4],
      [-19, -3, 5],
      [-18, -1, 5],
      [-17, 1, 4],
      [-16, 2, 3],
      [-15, 2, 3],
    ],
    earL: [
      [-28, -13, -11],
      [-27, -13, -10],
      [-26, -13, -10],
      [-25, -13, -9],
      [-24, -12, -9],
      [-23, -12, -8],
      [-22, -12, -8],
      [-21, -11, -7],
      [-20, -11, -7],
      [-19, -10, -6],
      [-18, -10, -6],
      [-17, -10, -6],
      [-16, -9, -6],
      [-15, -9, -6],
    ],
    earR: [
      [-28, 11, 13],
      [-27, 10, 13],
      [-26, 10, 13],
      [-25, 9, 13],
      [-24, 9, 12],
      [-23, 8, 12],
      [-22, 8, 12],
      [-21, 7, 11],
      [-20, 7, 11],
      [-19, 6, 10],
      [-18, 6, 10],
      [-17, 6, 10],
      [-16, 6, 9],
      [-15, 6, 9],
    ],
    tail: [
      [-11, 17, 24],
      [-10, 15, 24],
      [-9, 15, 24],
      [-8, 15, 24],
      [-7, 15, 22],
      [-6, 15, 20],
      [-5, 16, 20],
      [-4, 17, 21],
      [-3, 17, 21],
      [-2, 15, 20],
      [-1, 14, 18],
      [0, 13, 17],
      [1, 13, 17],
      [2, 12, 16],
      [3, 11, 15],
      [4, 10, 14],
      [5, 10, 13],
    ],
  };
  const masks = {};
  for (const [name, rows] of Object.entries(runs)) {
    const pixels = new Set();
    for (const [y, ...ranges] of rows)
      for (let i = 0; i < ranges.length; i += 2)
        for (let x = ranges[i]; x <= ranges[i + 1]; x++)
          pixels.add(`${x},${y}`);
    masks[name] = pixels;
  }
  function pix(x, y, color, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x) * cell,
      Math.round(y) * cell,
      w * cell,
      h * cell,
    );
  }
  function paintMask(name, color, options = {}) {
    const pixels = masks[name],
      outline = blend(color, ink, 0.58),
      shade = blend(color, ink, 0.23),
      light = blend(color, "#fff8e7", 0.2);
    const shift = (y) =>
      Math.round(((options.lean || 0) * Math.max(0, -y - 2)) / 75);
    for (const token of pixels) {
      const [x, y] = token.split(",").map(Number);
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        if (!pixels.has(`${x + dx},${y + dy}`))
          pix(x + dx + shift(y + dy), y + dy, outline);
      }
    }
    for (const token of pixels) {
      const [x, y] = token.split(",").map(Number);
      let tone = color;
      if (!pixels.has(`${x - 1},${y}`) || !pixels.has(`${x},${y - 1}`))
        tone = light;
      if (!pixels.has(`${x + 1},${y}`) || !pixels.has(`${x},${y + 1}`) || y > 7)
        tone = shade;
      if (options.tip && y <= -25) tone = "#494050";
      if (name === "tail" && y >= 2) tone = blend(color, "#895835", 0.56);
      pix(x + shift(y), y, tone);
    }
  }
  function body(type, t, color, back, p) {
    paintMask(type, color, { lean: p.headLean });
    const highlight = blend(color, "#fffced", 0.48),
      shadowColor = blend(color, ink, 0.25);
    if (type === "boo") {
      const glint = blend(color, "#bcb3df", 0.42),
        hem = blend(color, "#a39bc3", 0.37);
      pix(-9, -12, "#fffefc", 3);
      pix(-11, -11, "#fffefc", 2, 3);
      pix(-12, 6, hem, 3);
      pix(-6, 8, hem, 4);
      pix(3, 7, hem, 4);
      pix(10, 6, hem, 3);
      if (!back) {
        pix(-10, 2, glint, 2);
        pix(9, 2, glint, 2);
      }
      pix(5, 10 + Math.round(Math.sin(t * 2) * 0.5), glint);
    }
    if (type === "patch") {
      pix(-10, -12, highlight, 4);
      pix(-12, -10, highlight, 1, 4);
      pix(-11, -11, highlight);
      const shift = Math.round(Math.sin(t * 2.2));
      const oy = -18 + Math.round(Math.cos(t * 1.6));
      pix(9 + shift, oy, blend(color, ink, 0.6), 4, 4);
      pix(10 + shift, oy + 1, highlight, 2, 2);
      if (!back) {
        pix(10, 4, shadowColor, 1, 2);
        pix(9, 5, shadowColor, 3);
      }
    }
    if (type === "jelly") {
      pix(-8, -10, highlight, 3);
      pix(-10, -9, highlight, 2, 2);
      pix(-11, -7, highlight, 1, 2);
      if (!back) {
        pix(9, 3, shadowColor);
        pix(10, 4, shadowColor);
      }
    }
    if (type === "spirit") {
      pix(-9, -9, highlight, 3);
      pix(-11, -8, highlight, 2, 2);
      pix(-12, -6, highlight);
      if (!back) {
        pix(8, 1, highlight);
        pix(7, 2, highlight, 3);
        pix(8, 3, highlight);
      }
    }
    if (type === "alien") {
      pix(-8, -10, highlight, 3);
      pix(-10, -9, highlight, 2);
      pix(-11, -8, highlight);
      if (!back) {
        pix(8, 2, shadowColor);
        pix(10, 1, shadowColor);
      }
    }
    if (type === "pika" && back) {
      pix(-7, -2, "#ad7942", 14, 2);
      pix(-5, 3, "#ad7942", 10, 2);
    }
    if (type === "jelly" && back) {
      pix(-5, 4, shadowColor, 5);
      pix(-3, 5, shadowColor, 3);
    }
  }
  function antenna(t, color) {
    const leaf = blend(color, "#416d52", 0.38);
    ctx.save();
    ctx.translate(Math.round(Math.sin(t * 2.6)) * cell, 0);
    paintMask("leaf", leaf);
    pix(-2, -22, blend(leaf, "#fff3b5", 0.35), 3);
    pix(0, -21, blend(leaf, "#fff3b5", 0.35));
    ctx.restore();
    pix(2, -15, blend(color, "#426c50", 0.46), 2, 3);
  }
  function pikaDetails(t, color, back) {
    ctx.save();
    ctx.translate(0, Math.round(Math.sin(t * 2)) * cell);
    paintMask("tail", color);
    ctx.restore();
    paintMask("earL", color, { tip: true });
    paintMask("earR", color, { tip: true });
    pix(-12, -26, "#383040", 2, 2);
    pix(11, -26, "#383040", 2, 2);
  }
  function pixelStroke(points, color, width = 1) {
    const cells = new Set();
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1].map((v) => Math.round(v / cell)),
        b = points[i].map((v) => Math.round(v / cell));
      let x = a[0],
        y = a[1],
        dx = Math.abs(b[0] - x),
        dy = -Math.abs(b[1] - y),
        sx = x < b[0] ? 1 : -1,
        sy = y < b[1] ? 1 : -1,
        e = dx + dy;
      for (;;) {
        const lo = -Math.floor((width - 1) / 2),
          hi = Math.ceil((width - 1) / 2);
        for (let ix = lo; ix <= hi; ix++)
          for (let iy = lo; iy <= hi; iy++) cells.add(`${x + ix},${y + iy}`);
        if (x === b[0] && y === b[1]) break;
        const d = 2 * e;
        if (d >= dy) {
          e += dy;
          x += sx;
        }
        if (d <= dx) {
          e += dx;
          y += sy;
        }
      }
    }
    for (const point of cells) {
      const [x, y] = point.split(",").map(Number);
      pix(x, y, color);
    }
  }
  function arms(color, t, gesture, back, type) {
    if (back) return;
    const a = gesture,
      outline = blend(color, ink, 0.69),
      fill = blend(color, "#fff1d9", 0.14);
    for (const side of [-1, 1]) {
      const rootX = side * (type === "pika" ? 38 : 49),
        rootY = 15;
      let x = side * 51,
        y = 37,
        elbowX = side * 61,
        elbowY = 26;
      if (a === "wave" && side === 1) {
        x = 73 + Math.sin(t * 6) * 7;
        y = -29 + Math.cos(t * 6) * 6;
        elbowX = 75;
        elbowY = 15;
      }
      if (a === "dance" || a === "stretch" || a === "celebrate") {
        y = a === "stretch" ? -41 : -8 + Math.sin(t * 5.5 + side) * 16;
        x = side * (68 + Math.sin(t * 3 + side) * 3);
        elbowX = side * 78;
        elbowY = y + 20;
      }
      if (a === "crawl") {
        const step = Math.sin(t * 10 + (side * Math.PI) / 2);
        x = side * (69 + step * 12);
        y = 63 - Math.max(0, step) * 20;
        elbowX = side * 68;
        elbowY = 42;
      }
      if (a === "facepalm" && side === 1) {
        x = 24;
        y = -27;
        elbowX = 61;
        elbowY = 4;
      }
      if (a === "shy" || a === "hideface") {
        const peek = smooth(Math.max(0, Math.sin(t * 1.8)));
        x = side * (a === "hideface" ? 20 + 18 * peek : 33 + 8 * peek);
        y = a === "hideface" ? -24 + 14 * peek : 5 - 10 * peek;
        elbowX = side * 55;
        elbowY = 20;
      }
      if (a === "pout" || a === "cross") {
        x = -side * 15;
        y = 28 + side * 5;
        elbowX = side * 49;
        elbowY = 43;
      }
      if (a === "hug") {
        x = side * 33;
        y = 37;
        elbowX = side * 62;
        elbowY = 46;
      }
      if (a === "clap") {
        x = side * (7 + 30 * Math.pow(Math.sin(t * 4.5), 2));
        y = 20;
        elbowX = side * 55;
        elbowY = 39;
      }
      if (a === "water") {
        const sip = pulse(t, 0.36);
        x = side === 1 ? 42 - 10 * sip : -35;
        y = side === 1 ? 38 - 23 * sip : 42;
        elbowX = side * 58;
        elbowY = 35;
      }
      if (a === "snack") {
        x = side === 1 ? 25 : 0;
        y = 26 - 13 * pulse(t, 0.5);
        elbowX = side * 56;
        elbowY = 30;
      }
      if (a === "book" || a === "todo" || a === "timer" || a === "check") {
        x = side * (a === "book" ? 43 : 30);
        y = 37 + Math.sin(t * 2 + side);
        elbowX = side * 61;
        elbowY = 38;
      }
      if (a === "notes") {
        x = side === 1 ? 13 + Math.sin(t * 8) * 12 : -34;
        y = side === 1 ? 44 + Math.sin(t * 7) * 3 : 44;
        elbowX = side * 57;
        elbowY = 35;
      }
      if (a === "weep" || a === "wipe") {
        const wipe = pulse(t, 0.58);
        x = side === 1 ? 40 - 15 * wipe : -30;
        y = side === 1 ? 28 - 47 * wipe : 35;
        elbowX = side * 59;
        elbowY = 29;
      }
      if (a === "slump") {
        x = side * 32;
        y = 46;
        elbowX = side * 62;
        elbowY = 50;
      }
      const points = [];
      for (let i = 0; i <= 6; i++) {
        const u = i / 6,
          v = 1 - u;
        points.push([
          v * v * rootX + 2 * v * u * elbowX + u * u * x,
          v * v * rootY + 2 * v * u * elbowY + u * u * y,
        ]);
      }
      pixelStroke(points, outline, 3);
      pixelStroke(points, fill, 2);
      if (
        [
          "shy",
          "hideface",
          "facepalm",
          "wave",
          "notes",
          "weep",
          "wipe",
          "hug",
        ].includes(a)
      )
        pix(Math.round((x + side * 4) / cell), Math.round(y / cell), outline);
    }
  }
  function eye(x, y, style, side, blink, gazeX, gazeY) {
    const ex = Math.round((x + gazeX) / cell),
      ey = Math.round((y + gazeY) / cell);
    if (style === "happy" || style === "squint") {
      pix(ex - 2, ey, ink);
      pix(ex - 1, ey - 1, ink, 2);
      pix(ex + 1, ey, ink);
      return;
    }
    if (style === "closed" || blink < 0.23) {
      pix(ex - 1, ey, ink, 3);
      return;
    }
    if (style === "angry" || style === "pout") {
      pix(ex - 1, ey, ink, 3);
      pix(ex + (side < 0 ? 1 : -1), ey - 1, ink);
      return;
    }
    const width = style === "wide" ? 3 : 2,
      height = style === "wide" || style === "weep" ? 4 : 3;
    const h =
      style === "confused" && side === 1
        ? 2
        : Math.max(1, Math.round(height * blink));
    pix(ex - Math.floor(width / 2), ey - Math.floor(h / 2), ink, width, h);
    if (h >= 3 && (style === "weep" || style === "wide"))
      pix(ex - 1, ey - Math.floor(h / 2), "#fff9ed");
  }
  function brows(y, style, faceX) {
    if (
      ![
        "angry",
        "sad",
        "weep",
        "focus",
        "confused",
        "pout",
        "shy",
        "wide",
      ].includes(style)
    )
      return;
    const ey = Math.round((y - 18) / cell);
    for (const side of [-1, 1]) {
      const ex = Math.round((faceX + side * 22) / cell);
      if (style === "angry") {
        pix(ex - side, ey + 1, ink);
        pix(ex, ey, ink);
        pix(ex + side, ey - 1, ink);
      } else if (style === "sad" || style === "weep" || style === "shy") {
        pix(ex - side, ey - 1, ink);
        pix(ex, ey, ink);
        pix(ex + side, ey, ink);
      } else {
        pix(ex - 1, ey, ink, 2);
        if (style === "confused" && side === 1) pix(ex + 1, ey - 1, ink);
      }
    }
  }
  function mouth(style, t, y) {
    const ey = Math.round(y / cell);
    if (["happy", "laugh", "wide"].includes(style)) {
      pix(-2, ey, ink, 5);
      pix(-1, ey + 1, ink, 3);
      if (style === "laugh" && Math.sin(t * 7) > 0.2) pix(0, ey + 2, "#c47783");
    } else if (style === "sad" || style === "pout" || style === "puff") {
      pix(-1, ey - 1, ink, 3);
      pix(-2, ey, ink);
      pix(2, ey, ink);
    } else if (style === "surprise" || style === "scared" || style === "kiss") {
      pix(0, ey, ink, 1, 2);
    } else if (style === "sleep") {
      pix(-1, ey, ink, 3);
    } else {
      pix(-1, ey, ink);
      pix(0, ey + 1, ink);
      pix(1, ey, ink);
    }
  }
  function glasses(y) {
    const ey = Math.round(y / cell),
      c = "#40445e";
    for (const x of [-5, 4]) {
      pix(x - 3, ey - 3, c, 7);
      pix(x - 3, ey + 3, c, 7);
      pix(x - 4, ey - 2, c, 1, 5);
      pix(x + 4, ey - 2, c, 1, 5);
      pix(x - 2, ey - 2, "#e9edf1a0", 2);
    }
    pix(-1, ey - 1, c, 2);
  }
  function headphones() {
    const dark = "#383c65",
      mid = "#637aac",
      light = "#9bc8e8";
    pix(-10, -18, dark, 21, 2);
    pix(-13, -16, dark, 3, 2);
    pix(11, -16, dark, 3, 2);
    pix(-15, -14, dark, 2, 8);
    pix(13, -14, dark, 2, 8);
    pix(-17, -8, dark, 5, 7);
    pix(12, -8, dark, 5, 7);
    pix(-16, -7, mid, 3, 5);
    pix(13, -7, mid, 3, 5);
    pix(-16, -7, light, 1, 3);
    pix(13, -7, light, 1, 3);
    pix(-9, -19, light, 18, 1);
  }
  function celestialHat() {
    const dark = "#353653",
      body = "#59618d",
      bright = "#8196bc",
      gold = "#f5d18b";
    pix(-17, -16, dark, 35, 2);
    pix(-15, -18, body, 31, 2);
    pix(-10, -20, dark, 20, 2);
    pix(-9, -23, body, 18, 3);
    pix(-6, -26, body, 12, 3);
    pix(-2, -28, body, 8, 2);
    pix(1, -30, body, 6, 2);
    pix(6, -29, bright, 3, 1);
    pix(-9, -23, bright, 2, 2);
    pix(-13, -18, bright, 22);
    pix(-2, -25, gold, 1, 3);
    pix(-3, -24, gold, 3);
    pix(4, -21, gold);
    pix(-12, -20, gold, 25);
  }
  function mask(y) {
    ctx.save();
    ctx.translate(0, y);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(7, -13);
      ctx.bezierCurveTo(24, -30, 43, -28, 49, -21);
      ctx.bezierCurveTo(44, 7, 26, 14, 13, 6);
      ctx.closePath();
      ctx.fillStyle = "#26202c";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(14, -12);
      ctx.bezierCurveTo(27, -24, 39, -24, 42, -19);
      ctx.bezierCurveTo(37, 2, 26, 9, 17, 3);
      ctx.closePath();
      ctx.fillStyle = "#f5f8ff";
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  function heart(x, y, s, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 15);
    ctx.bezierCurveTo(-23, 1, -27, -14, -13, -19);
    ctx.bezierCurveTo(-5, -22, 0, -15, 0, -11);
    ctx.bezierCurveTo(2, -18, 11, -23, 18, -17);
    ctx.bezierCurveTo(30, -5, 18, 5, 0, 15);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  function spark(x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        l = i % 2 ? r * 0.26 : r;
      const px = Math.cos(a) * l,
        py = Math.sin(a) * l;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  function book(t) {
    ctx.save();
    ctx.translate(0, 37);
    ctx.rotate(Math.sin(t * 2) * 0.025);
    ctx.beginPath();
    ctx.moveTo(-51, -13);
    ctx.quadraticCurveTo(-25, -24, 0, -8);
    ctx.quadraticCurveTo(25, -24, 51, -13);
    ctx.lineTo(46, 23);
    ctx.quadraticCurveTo(23, 12, 0, 30);
    ctx.quadraticCurveTo(-23, 12, -46, 23);
    ctx.closePath();
    ctx.fillStyle = "#496c91";
    ctx.fill();
    ctx.translate(0, -4);
    ctx.beginPath();
    ctx.moveTo(-46, -13);
    ctx.quadraticCurveTo(-25, -20, 0, -5);
    ctx.quadraticCurveTo(25, -20, 46, -13);
    ctx.lineTo(42, 19);
    ctx.quadraticCurveTo(23, 10, 0, 26);
    ctx.quadraticCurveTo(-23, 10, -42, 19);
    ctx.closePath();
    ctx.fillStyle = "#fff1d7";
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      line(
        [
          [-39, -9 + i * 6],
          [-16, -3 + i * 6],
        ],
        "#c3b493",
        1,
      );
      line(
        [
          [13, -3 + i * 6],
          [37, -9 + i * 6],
        ],
        "#c3b493",
        1,
      );
    }
    line(
      [
        [0, -5],
        [0, 24],
      ],
      "#968773",
      1,
    );
    if (t % 3 > 2.1) {
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.quadraticCurveTo(
        25 * Math.sin((((t % 3) - 2.1) * Math.PI) / 0.9),
        -34,
        0,
        26,
      );
      ctx.closePath();
      ctx.fillStyle = "#fff8eb";
      ctx.fill();
    }
    ctx.restore();
  }
  function glass(t) {
    const p = pulse(t, 0.36);
    ctx.save();
    ctx.translate(28 - 15 * p, 38 - 23 * p);
    ctx.rotate(-0.1 - 0.42 * p);
    ctx.beginPath();
    ctx.moveTo(-16, -25);
    ctx.lineTo(16, -25);
    ctx.lineTo(12, 24);
    ctx.quadraticCurveTo(0, 29, -12, 24);
    ctx.closePath();
    ctx.fillStyle = "rgba(210,244,255,.44)";
    ctx.fill();
    ctx.strokeStyle = "#7db8d4";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(48,172,229,.68)";
    ctx.fillRect(-17, -9 + 9 * p, 34, 38);
    ellipse(0, -9 + 9 * p, 16, 4, "#a7eff9");
    ctx.restore();
    ellipse(-9, -12, 2, 9, "#ffffffcb");
    ctx.restore();
  }
  function checklist(t) {
    ctx.save();
    ctx.translate(0, 35);
    ctx.rotate(-0.07);
    rounded(-35, -28, 70, 59, 7, "#fff1d8", "#b5a489", 1.5);
    rounded(-14, -34, 28, 12, 5, "#a1b1c1", "#65798b");
    for (let i = 0; i < 3; i++) {
      rounded(-25, -17 + i * 13, 9, 9, 2, "#fff5e5", "#b4a28b");
      if (i === 0 || (t % 3 > 1.5 && i === 1))
        line(
          [
            [-24, -13 + i * 13],
            [-21, -10 + i * 13],
            [-16, -17 + i * 13],
          ],
          "#3d985f",
          2,
        );
      line(
        [
          [-9, -12 + i * 13],
          [23 - (i % 2) * 6, -12 + i * 13],
        ],
        "#b39f84",
        2,
      );
    }
    ctx.restore();
  }
  function timer(t) {
    ctx.save();
    ctx.translate(0, 38);
    ellipse(0, 0, 27, 27, "#f6ede1", "#997c69", 2);
    rounded(-7, -36, 14, 10, 3, "#bf7565");
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      line(
        [
          [Math.sin(a) * 20, Math.cos(a) * 20],
          [Math.sin(a) * 23, Math.cos(a) * 23],
        ],
        "#977c69",
        1.7,
      );
    }
    const a = t * 0.95;
    line(
      [
        [0, 0],
        [Math.sin(a) * 18, -Math.cos(a) * 18],
      ],
      "#d76a61",
      2.7,
    );
    ellipse(0, 0, 3, 3, "#997c69");
    ctx.restore();
  }
  function cookie(t) {
    ctx.save();
    ctx.translate(11, 27 - 16 * pulse(t, 0.5));
    ctx.rotate(0.15);
    ellipse(0, 0, 19, 19, "#cc9862", "#92572e", 1.4);
    for (const [x, y] of [
      [-8, -7],
      [6, -9],
      [5, 5],
      [-7, 7],
      [0, 13],
    ])
      ellipse(x, y, 2.3, 2.7, "#785039");
    if (t % 2 > 0.7) ellipse(13, -10, 8, 8, colors[character]);
    ctx.restore();
  }
  function desk() {
    rounded(-59, 46, 12, 27, 5, "#bd946d", "#71564a", 2);
    rounded(47, 46, 12, 27, 5, "#bd946d", "#71564a", 2);
    rounded(-75, 37, 150, 15, 7, "#e0bb91", "#78594b", 2.6);
    line(
      [
        [-62, 42],
        [62, 42],
      ],
      "#f5d8b1",
      2,
    );
  }
  function pencil(t) {
    ctx.save();
    ctx.translate(18 + Math.sin(t * 8) * 12, 40 + Math.sin(t * 7) * 3);
    ctx.rotate(-0.45 + Math.sin(t * 8) * 0.13);
    rounded(-2.7, -34, 5.4, 31, 2, "#e9ba65", "#785e47", 1.5);
    rounded(-2.7, -38, 5.4, 6, 2, "#d98e8e", "#785e47", 1.2);
    ctx.beginPath();
    ctx.moveTo(-2.7, -3);
    ctx.lineTo(0, 4);
    ctx.lineTo(2.7, -3);
    ctx.closePath();
    ctx.fillStyle = "#8b725c";
    ctx.fill();
    ctx.restore();
  }
  function tears(y, faceX, t, crying, onlyOne = false) {
    const count = onlyOne ? 1 : 2;
    for (let sideIndex = 0; sideIndex < count; sideIndex++) {
      const side = sideIndex === 0 ? 1 : -1,
        phase = (t * 0.67 + sideIndex * 0.28) % 1;
      if (t < 0.5) continue;
      const startX = faceX + side * 22,
        startY = y + 7;
      if (crying) {
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
          startX + side * 3,
          startY + 10,
          startX + side * 5,
          Math.min(43, startY + 25 + phase * 21),
        );
        ctx.strokeStyle = "#7bb9cc";
        ctx.lineWidth = 4.2;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.strokeStyle = "#d4f7fa";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      const ty = startY + phase * 49,
        tx = startX + side * phase * 9;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(-side * 0.14);
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.bezierCurveTo(5, 0, 5, 5, 0, 6);
      ctx.bezierCurveTo(-5, 5, -5, 0, 0, -5);
      ctx.closePath();
      ctx.fillStyle = "#98d5df";
      ctx.fill();
      ctx.strokeStyle = "#729ead";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ellipse(-1.2, 0, 1.15, 1.9, "#f4ffff");
      ctx.restore();
    }
  }
  function pose(t) {
    const p = {
      x: W * 0.5,
      y: H * 0.65,
      sx: 1,
      sy: 1,
      rot: Math.sin(t * 1.4) * 0.012,
      face: "open",
      mouth: "normal",
      gesture: "none",
      alpha: 1,
      color: colors[character],
      back: false,
      glass: false,
      web: false,
      mask: false,
      fx: null,
      prop: null,
      shadow: true,
      headLean: Math.sin(t * 1.4) * 1.5,
      headDrop: 0,
      faceDx: 0,
      faceDy: 0,
      blush: 0.22,
      turn: 0,
      puffed: 0,
    };
    const bob = Math.sin(t * 1.85) * 0.016;
    p.sx += bob;
    p.sy -= bob;
    const left = 48,
      right = W - 48,
      cycle = (t % 3.2) / 3.2,
      wave = Math.sin(t * 6);
    switch (clip) {
      case "happy": {
        const h = key(t, 2.7, [
          [0, 0],
          [0.18, -0.22],
          [0.5, 1],
          [0.79, 0],
          [0.92, -0.25],
          [1.15, 0],
          [1.48, 0.7],
          [1.77, 0],
          [2.7, 0],
        ]);
        p.y -= h * 28;
        p.sx *= 1 - h * 0.09;
        p.sy *= 1 + h * 0.13;
        p.face = h > 0.1 ? "happy" : "open";
        p.mouth = "happy";
        p.gesture = "celebrate";
        p.fx = "hearts";
        p.blush = 0.9;
        break;
      }
      case "angry": {
        const hot = key(t, 4.5, [
            [0, 0.1],
            [0.45, 0.7],
            [0.9, 1],
            [2.1, 1],
            [3.1, 0.72],
            [4.15, 0.45],
            [4.5, 0.1],
          ]),
          stomp = key(t, 4.5, [
            [0, 0],
            [0.55, 0],
            [0.8, 1],
            [0.96, -0.4],
            [1.15, 0],
            [1.3, 0.8],
            [1.47, -0.4],
            [1.7, 0],
            [4.5, 0],
          ]);
        p.sx *= 1 + 0.13 * hot - 0.035 * stomp;
        p.sy *= 1 - 0.15 * hot + 0.09 * stomp;
        p.headDrop = 8 * hot;
        p.y += 12 * hot - 13 * stomp;
        p.x += Math.sin(t * 25) * 1.4 * hot;
        p.rot = Math.sin(t * 5) * 0.055 * hot;
        p.face = hot > 0.38 ? "angry" : "pout";
        p.mouth = "puff";
        p.gesture = "cross";
        p.color = blend(p.color, "#f3a09b", 0.42 * hot);
        p.blush = 0.8 * hot;
        p.puffed = hot;
        p.fx = hot > 0.65 ? "anger" : null;
        break;
      }
      case "sad": {
        const e = smooth(Math.min(t / 1.25, 1));
        p.sx *= 1 + 0.12 * e;
        p.sy *= 1 - 0.17 * e;
        p.y += 15 * e;
        p.rot = -0.045 * e;
        p.headDrop = 11 * e;
        p.headLean = -7 * e;
        p.faceDy = 6 * e;
        p.faceDx = -4 * e;
        p.face = "sad";
        p.mouth = "sad";
        p.blush = 0.2;
        p.gesture = "weep";
        p.fx = "tear";
        break;
      }
      case "confused":
        p.rot = 0.23 + Math.sin(t * 2.8) * 0.17;
        p.face = "confused";
        p.mouth = "surprise";
        p.fx = "question";
        break;
      case "sleep":
      case "nap":
      case "goodnight": {
        const e = smooth(Math.min(t / 1.3, 1));
        p.sx *= lerp(1, 1.22, e);
        p.sy *= lerp(1, 0.48, e);
        p.y += 38 * e;
        p.face = "closed";
        p.mouth = "sleep";
        p.fx = "sleep";
        if (clip !== "sleep") {
          p.x = lerp(W * 0.5, W - Math.min(111, W * 0.29), e);
          if (clip === "goodnight") p.prop = "blanket";
        }
        break;
      }
      case "surprise": {
        const e = pulse(t, 0.66);
        p.sx *= 1 - e * 0.23;
        p.sy *= 1 + e * 0.3;
        p.y -= e * 22;
        p.face = "wide";
        p.mouth = "surprise";
        p.fx = "shock";
        break;
      }
      case "thinking":
        p.rot = -0.15 + Math.sin(t * 2) * 0.07;
        p.face = "focus";
        p.mouth = "normal";
        p.fx = "thought";
        break;
      case "excited":
        p.y -= pulse(t, 1.7) * 37;
        p.rot = Math.sin(t * 9) * 0.14;
        p.face = "wide";
        p.mouth = "happy";
        p.gesture = "celebrate";
        p.fx = "sparkles";
        break;
      case "focus":
      case "study":
      case "notes": {
        const e = smooth(Math.min(t / 0.8, 1));
        const scanning = Math.sin(t * 1.7);
        p.y += 10 * e;
        p.sx *= 1.045;
        p.sy *= 0.93;
        p.headDrop = 7 * e;
        p.headLean = 4 * scanning;
        p.faceDy = 4 * e;
        p.faceDx = 2 * scanning;
        p.rot = -0.04 + 0.045 * scanning;
        p.face = "focus";
        p.glass = true;
        p.prop = clip === "notes" ? "notes" : "book";
        p.gesture = clip === "notes" ? "notes" : "book";
        p.blush = 0.23;
        break;
      }
      case "scared":
        p.sx *= 0.72;
        p.sy *= 0.74;
        p.x += Math.sin(t * 40) * 3;
        p.y += 15;
        p.face = "wide";
        p.mouth = "scared";
        p.fx = "shock";
        break;
      case "celebrate":
      case "done":
        p.y -= pulse(t, 1) * 49;
        p.rot = Math.sin(t * 4) * 0.25;
        p.face = "happy";
        p.mouth = "happy";
        p.gesture = "celebrate";
        p.fx = "confetti";
        if (clip === "done") p.prop = "check";
        break;
      case "shy":
      case "hideface": {
        const hiding = key(t, 4.1, [
          [0, 0.15],
          [0.7, 1],
          [1.45, 1],
          [2.3, 0.35],
          [2.9, 0.65],
          [3.65, 0.2],
          [4.1, 0.15],
        ]);
        p.rot = -0.06 - 0.12 * hiding;
        p.sx *= 1 - 0.06 * hiding;
        p.sy *= 1 - 0.09 * hiding;
        p.y += 7 * hiding;
        p.headLean = -9 * hiding;
        p.headDrop = 4 * hiding;
        p.faceDx = -5 * hiding;
        p.faceDy = 3 * hiding;
        p.face = hiding > 0.78 ? "closed" : "shy";
        p.mouth = "normal";
        p.gesture = clip === "hideface" ? "hideface" : "shy";
        p.blush = 0.55 + 0.45 * hiding;
        p.fx = "shy";
        break;
      }
      case "sulk": {
        const walk = smooth(Math.min(t / 1.4, 1)),
          turn = smooth((t - 1.05) / 0.8),
          sit = smooth((t - 1.7) / 0.85);
        p.x = lerp(W * 0.5, W - Math.min(112, W * 0.29), walk);
        p.y -= Math.sin(t * 8) ** 2 * 7 * (1 - walk);
        p.y += 18 * sit;
        p.sx *= 1 + 0.12 * sit;
        p.sy *= 1 - 0.23 * sit;
        p.turn = turn;
        p.back = turn > 0.51;
        p.rot = 0.04 * Math.sin(t * 5) * (1 - sit);
        p.headDrop = 10 * sit;
        p.headLean = 6 * sit;
        p.face = "sad";
        p.mouth = "sad";
        p.gesture = "weep";
        p.fx = p.back ? "gloom" : null;
        break;
      }
      case "drop": {
        const u = t % 5.2;
        const e = smooth(u / 1.25) * (1 - smooth((u - 3.7) / 1.5));
        p.y = lerp(-130, H * 0.56, e) + Math.sin(t * 2.8) * 4 * e;
        p.web = true;
        p.rot = Math.sin(t * 2) * 0.04;
        p.shadow = false;
        p.sy *= 1 + Math.sin(u * 4) * 0.045 * (1 - e);
        break;
      }
      case "swing": {
        const a = Math.sin(t * 1.9) * 0.58,
          L = H * 0.53;
        p.x = W * 0.5 + Math.sin(a) * L;
        p.y = Math.cos(a) * L;
        p.rot = -a;
        p.web = true;
        p.mask = true;
        p.color = "#e46767";
        p.shadow = false;
        break;
      }
      case "climb": {
        const u = t % 5.1,
          e = key(t, 5.1, [
            [0, 0],
            [0.5, 0],
            [0.9, 0.17],
            [1.2, 0.23],
            [1.55, 0.38],
            [1.8, 0.45],
            [2.15, 0.63],
            [2.5, 0.7],
            [3.05, 1],
            [3.72, 1],
            [5.1, 0],
          ]);
        p.y = lerp(H * 0.64, -115, e);
        p.x += Math.sin(t * 6) * 4;
        p.rot = Math.sin(t * 6) * 0.07;
        p.web = true;
        p.gesture = u < 3.1 ? "stretch" : "none";
        p.shadow = false;
        break;
      }
      case "left":
      case "right": {
        const side = clip === "left" ? 1 : -1;
        const e = smooth((t % 3.5) / 0.7) - smooth(((t % 3.5) - 2.4) / 0.8);
        p.x = clip === "left" ? lerp(-96, 67, e) : lerp(W + 96, W - 67, e);
        p.y = H * 0.5;
        p.rot = (side * Math.PI) / 2;
        p.shadow = false;
        break;
      }
      case "wall":
        p.x = W - 49;
        p.y = lerp(H + 78, -90, smooth((t % 4.3) / 4.3));
        p.rot = -Math.PI / 2 + Math.sin(t * 13) * 0.08;
        p.gesture = "dance";
        p.shadow = false;
        break;
      case "ceiling":
        p.x = lerp(-60, W + 60, (t % 5) / 5);
        p.y = 92;
        p.rot = Math.PI + Math.sin(t * 11) * 0.08;
        p.gesture = "dance";
        p.shadow = false;
        break;
      case "ghost":
        p.x = W * 0.5 + Math.sin(t * 1.3) * W * 0.22;
        p.y = H * 0.48 + Math.sin(t * 2.6) * H * 0.14;
        p.rot = Math.sin(t * 2) * 0.12;
        p.alpha = 0.71;
        p.color = blend(p.color, "#d3dbff", 0.74);
        p.shadow = false;
        p.fx = "ghost";
        break;
      case "walk":
        p.x = lerp(left + 25, right - 25, (Math.sin(t * 1.05) + 1) / 2);
        p.y -= pulse(t, 1.7) * 17;
        p.rot = wave * 0.09;
        p.gesture = "dance";
        break;
      case "follow":
        p.x = pointer.active ? clamp(pointer.x, 65, W - 65) : W * 0.5;
        p.y = pointer.active ? clamp(pointer.y, 110, H - 88) : H * 0.65;
        p.rot = clamp((p.x - posX) * 0.003, -0.22, 0.22);
        p.shadow = false;
        break;
      case "hide": {
        const side = Math.floor(t / 3.2) % 2 ? 1 : -1,
          e = smooth((t % 3.2) / 0.7) - smooth(((t % 3.2) - 1.7) / 0.7);
        p.x = side === -1 ? lerp(-80, 58, e) : lerp(W + 80, W - 58, e);
        p.y = H * 0.58;
        p.rot = -side * Math.PI * 0.5;
        p.shadow = false;
        break;
      }
      case "roll":
        p.x = lerp(-90, W + 90, (t % 4) / 4);
        p.y = H * 0.67;
        p.rot = t * 5;
        p.sx *= 0.91;
        p.sy *= 0.94;
        p.face = "happy";
        break;
      case "fall": {
        const e = t % 3.5;
        if (e < 1.1) {
          p.y = lerp(-150, H * 0.73, Math.pow(e / 1.1, 2));
          p.sy *= 1.18;
          p.sx *= 0.82;
        } else {
          const squish = Math.exp(-(e - 1.1) * 3) * Math.cos((e - 1.1) * 9);
          p.y += squish * 36;
          p.sx *= 1 + Math.max(-0.18, squish * 0.55);
          p.sy *= 1 - Math.max(-0.19, squish * 0.48);
        }
        p.face = "wide";
        p.mouth = "surprise";
        break;
      }
      case "rise": {
        const u = t % 5.4;
        const rise = smooth(u / 0.95);
        const rebound =
          u > 0.95 ? Math.sin((u - 0.95) * 8) * Math.exp(-(u - 0.95) * 4) : 0;
        p.y = lerp(H + 130, H * 0.62, rise) - 38 * rebound;
        p.sx *= 1 - 0.13 * (1 - rise);
        p.sy *= 1 + 0.2 * (1 - rise);
        p.gesture = "wave";
        p.face = "happy";
        p.mouth = "happy";
        p.fx = u > 0.9 ? "sparkles" : null;
        p.shadow = false;
        break;
      }
      case "comet": {
        const u = t % 5.4;
        const travel = smooth(u / 2.2);
        p.x = lerp(-125, W * 0.67, travel);
        p.y =
          lerp(-120, H * 0.62, travel) + Math.sin(travel * Math.PI) * H * 0.15;
        p.rot = (1 - travel) * 0.8 + Math.sin(t * 3) * 0.045;
        p.gesture = travel < 1 ? "stretch" : "celebrate";
        p.face = "happy";
        p.mouth = "happy";
        p.fx = travel < 1 ? "trail" : "sparkles";
        p.shadow = false;
        break;
      }
      case "parachute": {
        const u = t % 5.4;
        const descent = smooth(u / 3.3);
        p.y = lerp(-135, H * 0.67, descent);
        p.x = W * 0.5 + Math.sin(t * 2.2) * W * 0.13 * (1 - descent);
        p.rot = Math.sin(t * 2.2) * 0.11 * (1 - descent);
        p.canopy = u < 3.5 ? 1 - smooth((u - 3.15) / 0.35) : 0;
        p.gesture = u < 3.5 ? "stretch" : "wave";
        p.face = "happy";
        p.mouth = "happy";
        p.shadow = false;
        break;
      }
      case "portal": {
        const u = t % 5.4;
        const open = smooth((u - 0.3) / 0.95);
        p.sx *= Math.max(0.04, open);
        p.sy *= Math.max(0.04, open);
        p.alpha = open;
        p.y = H * 0.55 + 13 * Math.sin(t * 2);
        p.rot = (1 - open) * Math.PI;
        p.gesture = "celebrate";
        p.face = "happy";
        p.mouth = "happy";
        p.fx = u < 2.6 ? "portal" : "sparkles";
        p.shadow = false;
        break;
      }
      case "pinball": {
        p.x =
          W *
          key(t, 5.4, [
            [0, -0.12],
            [0.75, 0.3],
            [1.45, 0.83],
            [2.1, 0.43],
            [2.8, 0.16],
            [3.5, 0.63],
            [4.25, 0.5],
            [5.4, 0.5],
          ]);
        p.y =
          H *
          key(t, 5.4, [
            [0, 0.65],
            [0.75, 0.2],
            [1.45, 0.46],
            [2.1, 0.74],
            [2.8, 0.33],
            [3.5, 0.25],
            [4.25, 0.62],
            [5.4, 0.62],
          ]);
        p.rot = Math.sin(t * 5) * 0.33;
        p.sx *= 1 + pulse(t, 0.9) * 0.09;
        p.sy *= 1 - pulse(t, 0.9) * 0.12;
        p.gesture = "celebrate";
        p.face = "wide";
        p.mouth = "happy";
        p.fx = "sparkles";
        p.shadow = false;
        break;
      }
      case "zip": {
        const u = t % 5.4;
        const travel = 1 - Math.pow(1 - clamp(u / 1.15, 0, 1), 3);
        p.x =
          lerp(W + 130, W * 0.46, travel) -
          Math.sin(Math.max(0, u - 1.15) * 8) *
            35 *
            Math.exp(-Math.max(0, u - 1.15) * 5);
        p.y = H * 0.62;
        p.sx *= 1 + 0.42 * (1 - travel);
        p.sy *= 1 - 0.16 * (1 - travel);
        p.rot = -0.22 * (1 - travel);
        p.gesture = travel < 1 ? "stretch" : "shy";
        p.face = "happy";
        p.mouth = "laugh";
        p.fx = u < 1.8 ? "dust" : null;
        p.shadow = false;
        break;
      }
      case "toppeek": {
        const u = t % 5.4;
        const peek = smooth(u / 0.8);
        const drop = smooth((u - 2.1) / 1.3);
        p.x = W * 0.65;
        p.y = lerp(lerp(-105, 82, peek), H * 0.59, drop);
        p.rot = Math.PI * (1 - drop);
        p.gesture = "wave";
        p.face = "happy";
        p.mouth = "happy";
        p.shadow = false;
        break;
      }
      case "orbit": {
        const u = t % 5.4;
        const angle = (u / 4.5) * TAU - Math.PI / 2;
        const radius = Math.min(W * 0.31, H * 0.28);
        p.x = W * 0.5 + Math.cos(angle) * radius;
        p.y = H * 0.5 + Math.sin(angle) * radius;
        p.rot = Math.sin(angle) * 0.26;
        p.gesture = "celebrate";
        p.face = "happy";
        p.mouth = "happy";
        p.fx = "trail";
        p.shadow = false;
        break;
      }
      case "teleport": {
        const u = t % 5.4;
        const phase = Math.min(2, Math.floor(u / 1.55));
        const fractions = [
          [0.25, 0.36],
          [0.76, 0.45],
          [0.5, 0.66],
        ];
        const local = u - phase * 1.55;
        const reveal =
          smooth(local / 0.26) *
          (phase === 2 ? 1 : 1 - smooth((local - 1.15) / 0.25));
        p.x = W * fractions[phase][0];
        p.y = H * fractions[phase][1];
        p.alpha = reveal;
        p.sx *= Math.max(0.06, reveal);
        p.sy *= 1.2 - 0.2 * reveal;
        p.face = "wide";
        p.mouth = "surprise";
        p.gesture = "wave";
        p.fx = local < 0.5 || (phase < 2 && local > 1.15) ? "teleport" : null;
        p.shadow = false;
        break;
      }
      case "bubble": {
        const u = t % 5.4;
        const glide = smooth(u / 3.35);
        const pop = smooth((u - 3.4) / 0.7);
        p.x = W * 0.5 + Math.sin(t * 1.8) * W * 0.15 * (1 - pop);
        p.y = lerp(H + 130, H * 0.37, glide) + pop * H * 0.22;
        p.rot = Math.sin(t * 2) * 0.13;
        p.face = "happy";
        p.mouth = "happy";
        p.gesture = u < 3.4 ? "shy" : "celebrate";
        p.fx = u < 3.4 ? "bubble" : "sparkles";
        p.shadow = false;
        break;
      }
      case "peekaboo": {
        const u = t % 5.4;
        const side = sceneSeed < 0.5 ? -1 : 1;
        const reveal = key(t, 5.4, [
          [0, 0],
          [0.55, 0.52],
          [1.08, 0.52],
          [1.4, 0.04],
          [1.75, 0.04],
          [2.25, 1],
          [2.6, 0.92],
          [3.15, 1],
          [5.4, 1],
        ]);
        const hidden = side === -1 ? -110 : W + 110;
        const shown =
          side === -1 ? Math.min(W * 0.3, 155) : Math.max(W * 0.7, W - 155);
        p.x = lerp(hidden, shown, reveal);
        p.y = H * (0.38 + sceneSeed * 0.26);
        p.rot = -side * (1 - reveal) * Math.PI * 0.45;
        p.face = u < 1.8 ? "wide" : "happy";
        p.mouth = u < 1.8 ? "surprise" : "happy";
        p.gesture = u < 1.8 ? "hideface" : "wave";
        p.fx = u > 2.15 ? "sparkles" : null;
        p.shadow = false;
        break;
      }
      case "haunt": {
        const u = t % 5.4;
        const reveal = smooth(u / 1.5);
        const friendly = smooth((u - 1.2) / 0.9);
        const fromRight = sceneSeed >= 0.5;
        p.x = lerp(
          fromRight ? W + 120 : -120,
          W * (fromRight ? 0.73 : 0.27),
          reveal,
        );
        p.y = H * 0.47 + Math.sin(t * 3) * 15;
        p.alpha = 0.12 + reveal * 0.88;
        p.color = blend("#9993b8", p.color, friendly);
        p.rot = Math.sin(t * 3) * 0.12;
        p.face = friendly > 0.7 ? "happy" : "wide";
        p.mouth = friendly > 0.7 ? "happy" : "surprise";
        p.gesture = friendly > 0.7 ? "wave" : "none";
        p.fx = u < 2.1 ? "mist" : "ghost";
        p.shadow = false;
        break;
      }
      case "boom": {
        const u = t % 5.4;
        const reveal = smooth((u - 0.22) / 0.4);
        const rebound =
          u > 0.62 ? Math.exp(-(u - 0.62) * 3) * Math.sin((u - 0.62) * 11) : 0;
        p.x = W * (0.23 + sceneSeed * 0.54);
        p.y = H * (0.48 + Math.sin(sceneSeed * Math.PI) * 0.13) - rebound * 24;
        p.alpha = reveal;
        p.sx *= Math.max(0.05, reveal * (1 + rebound * 0.25));
        p.sy *= Math.max(0.05, reveal * (1 - rebound * 0.22));
        p.face = "wide";
        p.mouth = "happy";
        p.gesture = "celebrate";
        p.fx = u < 1.4 ? "burst" : "sparkles";
        p.shadow = false;
        break;
      }
      case "herodrop": {
        const u = t % 5.4;
        const descend = smooth(u / 1.65);
        p.x = W * (0.22 + sceneSeed * 0.56) + Math.sin(t * 2.6) * 23 * descend;
        p.y = lerp(-145, H * 0.47, descend) + Math.sin(t * 5) * 6 * descend;
        p.web = true;
        p.mask = true;
        p.color = "#e46767";
        p.rot = Math.sin(t * 2.6) * 0.1;
        p.gesture = "wave";
        p.shadow = false;
        break;
      }
      case "crawl": {
        const u = t % 5.4;
        const fromRight = sceneSeed > 0.5;
        const creep = smooth(u / 2.15);
        const stand = smooth((u - 2.15) / 0.65);
        const stride = Math.sin(u * 10) * (1 - stand);
        const target = W * (fromRight ? 0.67 : 0.33);
        p.x = lerp(fromRight ? W + 105 : -105, target, creep);
        p.y = H - Math.min(H * 0.24, 112) + (1 - stand) * 25 - stand * 12;
        p.rot = (fromRight ? -1 : 1) * 0.27 * (1 - stand) + stride * 0.055;
        p.sx *= 1 + 0.22 * (1 - stand) + stride * 0.045;
        p.sy *= 0.62 + 0.38 * stand - stride * 0.035;
        p.gesture = u < 2.45 ? "crawl" : "wave";
        p.face = u < 2.45 ? "wide" : "happy";
        p.mouth = u < 2.45 ? "normal" : "happy";
        break;
      }
      case "wave":
        p.gesture = "wave";
        p.face = "happy";
        p.mouth = "happy";
        break;
      case "laugh":
        p.x += Math.sin(t * 12) * 3;
        p.rot = Math.sin(t * 7) * 0.08;
        p.sy *= 1 + 0.08 * Math.sin(t * 9);
        p.face = "happy";
        p.mouth = "laugh";
        p.gesture = "shy";
        break;
      case "dance":
      case "headphones":
        p.x += Math.sin(t * 3) * 35;
        p.y -= pulse(t, 1.1) * 22;
        p.rot = Math.sin(t * 4) * 0.17;
        p.gesture = "dance";
        p.face = "happy";
        p.mouth = "happy";
        p.fx = "notes";
        if (clip === "headphones") p.accessory = "headphones";
        break;
      case "wizard":
        p.rot = Math.sin(t * 2) * 0.055;
        p.y -= pulse(t, 0.67) * 12;
        p.face = "happy";
        p.mouth = "happy";
        p.gesture = "wave";
        p.fx = "sparkles";
        p.accessory = "hat";
        break;
      case "hug":
        p.gesture = "hug";
        p.face = "happy";
        p.mouth = "happy";
        p.prop = "heart";
        p.fx = "hearts";
        break;
      case "kiss":
        p.sx *= 0.96;
        p.rot = -0.08;
        p.face = "closed";
        p.mouth = "kiss";
        p.fx = "hearts";
        break;
      case "cry":
      case "wipe": {
        const sob = key(t, 3.8, [
          [0, 0.3],
          [0.33, 1],
          [0.63, 0.25],
          [0.9, 0.85],
          [1.2, 0.3],
          [1.5, 0.8],
          [1.8, 0.3],
          [2.5, 0.12],
          [3.3, 0.4],
          [3.8, 0.3],
        ]);
        p.face = sob > 0.72 ? "closed" : "weep";
        p.mouth = "sad";
        p.sy *= 0.91 - 0.055 * sob;
        p.sx *= 1 + 0.04 * sob;
        p.headDrop = 7 + sob * 4;
        p.headLean = -1;
        p.y += 9 + sob * 3;
        p.x += Math.sin(t * 13) * sob * 1.4;
        p.gesture = clip === "wipe" ? "wipe" : "weep";
        p.fx = "cry";
        p.blush = 0.22;
        break;
      }
      case "pout":
        p.face = "pout";
        p.mouth = "puff";
        p.gesture = "cross";
        p.rot = -0.09;
        p.sx *= 1.08;
        p.puffed = 0.75;
        p.faceDx = -5;
        p.blush = 0.6;
        break;
      case "facepalm":
        p.face = "closed";
        p.gesture = "facepalm";
        p.rot = 0.17;
        p.fx = "gloom";
        break;
      case "clap":
        p.face = "happy";
        p.mouth = "happy";
        p.gesture = "clap";
        p.y -= pulse(t, 1.2) * 13;
        p.fx = "sparkles";
        break;
      case "pet":
        p.sx *= 1.05;
        p.sy *= 0.88;
        p.face = "happy";
        p.mouth = "happy";
        p.rot = Math.sin(t * 3) * 0.1;
        p.fx = "hearts";
        break;
      case "stretch":
      case "break": {
        const e = pulse(t, 0.35);
        p.sy *= 1 + e * 0.32;
        p.sx *= 1 - e * 0.12;
        p.y -= 20 * e;
        p.face = "closed";
        p.mouth = "happy";
        p.gesture = "stretch";
        break;
      }
      case "spark":
        p.x += Math.sin(t * 34) * 2;
        p.y -= pulse(t, 0.9) * 8;
        p.face = "wide";
        p.mouth = "happy";
        p.fx = "electric";
        break;
      case "water":
        p.face = "happy";
        p.mouth = "normal";
        p.prop = "water";
        p.gesture = "water";
        break;
      case "todo":
        p.face = "focus";
        p.prop = "todo";
        p.gesture = "todo";
        break;
      case "timer":
        p.face = "focus";
        p.prop = "timer";
        p.gesture = "timer";
        break;
      case "desksad": {
        const e = smooth(Math.min(t / 1.25, 1));
        p.face = "sad";
        p.mouth = "sad";
        p.headDrop = 18 * e;
        p.headLean = -12 * e;
        p.faceDx = -5 * e;
        p.faceDy = 7 * e;
        p.rot = -0.065;
        p.sy *= 1 - 0.14 * e;
        p.y += 13 * e;
        p.gesture = "slump";
        p.prop = "desk";
        p.fx = "tear";
        break;
      }
      case "snack":
        p.face = "happy";
        p.mouth = "happy";
        p.prop = "snack";
        p.gesture = "snack";
        break;
      case "welcome":
        p.y =
          lerp(H + 150, H * 0.65, smooth(Math.min(t / 0.8, 1))) -
          pulse(t, 0.75) * 12;
        p.gesture = "wave";
        p.mouth = "happy";
        p.face = "happy";
        break;
    }
    if (
      ["spirit", "boo", "ripple"].includes(characterType()) &&
      p.shadow &&
      clip !== "nap" &&
      clip !== "sleep" &&
      clip !== "sulk"
    ) {
      p.y -= (characterType() === "boo" ? 14 : 22) + Math.sin(t * 2.6) * 6;
      p.shadow = false;
    }
    return p;
  }
  function effects(p, t, s) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    const fx = p.fx;
    if (fx === "hearts") {
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.65 + i / 3) % 1;
        ctx.globalAlpha = (1 - u) * 0.95;
        heart(
          Math.sin(i * 2.1 + t) * 34 + (i % 2 ? 50 : -50),
          -64 - u * 77,
          0.38 + 0.19 * u,
          "#f47d9f",
        );
      }
    }
    if (fx === "sparkles" || fx === "shock") {
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5 + t * 0.35;
        const k = 5 + 4 * Math.sin(t * 6 + i);
        ctx.globalAlpha = 0.82;
        spark(
          Math.cos(a) * 95,
          Math.sin(a) * 75 - 24,
          Math.max(2, k),
          i % 2 ? "#fbd164" : "#f4b076",
        );
      }
    }
    if (
      fx === "question" ||
      fx === "thought" ||
      fx === "sleep" ||
      fx === "notes" ||
      fx === "gloom" ||
      fx === "anger"
    ) {
      const symbol = {
        question: "?",
        thought: "···",
        sleep: "z",
        notes: "♫",
        gloom: "…",
        anger: "✦",
      }[fx];
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < (fx === "sleep" ? 3 : 1); i++) {
        const u = (t * 0.42 + i / 3) % 1;
        ctx.globalAlpha = fx === "sleep" ? 1 - u : 0.9;
        ctx.font = `${fx === "sleep" ? 16 + u * 9 : 29}px system-ui`;
        ctx.fillStyle =
          fx === "anger"
            ? "#ce6c67"
            : getComputedStyle(cv)
                .getPropertyValue("--muted-foreground")
                .trim() || "#8e8e97";
        ctx.fillText(symbol, 65 + u * 20, -70 - u * 35);
      }
    }
    if (fx === "shy") {
      ctx.fillStyle = "#92bbc8";
      ctx.beginPath();
      ctx.moveTo(76, -51);
      ctx.quadraticCurveTo(69, -40, 75, -37);
      ctx.quadraticCurveTo(84, -38, 76, -51);
      ctx.fill();
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.32 + i * 0.5) % 1;
        ctx.globalAlpha = (1 - u) * 0.65;
        heart(-62 - u * 9, -45 - u * 33, 0.23, "#d990a0");
      }
    }
    if (fx === "cry" && t > 1.2) {
      ctx.globalAlpha = 0.52;
      ellipse(27, 64, Math.min(21, 7 + t * 3), 4, "#a3dce4");
    }
    if (fx === "confetti") {
      const palette = ["#f6b953", "#ec80a0", "#86cdb2", "#85a9f6", "#d1a0eb"];
      for (let i = 0; i < 28; i++) {
        const u = (t * 0.44 + i * 0.073) % 1;
        const x = Math.sin(i * 47.8) * 130 * u,
          y = -104 - u * 70 + u * u * 220;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(i + t * 4);
        ctx.fillStyle = palette[i % palette.length];
        ctx.fillRect(-2.5, -3.5, 5, 9);
        ctx.restore();
      }
    }
    if (fx === "electric") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + t * 2,
          rad = 76 + Math.sin(t * 11 + i) * 12;
        ctx.save();
        ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad - 25);
        ctx.rotate(a);
        line(
          [
            [0, 0],
            [12, -5],
            [8, 5],
            [20, 2],
          ],
          "#e9c348",
          3.7,
        );
        line(
          [
            [0, 0],
            [12, -5],
            [8, 5],
            [20, 2],
          ],
          "#fff9b0",
          1.5,
        );
        ctx.restore();
      }
    }
    if (fx === "trail") {
      const palette = ["#fac771", "#92d4d8", "#f3a0ae", "#b8a7ed"];
      for (let i = 0; i < 8; i++) {
        const phase = (t * 0.8 + i / 8) % 1;
        ctx.globalAlpha = 1 - phase;
        const angle = t * 1.4 - phase * 2.5;
        const x =
          clip === "orbit"
            ? Math.cos(angle) * (110 + phase * 60)
            : -70 - phase * 90;
        const y =
          clip === "orbit"
            ? Math.sin(angle) * (110 + phase * 60)
            : -35 - phase * 66;
        spark(x, y, 8 - phase * 5, palette[i % palette.length]);
      }
    }
    if (fx === "portal") {
      const phase = smooth((t % 5.4) / 0.7);
      ctx.globalAlpha = 0.65 * (1 - smooth(((t % 5.4) - 1.6) / 1.1));
      for (let ring = 0; ring < 3; ring++) {
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          Math.max(2, 107 * phase + ring * 9),
          Math.max(2, 125 * phase + ring * 9),
          0,
          0,
          TAU,
        );
        ctx.lineWidth = ring === 0 ? 5 : 2;
        ctx.strokeStyle = ring % 2 ? "#9ab9f6" : "#b68ae5";
        ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const a = t * 2 + (i * TAU) / 10;
        spark(Math.cos(a) * 115, Math.sin(a) * 130, 5, "#f5d792");
      }
    }
    if (fx === "dust") {
      for (let i = 0; i < 6; i++) {
        const phase = (t * 1.5 + i / 6) % 1;
        ctx.globalAlpha = 0.45 * (1 - phase);
        ellipse(
          78 + phase * 115,
          55 - phase * 18 + Math.sin(i) * 8,
          8 + phase * 15,
          5 + phase * 7,
          "#b6bcc9",
        );
      }
    }
    if (fx === "teleport") {
      for (let i = 0; i < 13; i++) {
        const orbit = t * 6 + i * 1.7;
        ctx.globalAlpha = 0.5 + Math.sin(orbit) * 0.3;
        ctx.fillStyle = i % 2 ? "#8bd1d5" : "#b9a2ef";
        ctx.fillRect(
          Math.sin(orbit) * 122,
          Math.cos(orbit * 0.8) * 105,
          7 + (i % 4) * 5,
          5,
        );
      }
    }
    if (fx === "bubble") {
      const radius = characterType() === "pika" ? 145 : 105;
      ctx.globalAlpha = 0.52;
      const sheen = ctx.createRadialGradient(
        -radius * 0.35,
        -radius * 0.55,
        5,
        0,
        -10,
        radius,
      );
      sheen.addColorStop(0, "#ffffff30");
      sheen.addColorStop(0.8, "#a2d9ed0a");
      sheen.addColorStop(1, "#9bd6ea7d");
      ellipse(0, -12, radius, radius, sheen, "#a6dbe8", 3);
      ctx.beginPath();
      ctx.arc(0, -12, radius - 8, Math.PI * 1.05, Math.PI * 1.34);
      ctx.strokeStyle = "#fffaf1";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.globalAlpha = 1;
      ellipse(-radius * 0.56, -radius * 0.7, 7, 4, "#ffffffbd");
    }
    if (fx === "mist") {
      for (let i = 0; i < 9; i++) {
        const phase = (t * 0.5 + i / 9) % 1;
        ctx.globalAlpha = 0.23 * (1 - phase);
        ellipse(
          Math.sin(i * 2.4 + t) * (70 + phase * 85),
          Math.cos(i * 1.8 + t) * 62 + phase * 42,
          14 + phase * 24,
          9 + phase * 14,
          "#8e86ad",
        );
      }
    }
    if (fx === "burst") {
      const phase = clamp(((t % 5.4) - 0.1) / 1.15, 0, 1);
      const palette = ["#f4bd75", "#eb92b0", "#80c8bf", "#a4a6e9"];
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        ctx.globalAlpha = (1 - phase) * 0.9;
        const distance = 30 + phase * 138;
        spark(
          Math.cos(a) * distance,
          Math.sin(a) * distance,
          Math.max(2, 12 - 9 * phase),
          palette[i % 4],
        );
        if (i % 3 === 0)
          ellipse(
            Math.cos(a) * (distance + 7),
            Math.sin(a) * (distance + 7),
            9 + phase * 12,
            6 + phase * 8,
            "#e9e1cd",
          );
      }
    }
    if (fx === "ghost") {
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.36 + i / 4) % 1;
        ctx.globalAlpha = (1 - u) * 0.23;
        ellipse(
          -60 + u * 120,
          70 + Math.sin(i + t) * 16,
          8 + u * 10,
          5,
          "#aeaffc",
        );
      }
    }
    ctx.restore();
  }
  function softHem(t, p) {
    const lean = p.headLean,
      drop = p.headDrop;
    const wave = (i) => 5.5 * Math.sin(t * 2.9 + i * 0.85);
    ctx.beginPath();
    ctx.moveTo(-80, 39);
    ctx.bezierCurveTo(-83, 22, -70, 7, -65, -9);
    ctx.bezierCurveTo(
      -68 + lean,
      -27 + drop,
      -60 + lean,
      -53 + drop,
      -45 + lean,
      -67 + drop,
    );
    ctx.bezierCurveTo(
      -30 + lean,
      -85 + drop,
      -12 + lean,
      -92 + drop,
      5 + lean,
      -86 + drop,
    );
    ctx.bezierCurveTo(
      36 + lean,
      -91 + drop,
      59 + lean,
      -71 + drop,
      64 + lean,
      -48 + drop,
    );
    ctx.bezierCurveTo(70 + lean, -28 + drop, 62, -9, 72, 11);
    ctx.bezierCurveTo(80, 27, 91, 38, 81, 51);
    ctx.bezierCurveTo(72, 65 + wave(0), 58, 70 + wave(0), 47, 58 + wave(1));
    ctx.bezierCurveTo(36, 45 + wave(1), 31, 45 + wave(1), 22, 52 + wave(2));
    ctx.bezierCurveTo(10, 67 + wave(2), 0, 75 + wave(2), -13, 61 + wave(3));
    ctx.bezierCurveTo(-24, 46 + wave(3), -34, 45 + wave(3), -44, 56 + wave(4));
    ctx.bezierCurveTo(-56, 72 + wave(4), -72, 67 + wave(4), -80, 51);
    ctx.bezierCurveTo(-83, 46, -82, 42, -80, 39);
    ctx.closePath();
  }
  function softSilhouette(type, t, p) {
    const lean = p.headLean;
    const sway = Math.sin(t * 2.8) * 4;
    ctx.beginPath();
    switch (type) {
      case "patch":
        ctx.moveTo(-64, 32);
        ctx.bezierCurveTo(-78, 6, -70, -43, -49 + lean, -64);
        ctx.bezierCurveTo(-30 + lean, -85, 8 + lean, -84, 35 + lean, -72);
        ctx.bezierCurveTo(60, -63, 72, -43, 70, -9);
        ctx.bezierCurveTo(73, 17, 67, 38, 52, 48);
        ctx.quadraticCurveTo(48, 69, 31, 69);
        ctx.quadraticCurveTo(15, 68, 12, 53);
        ctx.quadraticCurveTo(0, 57, -12, 53);
        ctx.quadraticCurveTo(-15, 69, -32, 69);
        ctx.quadraticCurveTo(-50, 68, -51, 49);
        ctx.quadraticCurveTo(-60, 45, -64, 32);
        break;
      case "jelly":
        ctx.moveTo(-62, 36);
        ctx.bezierCurveTo(-85, 10, -65, -40, -37 + lean, -62);
        ctx.bezierCurveTo(-18, -75, 4 + sway, -78, 12 + sway, -103);
        ctx.bezierCurveTo(33 + sway, -97, 28 + sway, -76, 40, -67);
        ctx.bezierCurveTo(71, -49, 84, -13, 68, 28);
        ctx.bezierCurveTo(64, 44, 58, 65, 45, 65);
        ctx.quadraticCurveTo(32, 68, 26, 52);
        ctx.quadraticCurveTo(17, 48, 12, 60);
        ctx.quadraticCurveTo(0, 80, -13, 60);
        ctx.quadraticCurveTo(-19, 50, -26, 54);
        ctx.quadraticCurveTo(-34, 69, -47, 65);
        ctx.quadraticCurveTo(-62, 61, -62, 36);
        break;
      case "spirit":
        ctx.moveTo(-58, 21);
        ctx.bezierCurveTo(-86, -14, -62, -69, -22 + lean, -74);
        ctx.bezierCurveTo(5, -78, 39 + sway, -68, 38 + sway, -92);
        ctx.bezierCurveTo(62 + sway, -91, 79, -66, 67, -36);
        ctx.bezierCurveTo(73, -4, 57, 25, 26, 40);
        ctx.bezierCurveTo(8, 50, 4, 80, 26 + sway, 85);
        ctx.bezierCurveTo(1, 99, -28, 79, -23, 53);
        ctx.bezierCurveTo(-40, 46, -52, 34, -58, 21);
        break;
      case "alien":
        ctx.moveTo(-63, 27);
        ctx.bezierCurveTo(-78, 1, -69, -32, -46 + lean, -52);
        ctx.bezierCurveTo(-24 + lean, -77, 20 + lean, -78, 45, -55);
        ctx.bezierCurveTo(73, -35, 77, 3, 61, 30);
        ctx.quadraticCurveTo(57, 45, 44, 49);
        ctx.quadraticCurveTo(45, 67, 29, 66);
        ctx.quadraticCurveTo(15, 65, 12, 53);
        ctx.quadraticCurveTo(0, 58, -12, 53);
        ctx.quadraticCurveTo(-15, 66, -30, 66);
        ctx.quadraticCurveTo(-45, 66, -45, 49);
        ctx.quadraticCurveTo(-58, 43, -63, 27);
        break;
      case "pika":
        ctx.moveTo(-58, 36);
        ctx.bezierCurveTo(-81, 5, -73, -37, -47 + lean, -64);
        ctx.bezierCurveTo(-25 + lean, -88, 26 + lean, -88, 49, -63);
        ctx.bezierCurveTo(74, -37, 82, 5, 58, 37);
        ctx.quadraticCurveTo(50, 47, 44, 48);
        ctx.quadraticCurveTo(49, 68, 30, 68);
        ctx.quadraticCurveTo(17, 68, 12, 54);
        ctx.quadraticCurveTo(0, 58, -12, 54);
        ctx.quadraticCurveTo(-18, 69, -32, 68);
        ctx.quadraticCurveTo(-48, 67, -44, 48);
        ctx.quadraticCurveTo(-54, 46, -58, 36);
        break;
      case "boo": {
        const wave = (i) => Math.sin(t * 2.7 + i) * 3.4;
        ctx.moveTo(-65, 39);
        ctx.bezierCurveTo(-78, 20, -65, -6, -66, -26);
        ctx.bezierCurveTo(-65, -66, -33 + lean, -87, 0 + lean, -83);
        ctx.bezierCurveTo(39 + lean, -86, 67, -59, 66, -24);
        ctx.bezierCurveTo(64, -3, 79, 22, 66, 42);
        ctx.quadraticCurveTo(57, 64 + wave(0), 42, 52 + wave(1));
        ctx.quadraticCurveTo(27, 39 + wave(1), 18, 56 + wave(2));
        ctx.quadraticCurveTo(0, 76 + wave(2), -18, 56 + wave(2));
        ctx.quadraticCurveTo(-27, 39 + wave(3), -42, 52 + wave(3));
        ctx.quadraticCurveTo(-55, 65 + wave(4), -65, 39);
        break;
      }
    }
    ctx.closePath();
  }
  function softAppendages(type, t, color, outline) {
    if (type === "alien") {
      const leaf = blend(color, "#427b58", 0.42);
      ctx.save();
      ctx.rotate(Math.sin(t * 2.6) * 0.085);
      line(
        [
          [1, -65],
          [5, -91],
          [12, -103],
        ],
        leaf,
        7,
      );
      ctx.beginPath();
      ctx.moveTo(8, -91);
      ctx.bezierCurveTo(-29, -79, -42, -111, -36, -122);
      ctx.bezierCurveTo(-11, -124, 4, -111, 8, -91);
      ctx.moveTo(9, -92);
      ctx.bezierCurveTo(5, -119, 32, -130, 45, -122);
      ctx.bezierCurveTo(43, -101, 25, -90, 9, -92);
      ctx.fillStyle = shapeGradient(leaf, -20, -125, 80);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      line(
        [
          [-29, -114],
          [-6, -101],
          [7, -92],
          [26, -111],
          [38, -117],
        ],
        blend(leaf, "#e9ffd2", 0.5),
        1.7,
      );
      ctx.restore();
    }
    if (type === "pika") {
      ctx.save();
      ctx.translate(0, Math.sin(t * 3) * 4);
      ctx.beginPath();
      ctx.moveTo(54, 28);
      ctx.lineTo(76, 10);
      ctx.lineTo(65, -12);
      ctx.lineTo(98, -19);
      ctx.lineTo(90, -45);
      ctx.quadraticCurveTo(112, -57, 123, -44);
      ctx.lineTo(109, -8);
      ctx.lineTo(87, -3);
      ctx.lineTo(99, 17);
      ctx.lineTo(63, 43);
      ctx.closePath();
      ctx.fillStyle = shapeGradient(color, 80, -48, 84);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(36, -60);
        ctx.rotate(0.14 + Math.sin(t * 2.1 + side) * 0.07);
        ctx.beginPath();
        ctx.moveTo(-12, 12);
        ctx.bezierCurveTo(-19, -16, -10, -69, 5, -88);
        ctx.quadraticCurveTo(29, -60, 19, -23);
        ctx.quadraticCurveTo(13, 0, 8, 12);
        ctx.closePath();
        ctx.fillStyle = shapeGradient(color, -6, -65, 105);
        ctx.fill();
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "#504354";
        ctx.beginPath();
        ctx.moveTo(-28, -82);
        ctx.lineTo(29, -100);
        ctx.lineTo(31, -52);
        ctx.quadraticCurveTo(0, -35, -29, -57);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.restore();
      }
    }
  }
  function softEye(x, y, style, side, blink, gazeX, gazeY) {
    ctx.save();
    ctx.translate(x + gazeX, y + gazeY);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3a3349";
    ctx.lineWidth = 3.4;
    if (
      style === "happy" ||
      style === "closed" ||
      style === "squint" ||
      blink < 0.17
    ) {
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(0, style === "happy" ? -12 : 5, 9, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }
    let rx = 8.2,
      ry = 11.4;
    if (style === "wide") {
      rx = 11;
      ry = 14;
    }
    if (style === "angry") {
      ry = 5.6;
      ctx.rotate(side * 0.3);
    }
    if (style === "sad" || style === "weep") ctx.rotate(-side * 0.23);
    if (style === "pout" || style === "focus") {
      ry = 7.7;
      ctx.rotate(side * 0.12);
    }
    if (style === "confused") {
      rx = side === 1 ? 6.5 : 9.3;
      ry = side === 1 ? 8.4 : 13;
    }
    ctx.scale(1, Math.max(0.1, blink));
    ellipse(0, 0, rx, ry, "#3d354a");
    ellipse(-rx * 0.29, -ry * 0.35, 2.6, 2.7, "#ffffff");
    ctx.restore();
  }
  function softMouth(style, t, y) {
    ctx.save();
    ctx.translate(0, y);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#463a4d";
    ctx.lineWidth = 2.8;
    if (style === "happy" || style === "laugh") {
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.quadraticCurveTo(0, 2, 11, -2);
      ctx.quadraticCurveTo(
        6,
        13 + (style === "laugh" ? Math.sin(t * 8) * 3 : 0),
        0,
        13,
      );
      ctx.quadraticCurveTo(-6, 13, -11, -2);
      ctx.fillStyle = "#584052";
      ctx.fill();
      ctx.save();
      ctx.clip();
      ellipse(0, 14, 7, 4, "#ed9bac");
      ctx.restore();
    } else if (["sad", "pout", "puff"].includes(style)) {
      ctx.beginPath();
      ctx.moveTo(-7, 3);
      ctx.quadraticCurveTo(0, -5, 7, 3);
      ctx.stroke();
    } else if (["surprise", "scared", "kiss"].includes(style)) {
      ellipse(0, 1, 4.5, 6, "#463a4d");
    } else {
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(0, 5, 6, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  function softBrows(y, style) {
    if (
      ![
        "angry",
        "sad",
        "weep",
        "focus",
        "confused",
        "pout",
        "shy",
        "wide",
      ].includes(style)
    )
      return;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 23, y - 19);
      ctx.scale(side, 1);
      ctx.strokeStyle = "#504256";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (style === "angry") {
        ctx.moveTo(-5, 4);
        ctx.lineTo(7, -3);
      } else if (["sad", "weep", "shy"].includes(style)) {
        ctx.moveTo(-5, -3);
        ctx.quadraticCurveTo(1, -2, 6, 3);
      } else {
        ctx.moveTo(-5, 0);
        ctx.quadraticCurveTo(0, -5, 6, 0);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  function softGlasses(y) {
    for (const side of [-1, 1])
      ellipse(side * 22, y, 19, 17, "rgba(238,245,255,.10)", "#554d68", 3);
    ctx.beginPath();
    ctx.moveTo(-3, y);
    ctx.quadraticCurveTo(0, y - 5, 3, y);
    ctx.strokeStyle = "#554d68";
    ctx.lineWidth = 3;
    ctx.stroke();
    line(
      [
        [-35, y - 8],
        [-29, y - 13],
      ],
      "#ffffffb0",
      1.3,
    );
    line(
      [
        [12, y - 8],
        [18, y - 13],
      ],
      "#ffffffb0",
      1.3,
    );
  }
  function softAccessories(type) {
    if (type === "headphones") {
      ctx.beginPath();
      ctx.arc(0, -38, 51, Math.PI, 0);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#4b4e77";
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#9ab1df";
      ctx.stroke();
      rounded(-63, -39, 18, 33, 7, "#718bbf", "#42466d", 2);
      rounded(45, -39, 18, 33, 7, "#718bbf", "#42466d", 2);
    }
    if (type === "hat") {
      ctx.save();
      ctx.rotate(-0.1);
      ctx.beginPath();
      ctx.moveTo(-44, -73);
      ctx.quadraticCurveTo(-20, -95, 4, -139);
      ctx.quadraticCurveTo(22, -131, 17, -113);
      ctx.lineTo(42, -72);
      ctx.closePath();
      ctx.fillStyle = "#65729b";
      ctx.fill();
      ctx.strokeStyle = "#454c72";
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ellipse(0, -72, 69, 10, "#52618e", "#424a70", 2);
      line(
        [
          [-33, -82],
          [32, -80],
        ],
        "#edc98c",
        3,
      );
      spark(3, -111, 9, "#f9dc93");
      ctx.restore();
    }
  }
  function softArms(color, t, gesture, back, type) {
    if (back || (gesture === "none" && type === "ripple")) return;
    const shade = blend(color, "#6f789d", 0.13),
      outline = blend(color, "#514c66", 0.8);
    for (const side of [-1, 1]) {
      let x = side * 47,
        y = 32,
        elbowX = side * 63,
        elbowY = 26;
      if (gesture === "none") {
        x = side * 62;
        y = 31;
        elbowX = side * 72;
      }
      if (gesture === "wave" && side === 1) {
        x = 76 + Math.sin(t * 6) * 6;
        y = -24 + Math.cos(t * 6) * 6;
        elbowX = 78;
        elbowY = 7;
      }
      if (["dance", "stretch", "celebrate"].includes(gesture)) {
        x = side * 75;
        y = gesture === "stretch" ? -35 : -7 + Math.sin(t * 5 + side) * 14;
        elbowX = side * 85;
        elbowY = y + 25;
      }
      if (gesture === "crawl") {
        const step = Math.sin(t * 10 + (side * Math.PI) / 2);
        x = side * (71 + step * 12);
        y = 64 - Math.max(0, step) * 22;
        elbowX = side * 73;
        elbowY = 42;
      }
      if (gesture === "facepalm" && side === 1) {
        x = 20;
        y = -25;
        elbowX = 58;
        elbowY = 8;
      }
      if (["shy", "hideface"].includes(gesture)) {
        const peek = smooth(Math.max(0, Math.sin(t * 1.8)));
        x = side * (gesture === "hideface" ? 20 + 18 * peek : 34 + 6 * peek);
        y = gesture === "hideface" ? -24 + 13 * peek : 5 - 12 * peek;
        elbowY = 19;
      }
      if (["pout", "cross"].includes(gesture)) {
        x = -side * 13;
        y = 30 + side * 4;
        elbowX = side * 55;
        elbowY = 43;
      }
      if (gesture === "hug") {
        x = side * 32;
        y = 38;
        elbowX = side * 64;
        elbowY = 47;
      }
      if (gesture === "clap") {
        x = side * (8 + 29 * Math.pow(Math.sin(t * 4.5), 2));
        y = 21;
        elbowX = side * 57;
        elbowY = 38;
      }
      if (gesture === "water") {
        const sip = pulse(t, 0.36);
        x = side === 1 ? 41 - 11 * sip : -35;
        y = side === 1 ? 38 - 23 * sip : 42;
      }
      if (gesture === "snack") {
        x = side === 1 ? 24 : 0;
        y = 25 - 13 * pulse(t, 0.5);
      }
      if (["book", "todo", "timer", "check"].includes(gesture)) {
        x = side * (gesture === "book" ? 43 : 30);
        y = 37 + Math.sin(t * 2 + side);
      }
      if (gesture === "notes") {
        x = side === 1 ? 13 + Math.sin(t * 8) * 12 : -34;
        y = side === 1 ? 44 + Math.sin(t * 7) * 3 : 44;
      }
      if (["weep", "wipe"].includes(gesture)) {
        const wipe = pulse(t, 0.58);
        x = side === 1 ? 40 - 15 * wipe : -30;
        y = side === 1 ? 28 - 47 * wipe : 35;
      }
      if (gesture === "slump") {
        x = side * 32;
        y = 46;
        elbowY = 50;
      }
      ctx.beginPath();
      ctx.moveTo(side * 48, 14);
      ctx.quadraticCurveTo(elbowX, elbowY, x, y);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = outline;
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.strokeStyle = shade;
      ctx.lineWidth = 11;
      ctx.stroke();
    }
  }
  function drawProps(p, t) {
    switch (p.prop) {
      case "book":
        book(t);
        break;
      case "notes":
        desk();
        book(t);
        pencil(t);
        break;
      case "desk":
        desk();
        break;
      case "water":
        glass(t);
        break;
      case "todo":
        checklist(t);
        break;
      case "timer":
        timer(t);
        break;
      case "snack":
        cookie(t);
        break;
      case "heart":
        heart(0, 39, 1.5, "#f16d96");
        break;
      case "check":
        ellipse(0, 37, 26, 26, "#69c99a", "#459b77", 1.3);
        line(
          [
            [-12, 36],
            [-3, 45],
            [13, 27],
          ],
          "#fff",
          5,
        );
        break;
      case "blanket":
        rounded(-64, 20, 128, 45, 20, "#92a1d7", "#7588c3", 1.4);
        for (let i = 0; i < 3; i++)
          line(
            [
              [-44 + i * 32, 25],
              [-44 + i * 32, 51],
            ],
            "#b9c5ec",
            2,
          );
        break;
    }
  }
  function drawSmooth(type, p, t, s, blink, gazeX, gazeY) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(s * p.sx * (1 - 0.59 * Math.sin(p.turn * Math.PI)), s * p.sy);
    ctx.globalAlpha = p.alpha;
    const outline = blend(p.color, "#454459", type === "ripple" ? 0.84 : 0.72);
    softAppendages(type, t, p.color, outline);
    const fill = ctx.createLinearGradient(-35, -90, 35, 77);
    fill.addColorStop(0, blend(p.color, "#ffffff", 0.3));
    fill.addColorStop(0.58, p.color);
    fill.addColorStop(1, blend(p.color, "#b2aecf", 0.3));
    if (type === "ripple") softHem(t, p);
    else softSilhouette(type, t, p);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const highlight = ctx.createLinearGradient(-63, -64, -11, -5);
    highlight.addColorStop(0, "rgba(255,255,255,.88)");
    highlight.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = highlight;
    ellipse(
      -41,
      -42,
      type === "ripple" ? 12 : 10,
      type === "ripple" ? 32 : 24,
      highlight,
    );
    ctx.restore();
    if (type === "ripple" || type === "boo") {
      const folds =
        type === "ripple"
          ? [
              [-47, 1.1],
              [-5, 2.4],
              [47, 3.5],
            ]
          : [
              [-44, 1.1],
              [0, 2.4],
              [44, 3.5],
            ];
      const baseline = type === "ripple" ? 52 : 49;
      for (const [x, phase] of folds) {
        ctx.beginPath();
        ctx.moveTo(x - 8, baseline + 3 * Math.sin(t * 2.9 + phase));
        ctx.quadraticCurveTo(
          x,
          baseline + 6 + 4 * Math.sin(t * 2.9 + phase),
          x + 9,
          baseline + 1 + 3 * Math.sin(t * 2.9 + phase),
        );
        ctx.strokeStyle = blend(p.color, "#a7a3c1", 0.54);
        ctx.lineWidth = 1.5;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }
    if (type === "patch") {
      const x = 54 + Math.sin(t * 2.2) * 4,
        y = -88 + Math.cos(t * 1.6) * 4;
      ellipse(
        x,
        y,
        10,
        10,
        shapeGradient(p.color, x - 4, y - 5, 24),
        outline,
        2.4,
      );
      ellipse(x - 3, y - 3, 3, 3, blend(p.color, "#ffffff", 0.68));
    }
    if (type === "spirit" && !p.back) {
      spark(43, -44, 10, blend(p.color, "#fff9dd", 0.75));
      spark(53, -30, 4, "#fff7da");
    }
    if (type === "alien" && !p.back) {
      const freckle = blend(p.color, "#47784f", 0.43);
      for (const [x, y] of [
        [43, 13],
        [49, 7],
        [51, 19],
      ])
        ellipse(x, y, 2.3, 2.3, freckle);
    }
    if (type === "pika" && p.back) {
      const stripe = blend(p.color, "#956f4b", 0.6);
      rounded(-32, -8, 64, 9, 5, stripe);
      rounded(-23, 12, 46, 8, 4, stripe);
    }
    if (p.accessory) softAccessories(p.accessory);
    const faceX = p.faceDx + p.headLean * 0.42,
      y =
        (type === "pika"
          ? -25
          : type === "patch" || type === "jelly" || type === "alien"
            ? -17
            : -24) +
        p.faceDy +
        p.headDrop * 0.45;
    if (!p.back) {
      ctx.save();
      ctx.translate(faceX, 0);
      const blush = Math.max(
        p.blush,
        ["hug", "kiss", "laugh", "pet", "wave", "cry"].includes(clip)
          ? 0.84
          : 0,
      );
      ctx.globalAlpha = p.alpha * (type === "pika" ? 0.95 : blush);
      const cheekColor =
        type === "pika"
          ? clip === "spark"
            ? "#ff9b57"
            : "#f27868"
          : "#ed9cbb";
      ellipse(
        -42,
        y + 17,
        type === "pika" ? 11 : 12,
        type === "pika" ? 9 : 6,
        cheekColor,
      );
      ellipse(
        42,
        y + 17,
        type === "pika" ? 11 : 12,
        type === "pika" ? 9 : 6,
        cheekColor,
      );
      ctx.globalAlpha = p.alpha;
      if (p.mask) mask(y);
      else {
        softEye(-24, y, p.face, -1, blink, gazeX, gazeY);
        softEye(24, y, p.face, 1, blink, gazeX, gazeY);
        softBrows(y, p.face);
        softMouth(p.mouth, t, y + 20);
      }
      if (p.glass) softGlasses(y);
      ctx.restore();
      if (p.fx === "tear" || p.fx === "cry")
        tears(y, faceX, t, p.fx === "cry", clip === "wipe");
    }
    drawProps(p, t);
    softArms(p.color, t, p.gesture, p.back, type);
    ctx.restore();
  }
  let dragOffsetX = 0,
    dragOffsetY = 0;
  function draw(ms) {
    if (!W || !H) {
      scheduleFrame();
      return;
    }
    if (!active) return;
    if (desktop && ms - last < 1000 / (clip === "idle" ? 24 : 40)) {
      scheduleFrame();
      return;
    }
    const dt = Math.min(0.05, (ms - last) / 1000 || 0.016);
    last = ms;
    const t = Math.max(0, (ms - start) / 1000);
    const type = characterType();
    const smoothCharacter = isSmooth();
    const s = thumbnail
      ? Math.min(
          W / (type === "pika" ? 250 : 175),
          H / (["pika", "spirit", "alien"].includes(type) ? 250 : 180),
        )
      : desktop
        ? size
        : clamp(Math.min(W / 420, H / 365), 0.67, 1.08) * size;
    const p = pose(t);
    if (thumbnail) {
      p.x = W / 2;
      p.y = H * 0.59;
      p.rot = 0;
    }
    if (
      desktop &&
      current().category !== "movement" &&
      !["sulk", "nap", "goodnight", "welcome"].includes(clip)
    ) {
      const offset = Math.max(110, 138 * s);
      const defaultX =
        position === "bottom-left"
          ? offset
          : position === "center"
            ? W / 2
            : W - offset;
      const defaultY =
        position === "center" ? H * 0.6 : H - Math.max(110, 119 * s);
      const xPadding = Math.min(W / 2, Math.max(110, 139 * s));
      const topPadding = Math.min(H / 2, Math.max(118, 170 * s));
      const bottomPadding = Math.min(H / 2, Math.max(80, 95 * s));
      const anchorX = sceneAnchor
        ? clamp(sceneAnchor.x, xPadding, W - xPadding)
        : defaultX;
      const anchorY = sceneAnchor
        ? clamp(sceneAnchor.y, topPadding, H - bottomPadding)
        : defaultY;
      p.x += anchorX - W * 0.5;
      p.y += anchorY - H * 0.65;
    }
    p.alpha *= opacity;
    if (previousPose && t < 0.44 && current().category !== "movement") {
      const mix = smooth(t / 0.44);
      for (const k of [
        "x",
        "y",
        "sx",
        "sy",
        "rot",
        "headLean",
        "headDrop",
        "faceDx",
        "faceDy",
        "blush",
      ])
        p[k] = lerp(previousPose[k], p[k], mix);
    }
    dragOffsetX = lerp(
      dragOffsetX,
      drag ? tugX * 0.65 : 0,
      1 - Math.exp(-dt * (drag ? 13 : 8)),
    );
    dragOffsetY = lerp(
      dragOffsetY,
      drag ? tugY * 0.6 : 0,
      1 - Math.exp(-dt * (drag ? 13 : 8)),
    );
    p.x += dragOffsetX;
    p.y += dragOffsetY;
    p.sx += Math.abs(dragOffsetX) * 0.002;
    p.sy += Math.abs(dragOffsetY) * 0.003;
    p.rot += dragOffsetX * 0.002;
    if (clip === "follow") {
      posX = lerp(posX, p.x, 1 - Math.exp(-dt * 6));
      posY = lerp(posY, p.y, 1 - Math.exp(-dt * 6));
      p.x = posX;
      p.y = posY;
    } else {
      posX = p.x;
      posY = p.y;
    }
    lastPose = { ...p };
    const halfWidth = type === "pika" ? 125 : 88;
    const topExtent =
      type === "pika" || p.accessory ? 155 : type === "alien" ? 132 : 105;
    onFrame?.({
      x: p.x,
      y: p.y,
      scale: s,
      clip,
      width: W,
      height: H,
      hitbox: {
        x: p.x - halfWidth * s * Math.max(1, p.sx),
        y: p.y - topExtent * s * Math.max(1, p.sy),
        width: halfWidth * 2 * s * Math.max(1, p.sx),
        height:
          (topExtent + (type === "spirit" ? 108 : 75)) * s * Math.max(1, p.sy),
      },
    });
    if (ms >= nextBlink) {
      blinkStart = ms;
      nextBlink = ms + 2200 + Math.random() * 3000;
    }
    const blink =
      ms - blinkStart < 145
        ? 1 - Math.sin(((ms - blinkStart) / 145) * Math.PI) * 0.95
        : 1;
    ctx = stageContext;
    ctx.setTransform(D, 0, 0, D, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = smoothCharacter;
    if (p.shadow) {
      const floor = Math.min(H - 14, H * 0.65 + 66 * s);
      const lift = Math.max(0, floor - (p.y + 64 * s * p.sy));
      shadow(
        p.x,
        floor,
        s * p.sx * (1 - clamp(lift / 190, 0, 0.25)),
        0.16 - clamp(lift / 600, 0, 0.08),
      );
    }
    if (p.web) {
      const anchor = clip === "swing" ? W * 0.5 : p.x,
        tipY = p.y - 70 * s;
      if (tipY > 0) {
        ctx.beginPath();
        ctx.moveTo(anchor, 0);
        ctx.quadraticCurveTo((anchor + p.x) / 2 + 8, tipY * 0.43, p.x, tipY);
        ctx.strokeStyle = "rgba(146,153,170,.72)";
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.strokeStyle = "rgba(249,249,255,.35)";
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
    if (p.canopy) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s, s);
      ctx.globalAlpha = p.canopy;
      const top = type === "pika" ? -155 : type === "alien" ? -132 : -110;
      const colors = ["#f3b6a1", "#e4d5f8", "#9bcbd0"];
      ctx.beginPath();
      ctx.moveTo(-82, top - 5);
      ctx.bezierCurveTo(-70, top - 73, 70, top - 73, 82, top - 5);
      ctx.quadraticCurveTo(54, top - 19, 27, top - 5);
      ctx.quadraticCurveTo(0, top - 19, -27, top - 5);
      ctx.quadraticCurveTo(-54, top - 19, -82, top - 5);
      ctx.closePath();
      ctx.fillStyle = colors[0];
      ctx.fill();
      ctx.strokeStyle = "#625d79";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = colors[1];
      ctx.fillRect(-23, top - 70, 46, 76);
      ctx.fillStyle = colors[2];
      ctx.fillRect(27, top - 70, 62, 76);
      ctx.restore();
      for (const x of [-79, -27, 27, 79])
        line(
          [
            [x, top - 5],
            [x * 0.36, -40],
          ],
          "#a9a5bb",
          1.7,
        );
      ctx.restore();
    }
    if (smoothCharacter) {
      let gx = pointer.active
          ? clamp((pointer.x - p.x) * 0.025, -4, 4)
          : Math.sin(t * 0.7) * 0.6,
        gy = pointer.active ? clamp((pointer.y - p.y) * 0.022, -4, 4) : 0;
      if (clip === "thinking") {
        gx = -4;
        gy = -5;
      }
      if (["shy", "hideface", "pout"].includes(clip)) gx = -4;
      if (["study", "focus", "notes"].includes(clip)) {
        gx = 3 * Math.sin(t * 1.7);
        gy = 3.5;
      }
      drawSmooth(type, p, t, s, blink, gx, gy);
      effects(p, t, s);
      scheduleFrame();
      return;
    }
    ctx = spriteContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 84, 84);
    ctx.setTransform(1 / cell, 0, 0, 1 / cell, 42, 42);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    const color = p.color;
    if (type === "alien") antenna(t, color);
    if (type === "pika") pikaDetails(t, color, p.back);
    body(type, t, color, p.back, p);
    if (p.accessory === "headphones") headphones();
    if (p.accessory === "hat") celestialHat();
    const faceX = p.faceDx + p.headLean * 0.42;
    const y =
      (type === "pika"
        ? -26
        : type === "spirit"
          ? -23
          : type === "boo"
            ? -25
            : -19) +
      p.faceDy +
      p.headDrop * 0.48;
    let gx = pointer.active
        ? clamp((pointer.x - p.x) * 0.025, -4, 4)
        : Math.sin(t * 0.7) * 0.6,
      gy = pointer.active ? clamp((pointer.y - p.y) * 0.022, -4, 4) : 0;
    if (clip === "thinking") {
      gx = -4;
      gy = -5;
    }
    if (clip === "pout" || clip === "shy" || clip === "hideface") gx = -4;
    if (["focus", "study", "notes"].includes(clip)) {
      gx = 3 * Math.sin(t * 1.7);
      gy = 3.5;
    }
    if (!p.back) {
      ctx.save();
      ctx.translate(faceX, 0);
      if (type === "pika") {
        if (clip === "spark") {
          ctx.shadowColor = "#fff37d";
          ctx.shadowBlur = 14 + Math.sin(t * 13) * 6;
        }
        ellipse(-44, y + 15, 11, 8, clip === "spark" ? "#ff9a54" : "#f26460");
        ellipse(44, y + 15, 11, 8, clip === "spark" ? "#ff9a54" : "#f26460");
        ctx.shadowBlur = 0;
      } else {
        const blush = Math.max(
          p.blush,
          ["hug", "kiss", "laugh", "pet", "wave", "cry"].includes(clip)
            ? 0.8
            : 0,
        );
        for (const side of [-1, 1]) {
          ctx.globalAlpha = blush;
          pix(
            Math.round((side * (40 + p.puffed * 2)) / cell) - 1,
            Math.round((y + 15) / cell),
            "#db8e93",
            3,
            2,
          );
          ctx.globalAlpha = 1;
        }
      }
      if (p.mask) mask(y);
      else {
        eye(-22, y, p.face, -1, blink, gx, gy);
        eye(22, y, p.face, 1, blink, gx, gy);
        brows(y, p.face, 0);
        mouth(p.mouth, t, y + 17);
      }
      if (p.glass) glasses(y);
      ctx.restore();
      if (p.fx === "tear" || p.fx === "cry")
        tears(y, faceX, t, p.fx === "cry", clip === "wipe");
    }
    drawProps(p, t);
    arms(color, t, p.gesture, p.back, type);
    ctx = stageContext;
    ctx.save();
    ctx.translate(Math.round(p.x * D) / D, Math.round(p.y * D) / D);
    ctx.rotate(p.rot);
    ctx.scale(s * p.sx * (1 - 0.59 * Math.sin(p.turn * Math.PI)), s * p.sy);
    ctx.globalAlpha = p.alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spriteCanvas, -42 * cell, -42 * cell, 84 * cell, 84 * cell);
    ctx.restore();
    effects(p, t, s);
    scheduleFrame();
  }

  function resize() {
    const bounds = cv.getBoundingClientRect();
    W = bounds.width;
    H = bounds.height;
    D = thumbnail
      ? 1
      : isSmooth()
        ? Math.min(window.devicePixelRatio || 1, 2)
        : 0.2;
    cv.width = Math.max(1, Math.round(W * D));
    cv.height = Math.max(1, Math.round(H * D));
    stageContext.imageSmoothingEnabled = isSmooth();
    cv.style.imageRendering = isSmooth() ? "auto" : "pixelated";
    posX = W / 2;
    posY = H * 0.63;
    if (thumbnail) {
      last = 0;
      scheduleFrame();
    }
  }
  function scheduleFrame() {
    if (active && !frameId && (!thumbnail || last === 0)) {
      frameId = requestAnimationFrame((ms) => {
        frameId = 0;
        draw(ms);
      });
    }
  }
  function play(id) {
    if (!all.some((animation) => animation.id === id)) return;
    previousPose = lastPose;
    clip = id;
    sceneSeed = Math.random();
    start = performance.now();
    drag = null;
    tugX = tugY = 0;
    if (thumbnail) {
      last = 0;
      scheduleFrame();
    }
  }
  function configure(next = {}) {
    const old = character;
    if (characters[next.character]) character = next.character;
    if (typeof next.color === "string" && /^#[0-9a-f]{6}$/i.test(next.color))
      colors[character] = next.color;
    if (typeof next.size === "number") size = clamp(next.size, 0.4, 1.8);
    if (typeof next.opacity === "number")
      opacity = clamp(next.opacity, 0.25, 1);
    if (next.position) position = next.position;
    if (old !== character) {
      previousPose = null;
      start = performance.now();
      resize();
    }
    if (thumbnail) {
      last = 0;
      scheduleFrame();
    }
  }
  function updatePointer(x, y, isActive = true) {
    pointer = { x, y, active: isActive };
  }
  function locate(event) {
    const bounds = cv.getBoundingClientRect();
    updatePointer(event.clientX - bounds.left, event.clientY - bounds.top);
  }
  function onMove(event) {
    locate(event);
    if (drag) {
      tugX = clamp(pointer.x - drag.x, -110, 110);
      tugY = clamp(pointer.y - drag.y, -80, 80);
    }
  }
  function onDown(event) {
    locate(event);
    drag = { x: pointer.x, y: pointer.y };
    cv.setPointerCapture(event.pointerId);
  }
  function onUp(event) {
    locate(event);
    const tapped =
      drag && Math.hypot(pointer.x - drag.x, pointer.y - drag.y) < 13;
    drag = null;
    tugX = tugY = 0;
    if (tapped) {
      if (options.onPet) options.onPet();
      else play("pet");
    }
  }
  function onCancel() {
    drag = null;
    tugX = tugY = 0;
  }
  function onLeave() {
    if (!drag) pointer.active = false;
  }
  const listeners = [
    ["pointermove", onMove],
    ["pointerdown", onDown],
    ["pointerup", onUp],
    ["pointercancel", onCancel],
    ["pointerleave", onLeave],
  ];
  if (!thumbnail)
    listeners.forEach(([name, handler]) => cv.addEventListener(name, handler));
  const observer = new ResizeObserver(resize);
  observer.observe(cv);
  resize();
  scheduleFrame();
  return {
    play,
    configure,
    updatePointer,
    setSceneAnchor(point) {
      sceneAnchor =
        point && Number.isFinite(point.x) && Number.isFinite(point.y)
          ? { x: point.x, y: point.y }
          : null;
    },
    pause() {
      active = false;
      cancelAnimationFrame(frameId);
      frameId = 0;
    },
    resume() {
      if (!active) {
        active = true;
        last = 0;
        scheduleFrame();
      }
    },
    destroy() {
      active = false;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      listeners.forEach(([name, handler]) =>
        cv.removeEventListener(name, handler),
      );
    },
  };
}
