"use strict";

(() => {
  const data = globalThis.SentinelData;
  const { wall, ground } = data.world;
  const SERVER = new URLSearchParams(location.search).get("server") || "";

  const wallTop = levels => 271 - Math.min(7, levels.height) * 10;
  const extraSpan = level => 124 * level / (level + 4);
  const defenderX = levels => wall - 62 - extraSpan(levels.thickness);

  const DECK = {
    line: { name: "普通僵尸", price: 11, wait: 3, wave: 1 },
    stealth: { name: "隐身僵尸", price: 18, wait: 7, wave: 2 },
    giant: { name: "巨人僵尸", price: 28, wait: 8, wave: 3 }
  };
  const ATTACK_UPGRADES = {
    fire: { name: "火力", price: [26, 44, 70, 100] },
    hp: { name: "血量", price: [32, 52, 82, 120] },
    speed: { name: "移速", price: [22, 38, 62, 92] }
  };
  const ATTACK_ITEMS = {
    cover: { name: "护壳剂", price: 14 },
    dash: { name: "疾行号令", price: 11 },
    fog: { name: "冰雾罐", price: 16 },
    siege: { name: "破墙号令", price: 17 }
  };
  const ATTACK_MARKET = {
    reset: { name: "重整号令", price: 19 },
    reinforce: { name: "增援号令", price: 17 },
    unfreeze: { name: "脱困号令", price: 14 }
  };
  const GUN_PRICE = [20, 33, 49, 68, 90, 115, 145, 180, 220];
  const WALL_PRICE = [18, 34, 55, 80];
  const SUPPLIES = {
    ration: { name: "口粮", price: 8 },
    water: { name: "饮水", price: 8 },
    warmer: { name: "暖包", price: 10 },
    medkit: { name: "急救包", price: 18 }
  };
  const TACTICALS = {
    shock: { name: "震荡罐", price: 18 },
    ammo: { name: "高热弹匣", price: 20 },
    flare: { name: "显形弹", price: 9 },
    grenade: { name: "手雷", price: 25 }
  };
  const DEFEND_MARKET = {
    cloak: { name: "防护披肩", price: 11 },
    serum: { name: "速效药", price: 18 },
    heater: { name: "热源罐", price: 16 },
    tonic: { name: "发热饮", price: 14 },
    fieldRation: { name: "野战口粮", price: 14 }
  };

  const $ = id => document.getElementById(id);
  const canvas = $("scene");
  let session = JSON.parse(localStorage.getItem("pvp-session") || "null");
  let state = null;
  let lastSeq = -1;

  const view = {
    match: null,
    prevMatch: null,
    pollTime: 0,
    get enemies() {
      if (!this.match) return [];
      return this.interpolate();
    },
    interpolate() {
      const current = this.match.enemies;
      if (!this.prevMatch || !this.prevMatch.enemies.length) return current;
      const alpha = Math.min(1, (performance.now() - this.pollTime) / 120);
      if (alpha >= 1) return current;
      const previous = new Map(this.prevMatch.enemies.map(enemy => [enemy.id, enemy]));
      return current.map(enemy => {
        const before = previous.get(enemy.id);
        if (!before || before.phase !== enemy.phase) return enemy;
        return {
          ...enemy,
          x: before.x + (enemy.x - before.x) * alpha,
          timer: before.timer + (enemy.timer - before.timer) * alpha,
          age: (before.age || 0) + ((enemy.age || 0) - (before.age || 0)) * alpha
        };
      });
    },
    get wallSpan() { return extraSpan(this.match.defender.levels.thickness); },
    get defenderX() { return defenderX(this.match.defender.levels); },
    get wallTop() { return wallTop(this.match.defender.levels); },
    get wall() { return this.match.defender.wall; },
    get wallMax() { return this.match.defender.wallMax; },
    get levels() { return this.match.defender.levels; },
    get wallAttackers() { return this.match.enemies.filter(enemy => enemy.phase === "attack").length; },
    get broken() { return this.match.defender.broken; },
    get focus() { return this.match.defender.focus; },
    veiled(enemy) {
      return enemy.kind === "toxic" && this.match.defender.flareTimer <= 0 && enemy.phase === "walk" && enemy.x > wall + 125;
    },
    get paused() { return false; },
    get weatherId() { return this.match.defender.weatherId || "cold"; },
    get flareTimer() { return this.match.defender.flareTimer; },
    get phase() { return this.match.phase; },
    get aimRange() { return 380 + (this.match.defender.flareTimer > 0 ? 145 : 0); },
    eventActive() { return false; },
    get spawnQueue() { return []; },
    get waveClock() { return this.match.waveClock; },
    fuseDuration(enemy) {
      return { heavy: .75, toxic: .60, climber: .83, walker: 1.08 }[enemy.kind] ?? 1.08;
    },
    enemyPosition(enemy) {
      const floor = ground + (enemy.lane || 0);
      const top = wallTop(this.match.defender.levels);
      if (enemy.phase === "climb") return { x: enemy.x, y: floor + (top - floor) * enemy.timer };
      if (enemy.phase === "parapet") return { x: enemy.x, y: top };
      if (enemy.phase === "fuse") return { x: enemy.x, y: enemy.entry === "breach" ? ground - 23 : top };
      return { x: enemy.x, y: floor };
    },
    canTarget(enemy, manual = false) {
      if (manual) return enemy.health > 0 && enemy.x <= wall + 380 + (this.match.defender.flareTimer > 0 ? 145 : 0);
      return enemy.health > 0 && enemy.x <= wall + this.aimRange && !this.veiled(enemy);
    }
  };

  const scene = new globalThis.SentinelScene(canvas, view);

  async function api(route, body) {
    const response = await fetch(`${SERVER}/api/${route}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    return response.json().catch(() => ({}));
  }

  function save() { localStorage.setItem("pvp-session", JSON.stringify(session)); }

  function showLobby(message) {
    $("lobby").hidden = false;
    $("game").hidden = true;
    $("leave").hidden = true;
    $("lobby-status").textContent = message || "";
  }

  function enterGame() {
    $("lobby").hidden = true;
    $("game").hidden = false;
    $("leave").hidden = false;
    state = null;
    lastSeq = -1;
    view.match = null;
    view.prevMatch = null;
    scene.reset();
  }

  async function createRoom() {
    const role = document.querySelector('input[name="role"]:checked').value;
    const bot = $("bot").value;
    const button = $("create");
    button.disabled = true;
    button.textContent = "创建中…";
    try {
      const result = await api("create", { role, opponentBot: bot || undefined });
      if (!result.token) { showLobby(result.error || "创建失败，请重试"); return; }
      session = { code: result.code, role, token: result.token };
      save();
      enterGame();
      poll();
    } catch {
      showLobby("无法连接服务器，请先运行 node pvp/server.js");
    } finally {
      button.disabled = false;
      button.textContent = "创建房间";
    }
  }

  async function joinRoom() {
    const code = $("code").value.trim().toUpperCase();
    if (!code) return;
    const button = $("join");
    button.disabled = true;
    try {
      const result = await api("join", { code });
      if (!result.token) { showLobby(result.error || "房间不存在或已满"); return; }
      session = { code: result.code, role: result.role, token: result.token };
      save();
      enterGame();
      poll();
    } catch {
      showLobby("无法连接服务器，请先运行 node pvp/server.js");
    } finally {
      button.disabled = false;
    }
  }

  function leave() {
    session = null;
    localStorage.removeItem("pvp-session");
    state = null;
    lastSeq = -1;
    view.match = null;
    view.prevMatch = null;
    scene.reset();
    showLobby();
  }

  async function poll() {
    if (!session) return;
    try {
      const result = await api(`state?code=${session.code}&role=${session.role}&token=${session.token}`);
      if (result.error) { leave(); return; }
      state = result;
      if (result.seq !== lastSeq) {
        lastSeq = result.seq;
        synthesize();
        render();
      }
    } catch { /* keep polling */ }
    setTimeout(poll, 120);
  }

  function synthesize() {
    const match = state.match;
    const previous = view.prevMatch;
    view.match = match;
    if (!previous) {
      view.prevMatch = match;
      view.pollTime = performance.now();
      return;
    }
    const before = new Map(previous.enemies.map(enemy => [enemy.id, enemy]));
    const current = new Map(match.enemies.map(enemy => [enemy.id, enemy]));
    for (const [id, oldEnemy] of before) {
      if (oldEnemy.health <= 0) continue;
      const nowEnemy = current.get(id);
      if (!nowEnemy || nowEnemy.health <= 0) {
        scene.handle("kill", {
          position: view.enemyPosition(oldEnemy),
          kind: oldEnemy.kind,
          coins: oldEnemy.coins ?? data.enemies[oldEnemy.kind]?.coins ?? 0
        });
      }
    }
    for (const [id, oldEnemy] of before) {
      const nowEnemy = current.get(id);
      if (!nowEnemy || nowEnemy.health <= 0 || nowEnemy.health >= oldEnemy.health) continue;
      const position = view.enemyPosition(nowEnemy);
      scene.handle("shot", { point: position, points: [position], hot: match.defender.ammo > 0, level: match.defender.levels.gun });
      scene.handle("hit", { position, kind: nowEnemy.kind });
      if (data.enemies[nowEnemy.kind]?.mass || nowEnemy.id === match.defender.focus) {
        scene.handle("enemy-damage", { position, amount: Math.round(oldEnemy.health - nowEnemy.health), blast: false });
      }
    }
    if (match.defender.wall < previous.defender.wall) {
      scene.handle("wall-hit", {
        position: { x: wall + 15, y: ground },
        amount: previous.defender.wall - match.defender.wall,
        broken: match.defender.broken && !previous.defender.broken
      });
    }
    if (match.defender.levels.thickness < previous.defender.levels.thickness) {
      scene.handle("wall-drop", {
        position: { x: wall + 15, y: ground },
        before: previous.defender.levels.thickness,
        level: match.defender.levels.thickness
      });
    }
    if (previous.defender.flareTimer <= 0 && match.defender.flareTimer > 0) scene.handle("reveal", {});
    view.prevMatch = match;
    view.pollTime = performance.now();
  }

  function send(action) {
    if (!session || state?.finished) return;
    api("action", { code: session.code, role: session.role, token: session.token, action });
  }

  function attackerTarget(id) {
    const enemies = state.match.enemies;
    if (id === "siege") {
      const giant = enemies.filter(enemy => enemy.kind === "heavy" && enemy.health > 0).sort((a, b) => a.x - b.x)[0];
      return giant ? giant.id : null;
    }
    if (id === "unfreeze") {
      const frozen = enemies.find(enemy => enemy.freeze > 0);
      return frozen ? frozen.id : null;
    }
    if (id === "reset") {
      const order = state.match.attacker.orderTimes;
      return Object.keys(DECK).find(key => order[key] > state.match.clock) || null;
    }
    return null;
  }

  function renderAttacker() {
    const a = state.match.attacker;
    const enemies = state.match.enemies;
    const threat = Math.floor(a.threat);
    const hasGiant = enemies.some(enemy => enemy.kind === "heavy" && enemy.health > 0);
    const hasFrozen = enemies.some(enemy => enemy.freeze > 0);
    const card = (key, deck) => {
      const cooldown = Math.max(0, Math.ceil((a.orderTimes[key] || 0) - state.match.clock));
      const locked = state.match.wave < deck.wave;
      const disabled = locked || cooldown > 0 || threat < deck.price;
      const label = locked ? `第 ${deck.wave} 波解锁` : cooldown > 0 ? `${cooldown} 秒` : `${deck.price} 威胁`;
      return `<button class="cell" data-act="deploy" data-key="${key}" ${disabled ? "disabled" : ""}><b>${deck.name}</b><span>${label}</span></button>`;
    };
    const upgrade = (key, up) => {
      const level = a.attackLevels[key];
      const price = up.price[level];
      const disabled = price === undefined || threat < price;
      return `<button class="cell" data-act="attackUpgrade" data-key="${key}" ${disabled ? "disabled" : ""}><b>${up.name} Lv.${level}</b><span>${price === undefined ? "已满" : `${price} 威胁`}</span></button>`;
    };
    const item = (id, def, enabled, hint) => `<button class="cell" data-act="attackItem" data-key="${id}" ${enabled ? "" : "disabled"}><b>${def.name}</b><span>${hint}</span></button>`;
    const market = Object.keys(ATTACK_MARKET).filter(id => a.attackMarket.includes(id)).map(id => {
      const def = ATTACK_MARKET[id];
      const enabled = id === "reset" ? Boolean(attackerTarget("reset")) : id === "unfreeze" ? hasFrozen : id === "reinforce";
      return item(id, def, enabled && threat >= def.price, `${def.price} 威胁`);
    }).join("");
    $("attacker-panel").innerHTML = `
      <div class="threat">威胁值 <b>${threat}</b></div>
      <div class="grid cards">${Object.keys(DECK).map(key => card(key, DECK[key])).join("")}</div>
      <div class="grid cards">${Object.keys(ATTACK_UPGRADES).map(key => upgrade(key, ATTACK_UPGRADES[key])).join("")}</div>
      <div class="grid cards">
        ${item("cover", ATTACK_ITEMS.cover, threat >= 14 && !a.cover, "14 威胁")}
        ${item("dash", ATTACK_ITEMS.dash, threat >= 11 && !a.dash, "11 威胁")}
        ${item("fog", ATTACK_ITEMS.fog, threat >= 16 && !state.match.defender.flareTimer, "16 威胁")}
        ${item("siege", ATTACK_ITEMS.siege, threat >= 17 && hasGiant, "17 威胁")}
        ${market}
      </div>`;
  }

  function renderDefender() {
    const d = state.match.defender;
    const coins = Math.floor(d.coins);
    const stat = (key, label, max) => `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, d.stats[key] / max * 100)}%"></i></div><b>${Math.ceil(d.stats[key])}</b></div>`;
    const upgrade = (key, name, price) => `<button class="cell" data-act="upgrade" data-key="${key}" ${coins < price ? "disabled" : ""}><b>${name} Lv.${d.levels[key]}</b><span>${price} 金币</span></button>`;
    const buy = (id, def) => `<button class="cell" data-act="buyItem" data-key="${id}" ${coins < def.price ? "disabled" : ""}><b>买 ${def.name}</b><span>${def.price} 金币</span></button>`;
    const use = (id, count) => `<button class="cell use" data-act="consume" data-key="${id}" ${!count ? "disabled" : ""}><b>用 ${(SUPPLIES[id] || TACTICALS[id] || DEFEND_MARKET[id]).name}</b><span>×${count}</span></button>`;
    const supplies = Object.keys(SUPPLIES).map(id => `<div class="pair">${buy(id, SUPPLIES[id])}${use(id, d.inventory[id] || 0)}</div>`).join("");
    const tacticals = Object.keys(TACTICALS).map(id => `<div class="pair">${buy(id, TACTICALS[id])}${use(id, d.inventory[id] || 0)}</div>`).join("");
    const market = d.market.map(id => `<div class="pair">${buy(id, DEFEND_MARKET[id])}${use(id, d.inventory[id] || 0)}</div>`).join("");
    const gunPrice = GUN_PRICE[d.levels.gun];
    const wallPrice = WALL_PRICE[d.levels.height];
    $("defender-panel").innerHTML = `
      <div class="vitals">
        ${stat("health", "生命", 100)}
        ${stat("food", "饱食", 100)}
        ${stat("warmth", "体温", 100)}
        ${stat("water", "水分", 100)}
      </div>
      <div class="wallrow">墙 <b>${Math.ceil(d.wall)}/${d.wallMax}</b> ${d.broken ? "· 破损" : ""} <button data-act="repair" ${coins < 11 ? "disabled" : ""}>维修 11</button></div>
      <div class="grid cards">
        ${upgrade("gun", "枪械", gunPrice ?? "已满")}
        ${upgrade("height", "墙高", wallPrice ?? "已满")}
        ${upgrade("thickness", "墙厚", wallPrice ?? "已满")}
      </div>
      <div class="coins">金币 <b>${coins}</b></div>
      <div class="grid pairs">${supplies}</div>
      <div class="grid pairs">${tacticals}</div>
      ${market ? `<div class="grid pairs">${market}</div>` : ""}`;
  }

  function render() {
    if (!state) return;
    const m = state.match;
    $("wave").textContent = `第 ${m.wave} 波`;
    $("clock").textContent = `${String(Math.floor(m.clock / 60)).padStart(2, "0")}:${String(Math.floor(m.clock % 60)).padStart(2, "0")}`;
    $("wallet").textContent = session.role === "attacker" ? `威胁 ${Math.floor(m.attacker.threat)}` : `金币 ${Math.floor(m.defender.coins)}`;
    $("verdict").textContent = m.phase === "defeat" ? "攻方胜 · 生命归零" : m.phase === "extracted" ? "守方胜 · 守满 12 波" : m.phase === "ready" ? `等待对手 · 房间码 ${state.code}` : "";
    $("attacker-panel").hidden = session.role !== "attacker";
    $("defender-panel").hidden = session.role !== "defender";
    if (session.role === "attacker") renderAttacker(); else renderDefender();
  }

  function onPanelClick(event) {
    const button = event.target.closest("button[data-act]");
    if (!button || button.disabled) return;
    const { act, key } = button.dataset;
    if (act === "deploy") return send({ type: "deploy", key });
    if (act === "attackUpgrade") return send({ type: "attackUpgrade", name: key });
    if (act === "attackItem") return send({ type: "attackItem", id: key, target: attackerTarget(key) });
    if (act === "upgrade") return send({ type: "upgrade", kind: key });
    if (act === "repair") return send({ type: "repair" });
    if (act === "buyItem") return send({ type: "buyItem", id: key });
    if (act === "consume") return send({ type: "consume", id: key });
  }

  canvas.addEventListener("pointerup", event => {
    if (session?.role !== "defender" || state?.finished || !view.match) return;
    const enemy = scene.targetAt(event.clientX, event.clientY, event.pointerType === "touch");
    send({ type: "focus", enemyId: enemy ? enemy.id : null });
  });

  $("create").addEventListener("click", createRoom);
  $("join").addEventListener("click", joinRoom);
  $("leave").addEventListener("click", leave);
  $("attacker-panel").addEventListener("click", onPanelClick);
  $("defender-panel").addEventListener("click", onPanelClick);

  let lastTime = 0;
  function frame(time) {
    const dt = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0;
    lastTime = time;
    if (state && view.match && !$("game").hidden) scene.draw(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (session) { enterGame(); poll(); } else { showLobby(); }
})();
