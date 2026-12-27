"use strict";

globalThis.SentinelScene = (() => {
  const { world, enemies } = globalThis.SentinelData;
  const { width, height, wall, ground } = world;

  function polygon(ctx, points, fill) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function path(ctx, points, color, size = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke();
  }

  function circle(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function randomSource(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function landscape() {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, "#29424f");
    sky.addColorStop(0.52, "#5c7781");
    sky.addColorStop(1, "#a4bac0");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const moon = ctx.createRadialGradient(1026, 105, 23, 1026, 105, 117);
    moon.addColorStop(0, "#cfedf1a6");
    moon.addColorStop(0.43, "#d2edf238");
    moon.addColorStop(1, "#d2edf200");
    ctx.fillStyle = moon;
    ctx.fillRect(900, 0, 253, 230);
    circle(ctx, 1026, 105, 38, "#d0e7e94a");
    circle(ctx, 1026, 105, 35, "#d8ecec55");

    const ridge = [[-20, 278], [85, 204], [158, 249], [251, 150], [276, 163], [307, 135], [361, 153], [427, 120],
      [455, 134], [519, 211], [568, 171], [603, 188], [677, 244], [754, 177], [808, 203], [874, 160], [927, 182],
      [970, 155], [1078, 226], [1139, 185], [1171, 202], [1290, 155], [1290, 401], [-20, 401]];
    polygon(ctx, ridge, "#78929b");
    polygon(ctx, [[252, 150], [276, 163], [307, 135], [361, 153], [427, 120], [455, 134], [519, 211], [472, 183],
      [452, 188], [422, 151], [404, 177], [362, 174], [354, 205], [320, 168], [279, 196]], "#acc0c6a9");
    polygon(ctx, [[752, 181], [808, 203], [874, 160], [927, 182], [970, 155], [1078, 226], [999, 195],
      [956, 184], [952, 207], [873, 178], [843, 217], [807, 215]], "#a7bac184");
    polygon(ctx, [[-20, 327], [118, 275], [216, 288], [303, 245], [405, 291], [508, 256], [596, 281],
      [685, 236], [735, 253], [837, 229], [903, 273], [1018, 241], [1138, 295], [1290, 256], [1290, 412], [-20, 412]], "#546d78");
    polygon(ctx, [[-20, 364], [125, 332], [220, 349], [339, 312], [467, 347], [635, 308], [738, 317], [853, 300],
      [994, 335], [1114, 308], [1290, 350], [1290, 415], [-20, 415]], "#607d87");
    const rand = randomSource(4379);
    for (let i = 0; i < 138; i++) {
      const x = rand() * width;
      const y = 332 + rand() * 48;
      const h = 3 + rand() * 26;
      const color = y > 350 ? "#3e5a65" : "#4e6770";
      polygon(ctx, [[x - h * 0.24, y], [x, y - h], [x + h * 0.25, y]], color);
      if (h > 19) polygon(ctx, [[x - h * 0.32, y - 5], [x, y - h * 0.7], [x + h * 0.3, y - 5]], color);
    }

    const ruins = [[846, 350, 44, 27], [893, 348, 28, 45], [923, 353, 48, 23], [975, 351, 53, 32], [1029, 354, 29, 47], [1059, 352, 32, 24]];
    for (const [x, y, w, h] of ruins) {
      polygon(ctx, [[x, y], [x, y - h], [x + w * .3, y - h - 4], [x + w * .55, y - h + 1], [x + w, y - h - 3], [x + w, y]], "#405861");
      path(ctx, [[x, y - h], [x + w * .3, y - h - 4], [x + w * .55, y - h + 1], [x + w, y - h - 3]], "#91a7ad65", 2);
      ctx.fillStyle = "#263b45";
      for (let column = 6; column < w - 3; column += 10) ctx.fillRect(column + x, y - h + 7, 4, 7);
    }
    const fog = ctx.createLinearGradient(0, 304, 0, 398);
    fog.addColorStop(0, "#b3c9ce00");
    fog.addColorStop(.68, "#b3c9ce70");
    fog.addColorStop(1, "#b3c9ce4f");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 304, width, 97);
    polygon(ctx, [[0, 409], [92, 394], [320, 394], [472, 380], [581, 386], [767, 374], [942, 384],
      [1116, 372], [1280, 382], [1280, 480], [0, 480]], "#7d9ca5");
    polygon(ctx, [[0, 433], [180, 407], [293, 408], [432, 392], [602, 396], [747, 385], [976, 394],
      [1139, 389], [1280, 392], [1280, 480], [0, 480]], "#5e7d89");
    polygon(ctx, [[0, 444], [245, 456], [480, 430], [640, 423], [819, 428], [1072, 410], [1280, 410], [1280, 480], [0, 480]], "#4b6875");
    for (let i = 0; i < 125; i++) {
      const x = rand() * width;
      const y = 383 + rand() * 97;
      const w = 3 + rand() * 47;
      path(ctx, [[x, y], [x + w, y + rand() * 2 - 1]], i % 3 ? "#a6c2c439" : "#2e4b586b", 0.9);
    }
    polygon(ctx, [[0, 461], [53, 437], [88, 444], [137, 452], [157, 442], [214, 456], [277, 470], [379, 455],
      [446, 467], [543, 462], [624, 478], [1280, 471], [1280, 480], [0, 480]], "#233b48");
    return canvas;
  }

  return class SentinelScene {
    constructor(canvas, game) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.game = game;
      this.background = landscape();
      this.reduced = Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      this.snow = [];
      this.fx = [];
      this.tracer = null;
      this.trails = [];
      this.blasts = [];
      this.throws = [];
      this.flareFlash = 0;
      this.aim = 0;
      this.shotIndex = 0;
      this.clock = 0;
      const rand = randomSource(3589);
      for (let i = 0; i < 102; i++) this.snow.push({ x: rand() * width, y: rand() * height, size: 0.6 + rand() * 1.65, speed: 10 + rand() * 55, alpha: 0.13 + rand() * 0.5 });
      this.resize();
      if (globalThis.ResizeObserver) new ResizeObserver(() => this.resize()).observe(canvas);
      else globalThis.addEventListener("resize", () => this.resize());
    }

    resize() {
      const box = this.canvas.getBoundingClientRect();
      const pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1);
      this.canvas.width = Math.max(1, Math.round(box.width * pixelRatio));
      this.canvas.height = Math.max(1, Math.round(box.height * pixelRatio));
      this.viewWidth = box.width <= 640 ? Math.min(width, Math.max(830, height * box.width / Math.max(1, box.height))) : width;
      this.viewLeft = (width - this.viewWidth) * .22;
    }

    targetAt(clientX, clientY, touch = false) {
      const box = this.canvas.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return null;
      const worldPerX = this.viewWidth / box.width;
      const worldPerY = height / box.height;
      const x = this.viewLeft + (clientX - box.left) * worldPerX;
      const y = (clientY - box.top) * worldPerY;
      const radius = touch ? 19 * worldPerX : Math.max(24, 13 * worldPerX);
      const yPadding = (touch ? 12 : 5) * worldPerY;
      const hits = this.game.enemies.filter(enemy => this.game.canTarget(enemy, true)).map(enemy => ({ enemy, ...this.game.enemyPosition(enemy) }));
      const bodyHeight = hit => 47 * (enemies[hit.enemy.kind].mass || 1);
      const distance = hit => Math.hypot((hit.x - x) / worldPerX, (hit.y - bodyHeight(hit) * .5 - y) / worldPerY);
      return hits.filter(hit => Math.abs(hit.x - x) <= radius && y >= hit.y - bodyHeight(hit) - yPadding && y <= hit.y + yPadding)
        .sort((a, b) => distance(a) - distance(b))[0]?.enemy;
    }

    reset() {
      this.fx = [];
      this.tracer = null;
      this.trails = [];
      this.blasts = [];
      this.throws = [];
      this.flareFlash = 0;
      this.aim = 0;
      this.shotIndex = 0;
    }

    gunShape(level) {
      if (level >= 9) return { tier: 4, barrel: 57, width: 7 };
      if (level >= 6) return { tier: 3, barrel: 54, width: 7 };
      if (level >= 3) return { tier: 2, barrel: 46, width: 5 };
      if (level >= 1) return { tier: 1, barrel: 41, width: 4 };
      return { tier: 0, barrel: 36, width: 3 };
    }

    handle(type, detail) {
      if (type === "shot") {
        const x = this.game.defenderX;
        const y = this.game.wallTop - 43;
        const { tier, barrel } = this.gunShape(detail.level);
        const angle = Math.atan2(detail.point.y - 24 - y, Math.max(12, detail.point.x - x));
        this.aim = Math.max(-.34, Math.min(.55, angle));
        this.shotIndex++;
        const bore = tier >= 2 ? this.shotIndex % 2 ? -4 : 4 : 0;
        const from = { x: x + Math.cos(this.aim) * barrel - Math.sin(this.aim) * bore,
          y: y + Math.sin(this.aim) * barrel + Math.cos(this.aim) * bore };
        this.tracer = { time: tier === 0 ? .115 : .09, bore, hot: detail.hot, rounds: detail.points.length };
        for (const [index, point] of detail.points.entries()) {
          this.trails.push({ from: { x: from.x, y: from.y + index * 3 - 1 }, point, tier, hot: detail.hot,
            time: index === 0 ? .105 : .075, secondary: index > 0 });
        }
        if (!this.reduced) this.fx.push({ x: x - 5, y: y - 6, dx: -42 - Math.random() * 32, dy: -74, life: .51, color: "#e9b569", size: 2, casing: true });
      }
      if (type === "reveal") this.flareFlash = .48;
      const { position } = detail;
      if (!position) return;
      if (type === "throw") {
        this.throws.push({ from: { x: this.game.defenderX + 10, y: this.game.wallTop - 43 }, position, flight: detail.flight, age: 0 });
        return;
      }
      if (type === "enemy-damage") {
        this.fx.push({ ...position, y: position.y - 71, dx: 4, dy: -25, life: .69, text: `−${detail.amount}`,
          color: detail.blast ? "#ffd49a" : "#e4f3f5", fontSize: detail.blast ? 17 : 13 });
      }
      if (type === "cannon") {
        const from = { x: this.game.defenderX + 36, y: this.game.wallTop - 34 };
        this.trails.push({ from, point: position, tier: 4, hot: true, cannon: true, time: .16 });
        this.blasts.push({ x: position.x, y: position.y - 20, radius: detail.radius, time: .5 });
      }
      if (type === "grenade") this.blasts.push({ x: position.x, y: position.y - 12, radius: detail.radius, time: .5, grenade: true });
      const colors = { hit: "#d0ebeb", armor: "#e4fafe", kill: "#c2e9ee", explode: "#ffab62", "wall-hit": "#afbec1", "wall-drop": "#d2d7cd", cannon: "#ffba6d", grenade: "#ffb96a" };
      const sizes = { hit: 3, armor: detail.broken ? 16 : 6, kill: detail.kind === "horde" ? 9 : 15, explode: 22, "wall-hit": 10, "wall-drop": 29, cannon: 32, grenade: 35 };
      const color = colors[type];
      if (!color) return;
      if (!this.reduced) {
        for (let i = 0; i < sizes[type]; i++) {
          const dx = (Math.random() - 0.44) * 152;
          const dy = -Math.random() * 98;
          const ice = (type === "kill" || type === "wall-drop" || type === "wall-hit" || type === "cannon" || type === "grenade") && i % 3 === 0;
          this.fx.push({ ...position, y: position.y - 21, dx, dy, life: 0.22 + Math.random() * 0.35,
            color: ice ? "#789ca7" : color, size: 1 + Math.random() * (ice ? 5 : 3), ice });
        }
      }
      if (type === "kill") this.fx.push({ ...position, y: position.y - 40, dx: 9 + Math.random() * 13, dy: -27, life: 0.64, text: `+${detail.coins}`, color: "#ffd19b" });
      if (type === "wall-drop") this.fx.push({ x: wall - 30, y: this.game.wallTop + 29, dx: -10, dy: -24, life: 1.05, text: `Lv.${detail.before} → ${detail.level}`, color: "#ffc28c" });
    }

    drawWall(ctx) {
      const top = this.game.wallTop;
      const left = 238 - this.game.wallSpan;
      const bottom = 443;
      const right = wall;
      polygon(ctx, [[left - 113, 398], [left - 113, 343], [left - 67, 315], [left - 19, 315], [left, 336],
        [left + 23, 363], [left + 18, 445], [left - 113, 436]], "#253a45");
      polygon(ctx, [[left - 117, 344], [left - 70, 311], [left - 19, 311], [left, 336], [left - 18, 335],
        [left - 36, 321], [left - 67, 321], [left - 115, 348]], "#99b3bd");
      const stone = ctx.createLinearGradient(left, top, right, bottom);
      stone.addColorStop(0, "#4a6571");
      stone.addColorStop(1, "#253b47");
      polygon(ctx, [[left, top], [right, top], [right, bottom - 15], [right - 20, bottom + 7], [left, bottom], [left - 17, bottom - 11]], stone);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, right - left, bottom - top);
      ctx.clip();
      for (let row = 1; top + row * 22 < bottom; row++) {
        const y = top + row * 22;
        path(ctx, [[left, y], [right, y - 2]], "#172b3677", 1.5);
        path(ctx, [[left, y + 2], [right, y]], "#8aa5ae33");
        for (let x = left + 9 + (row % 2) * 19; x < right; x += 38) path(ctx, [[x, y - 21], [x - 2, y]], "#203743aa");
      }
      ctx.restore();
      polygon(ctx, [[right, top], [right + 12, top + 8], [right + 9, bottom - 21], [right - 20, bottom + 7], [right, bottom - 17]], "#182e3b");
      for (const x of [left + 5, left + 32, right - 29]) {
        ctx.fillStyle = "#304a56";
        ctx.fillRect(x, top - 13, 17, 15);
        path(ctx, [[x, top - 14], [x + 17, top - 14]], "#bfd4db", 3);
      }
      path(ctx, [[left - 3, top], [right + 2, top]], "#a7c3cd", 3);
      const integrity = this.game.wall / this.game.wallMax;
      const thickness = this.game.levels.thickness;
      if (thickness) {
        const beamCount = Math.min(7, thickness);
        for (let beam = 0; beam < beamCount; beam++) {
          const x = right - 16 - beam * 10;
          path(ctx, [[x, top + 4], [x, bottom - 16]], beam === 0 ? "#9ba88f78" : "#8ca9ac46", beam === 0 ? 2 : 1);
          path(ctx, [[x - 3, top + 15], [x + 2, top + 15]], "#b0c2ae88", 1.5);
        }
      }
      if (integrity < .85 || this.game.wallAttackers > 0) path(ctx, [[right - 44, top + 41], [right - 30, top + 55], [right - 37, top + 74], [right - 23, top + 89], [right - 16, top + 108]], "#15232c", 2);
      if (integrity < .48) path(ctx, [[right - 32, top + 56], [right - 63, top + 66], [right - 75, top + 81], [right - 100, top + 87]], "#131f28", 2.5);
      if (this.game.broken) polygon(ctx, [[right - 52, bottom - 19], [right - 43, bottom - 69], [right - 27, bottom - 87],
        [right + 11, bottom - 76], [right + 17, bottom - 23], [right - 8, bottom - 10]], "#12252e");

      const x = left + 15;
      const y = top + 46;
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 48);
      glow.addColorStop(0, "#ffac4baa");
      glow.addColorStop(1, "#ffac4b00");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 48, y - 48, 96, 96);
      ctx.fillStyle = "#18262d";
      ctx.fillRect(x - 6, y - 10, 12, 21);
      ctx.fillStyle = "#ffbb6c";
      ctx.fillRect(x - 3, y - 7, 6, 14);
      path(ctx, [[x - 6, y], [x + 6, y]], "#384534", 1);
    }

    drawPlayer(ctx) {
      const x = this.game.defenderX - 6;
      const y = this.game.wallTop;
      ctx.save();
      ctx.translate(x, y);
      polygon(ctx, [[-18, -44], [-8, -49], [3, -45], [11, -32], [10, -13], [-1, -8], [-17, -15], [-21, -32]], "#20313c");
      path(ctx, [[-12, -20], [-13, -2], [-20, -1]], "#16232b", 7);
      path(ctx, [[2, -18], [6, -2], [13, -1]], "#16232b", 7);
      const bob = this.reduced ? 0 : Math.sin(this.clock * 3) * .8;
      circle(ctx, -5, -53 + bob, 10, "#263b46");
      path(ctx, [[-12, -60 + bob], [-5, -63 + bob], [3, -58 + bob]], "#92acb2", 2);
      path(ctx, [[2, -52], [8, -51]], "#ffbd77", 2.2);
      path(ctx, [[-14, -42], [-18, -35], [-14, -25]], "#668492", 3);
      const { tier, barrel, width: boreWidth } = this.gunShape(this.game.levels.gun);
      path(ctx, [[-6, -39], [8, -34], [20, -42 + this.aim * 14]], "#182932", 7);
      ctx.translate(6, -43);
      ctx.rotate(this.aim);
      const kick = this.tracer ? 2 : 0;
      ctx.translate(-kick, 0);
      polygon(ctx, [[-12, -3], [-2, -4], [4, 0], [-4, 4], [-12, 4]], tier === 0 ? "#835c43" : "#142630");
      polygon(ctx, [[-2, -5 - tier], [22 + tier * 3, -5 - tier], [30 + tier * 2, -2], [25, 4 + tier], [0, 4 + tier]], "#182a34");
      path(ctx, [[1, -5 - tier], [20 + tier * 3, -5 - tier]], "#879e9c", 1.25);
      polygon(ctx, [[8, 3], [15 + tier, 3], [17 + tier, 12], [12, 12]], tier > 0 ? "#556875" : "#354953");
      if (tier < 2) {
        path(ctx, [[20, 0], [barrel, 0]], "#1c303b", boreWidth);
        path(ctx, [[24, -2], [barrel - 3, -2]], "#8babae", 1.2);
        path(ctx, [[barrel - 4, 0], [barrel, 0]], "#151f25", boreWidth + 2);
        if (tier === 1) path(ctx, [[9, -8], [17, -8]], "#e1ba7d", 2);
      } else {
        for (const bore of tier >= 3 ? [-6, 0, 6] : [-4, 4]) {
          path(ctx, [[21, bore], [barrel, bore]], "#1b2b35", boreWidth);
          path(ctx, [[24, bore - 1], [barrel - 2, bore - 1]], "#88a4a8", 1.1);
          path(ctx, [[barrel - 4, bore], [barrel, bore]], "#101e27", boreWidth + 1);
        }
        path(ctx, [[31, -8], [31, 8]], "#667f88", 4);
        path(ctx, [[barrel - 11, -7], [barrel - 11, 7]], "#546d78", 3);
        if (tier >= 3) polygon(ctx, [[3, 5], [16, 5], [22, 16], [11, 20], [2, 15]], "#393d36");
        path(ctx, [[6, -5], [19, -5]], "#f6b16b", 2);
        if (tier === 4) {
          polygon(ctx, [[17, 7], [33, 7], [39, 11], [39, 16], [17, 16]], "#26343b");
          path(ctx, [[32, 12], [53, 12]], "#14232d", 8);
          path(ctx, [[31, 8], [51, 8]], "#94a299", 1.35);
          path(ctx, [[49, 12], [55, 12]], "#8c6f4f", 9);
        }
      }
      if (this.tracer) {
        const b = this.tracer.bore;
        const size = 10 + tier * 3 + (this.tracer.hot ? 5 : 0);
        const x = barrel + 2;
        polygon(ctx, [[x, b], [x + size, b - 9], [x + size * .72, b - 3],
          [x + size * 2.45, b], [x + size * .79, b + 3], [x + size, b + 8]], "#ffb365");
        if (this.tracer.rounds > 1) polygon(ctx, [[x, b + 4], [x + size * 1.7, b + 2], [x + size * 1.1, b + 10]], "#ffdf9a");
        path(ctx, [[x + 2, b], [x + size * 1.5, b]], "#fff1c1", 2 + tier * .38);
      }
      ctx.restore();
    }

    drawEnemy(ctx, enemy) {
      const point = this.game.enemyPosition(enemy);
      const kind = enemies[enemy.kind];
      const heavy = Boolean(kind.mass);
      const special = kind.coins >= 5;
      const scale = kind.mass || (kind.reinforced ? 1.13 : enemy.kind === "horde" ? .79 : enemy.kind === "climber" ? .86 : 1);
      const selected = this.game.focus === enemy.id;
      const veiled = this.game.veiled(enemy);
      const moving = ["walk", "breach", "parapet"].includes(enemy.phase);
      const stride = moving && !this.reduced ? Math.sin(enemy.age * 14) * 7 : 0;
      const body = enemy.hit > 0 ? "#b8e4eb" : enemy.freeze > 0 ? "#668f9f" : kind.tint;
      if (enemy.phase === "walk") {
        ctx.fillStyle = "#1c344b60";
        ctx.beginPath();
        ctx.ellipse(point.x, point.y + 2, heavy ? 23 : 15, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      if (veiled) ctx.globalAlpha = .72;
      else if (enemy.column && !this.reduced) ctx.globalAlpha = Math.min(1, .25 + enemy.age * 2.7);
      const gnaw = enemy.phase === "attack" ? (enemy.bite > 0 ? -9 : -Math.abs(Math.sin(enemy.age * 8)) * 3) : 0;
      ctx.translate(point.x + gnaw, point.y);
      ctx.scale(scale, scale);
      if (enemy.phase === "climb") ctx.rotate(.15);
      polygon(ctx, [[-5, -33], [6, -32], [10, -23], [7, -14], [-7, -12], [-11, -23]], body);
      circle(ctx, -4, -39, 6.6, body);
      path(ctx, [[-3, -18], [-5, -8], [-8 - stride, 0]], body, 5);
      path(ctx, [[3, -17], [6, -8], [8 + stride, 0]], body, 5);
      const arms = enemy.phase === "climb" ? -36 : -23 + stride * .34;
      path(ctx, [[-4, -27], [-14, -26], [-21, arms]], body, 4.5);
      path(ctx, [[3, -27], [-9, -19], [-20, arms + 5]], body, 3.8);
      if (heavy || enemy.kind === "ice") path(ctx, [[-7, -30], [5, -29], [8, -21]], "#9accd481", 2.7);
      if (heavy) {
        polygon(ctx, [[-11, -32], [-8, -27], [-12, -21], [-17, -23], [-17, -30]], enemy.kind === "brute" ? "#a29782" : "#88abb3");
        path(ctx, [[5, -35], [10, -31], [12, -24], [9, -18]], enemy.kind === "brute" ? "#d4b992" : "#96c4d2", 2.1);
        if (enemy.kind === "brute") path(ctx, [[-8, -45], [-4, -48], [2, -45], [5, -39]], "#bbab8c", 2.2);
      }
      if (kind.reinforced) polygon(ctx, [[0, -35], [10, -33], [15, -28], [13, -17], [7, -13], [4, -24]], "#95b8c5");
      if (kind.veil && this.game.flareTimer > 0) {
        path(ctx, [[-13, -38], [-9, -45], [0, -46], [8, -39], [8, -32], [12, -24]], "#bcfffe", 1.7);
        path(ctx, [[-13, -26], [-21, arms]], "#8be2e2", 1.3);
      }
      if (enemy.armor > 0) path(ctx, [[-13, -32], [-8, -36], [7, -34], [13, -27], [12, -18]], "#b5e8ec", 2.3);
      path(ctx, [[-10, -39], [-6, -39]], enemy.kind === "toxic" ? "#bfe4a2" : special ? "#b6e4f2" : "#e2a56d", 1.8);
      if (enemy.cargo) polygon(ctx, [[5, -24], [12, -24], [12, -16], [5, -16]], "#ffc577");
      ctx.restore();

      const y = point.y - (heavy ? 49 * scale : 49);
      if (enemy.phase === "fuse") {
        path(ctx, [[point.x - 12, y], [point.x + 12, y]], "#352927", 4);
        path(ctx, [[point.x - 12, y], [point.x + 12 - (enemy.timer / this.game.fuseDuration(enemy)) * 24, y]], "#ff986e", 3);
        circle(ctx, point.x, y - 6, 2.3, "#ff986e");
      } else if (enemy.phase === "climb") {
        path(ctx, [[point.x - 9, y], [point.x + 9, y]], "#27343c", 3);
        path(ctx, [[point.x - 9, y], [point.x - 9 + enemy.timer * 18, y]], "#d0e3e1", 2);
      } else if ((special && !veiled) || enemy.hit > 0 || selected) {
        const half = heavy ? 21 : 10;
        path(ctx, [[point.x - half, y], [point.x + half, y]], "#1c2c37", heavy ? 5 : 3);
        path(ctx, [[point.x - half, y], [point.x - half + enemy.health / enemy.maxHealth * half * 2, y]], special ? "#f4cb92" : "#bbd4dc", heavy ? 3 : 2);
      }
      if (selected) {
        path(ctx, [[point.x - 14, y - 5], [point.x - 19, y - 5], [point.x - 19, y + 3]], "#ffcf91", 2);
        path(ctx, [[point.x + 14, y - 5], [point.x + 19, y - 5], [point.x + 19, y + 3]], "#ffcf91", 2);
      }
      if (enemy.armor > 0 && !veiled) {
        for (let i = 0; i < enemy.armor; i++) circle(ctx, point.x - ((enemy.armor - 1) * 2.5) + i * 5, y - 10, 1.45, "#c4f1f2");
      }
    }

    draw(dt) {
      const ctx = this.ctx;
      const active = !this.game.paused;
      if (active) this.clock += dt;
      const scaleX = this.canvas.width / this.viewWidth;
      ctx.setTransform(scaleX, 0, 0, this.canvas.height / height, -this.viewLeft * scaleX, 0);
      ctx.drawImage(this.background, 0, 0);
      const weather = this.game.weatherId;
      if (weather === "zero") {
        const fog = ctx.createLinearGradient(wall + 435, 0, width, 0);
        fog.addColorStop(0, "#bed8d700");
        fog.addColorStop(1, "#bed8d78c");
        ctx.fillStyle = fog;
        ctx.fillRect(wall + 431, 0, width - wall - 430, height);
      }
      if (this.game.flareTimer > 0) {
        if (active) this.flareFlash = Math.max(0, this.flareFlash - dt);
        const glow = ctx.createRadialGradient(wall + 320, 83, 24, wall + 320, 170, 525);
        glow.addColorStop(0, "#c5fdf66e");
        glow.addColorStop(.58, "#9aded93b");
        glow.addColorStop(1, "#a5eae600");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
        if (this.flareFlash > 0 && !this.reduced) {
          ctx.globalAlpha = this.flareFlash * .52;
          circle(ctx, wall + 296, 103, 55 + (.48 - this.flareFlash) * 112, "#d5fff8");
          ctx.globalAlpha = 1;
        }
      }
      this.drawWall(ctx);
      if (this.game.phase === "combat") {
        const x = wall + this.game.aimRange;
        path(ctx, [[x - 10, 403], [x + 11, 403]], this.game.flareTimer > 0 ? "#aefff7" : this.game.eventActive("lights") ? "#ffe2a6" : "#bed9de82", 2);
        for (const spawn of this.game.spawnQueue) {
          const wait = spawn.at - this.game.waveClock;
          if (wait > 1.1) break;
          if (!spawn.column || !enemies[spawn.kind].mass) continue;
          const x = spawn.x;
          path(ctx, [[x - 14, ground + 8], [x + 14, ground + 8]], "#edb68d", 2);
          polygon(ctx, [[x - 5, ground - 3], [x + 5, ground - 3], [x, ground + 4]], "#edb68d");
        }
      }
      if (active && this.tracer) {
        this.tracer.time -= dt;
        if (this.tracer.time <= 0) this.tracer = null;
      }
      for (const trail of this.trails) {
        if (active) trail.time -= dt;
        if (trail.time <= 0) continue;
        const { point, from, hot, time, tier, cannon, secondary } = trail;
        const end = [point.x, point.y - 23];
        ctx.globalAlpha = Math.min(1, time * 15) * (secondary ? .66 : 1);
        if (tier >= 2 || hot) path(ctx, [[from.x, from.y], end], "#ff9b5559", cannon ? 14 : 4 + tier);
        path(ctx, [[from.x, from.y], end], hot ? "#ffbc75" : "#ffe6b1", cannon ? 6 : 1.25 + tier * .48);
        if (cannon) circle(ctx, from.x, from.y, 13 * Math.min(1, time * 8), "#ffd094");
      }
      this.trails = this.trails.filter(trail => trail.time > 0);
      ctx.globalAlpha = 1;
      this.drawPlayer(ctx);
      for (const enemy of [...this.game.enemies].sort((a, b) => a.lane - b.lane)) this.drawEnemy(ctx, enemy);
      for (const ball of this.throws) {
        if (active) ball.age += dt;
        if (ball.age >= ball.flight) continue;
        const progress = ball.age / ball.flight;
        const x = ball.from.x + (ball.position.x - ball.from.x) * progress;
        const y = ball.from.y + (ball.position.y - 12 - ball.from.y) * progress - Math.sin(Math.PI * progress) * 75;
        path(ctx, [[x - 9, y - 2], [x, y]], "#ffd19d", 2);
        circle(ctx, x, y, 4.5, "#222e31");
        circle(ctx, x - 1, y - 2, 1.8, "#ffe3b5");
      }
      this.throws = this.throws.filter(ball => ball.age < ball.flight);
      for (const blast of this.blasts) {
        if (active) blast.time -= dt;
        if (blast.time <= 0) continue;
        const progress = 1 - blast.time * 2;
        ctx.globalAlpha = Math.min(1, blast.time * 2.8);
        circle(ctx, blast.x, blast.y, 12 + blast.radius * .3 * progress, "#ffb5654e");
        if (progress < .4) circle(ctx, blast.x, blast.y, 8 + blast.radius * (.20 - progress * .30), "#fff0c990");
        ctx.beginPath();
        ctx.ellipse(blast.x, blast.y, 16 + progress * blast.radius * .7, 9 + progress * blast.radius * .43, 0, 0, Math.PI * 2);
        ctx.strokeStyle = blast.grenade ? "#ffd39a" : "#ffe6b7";
        ctx.lineWidth = Math.max(1, 5 - progress * 4);
        ctx.stroke();
      }
      this.blasts = this.blasts.filter(blast => blast.time > 0);
      ctx.globalAlpha = 1;
      for (const effect of this.fx) {
        if (active) {
          effect.x += effect.dx * dt;
          effect.y += effect.dy * dt;
          if (!effect.text) effect.dy += 130 * dt;
          effect.life -= dt;
        }
        if (effect.life <= 0) continue;
        ctx.globalAlpha = Math.min(1, effect.life * 3);
        if (effect.text) {
          ctx.fillStyle = effect.color;
          ctx.font = `bold ${effect.fontSize || 14}px Consolas, monospace`;
          ctx.fillText(effect.text, effect.x - 8, effect.y);
        } else if (effect.casing || effect.ice) {
          path(ctx, [[effect.x, effect.y], [effect.x + effect.size * 1.8, effect.y - effect.size * .4]], effect.color, effect.size);
        } else circle(ctx, effect.x, effect.y, effect.size, effect.color);
      }
      this.fx = this.fx.filter(effect => effect.life > 0);
      const snowCount = this.reduced ? 30 : weather === "zero" ? 102 : 66;
      for (const flake of this.snow.slice(0, snowCount)) {
        if (active && !this.reduced) {
          flake.x = (flake.x - flake.speed * (weather === "zero" ? 1.9 : 1) * dt + width) % width;
          flake.y = (flake.y + flake.speed * 0.21 * dt) % height;
        }
        ctx.globalAlpha = flake.alpha;
        if (flake.size > 1.55 && !this.reduced) path(ctx, [[flake.x, flake.y], [flake.x + 5, flake.y - 1.1]], "#e5f4f4", flake.size * .62);
        else circle(ctx, flake.x, flake.y, flake.size * .62, "#e5f4f4");
      }
      ctx.globalAlpha = 1;
    }
  };
})();
