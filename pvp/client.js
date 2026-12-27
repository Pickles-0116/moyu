"use strict";

(() => {
  const WORLD = { width: 1280, height: 480, wall: 394, ground: 389 };
  const SERVER = new URLSearchParams(location.search).get("server") || "";
  const wallTop = levels => 271 - Math.min(7, levels.height) * 10;
  const extraSpan = level => 124 * level / (level + 4);
  const defenderX = levels => WORLD.wall - 62 - extraSpan(levels.thickness);

  const ENEMY = {
    walker: { name: "普通尸", color: "#5a6b74" },
    climber: { name: "攀爬尸", color: "#6f5a44" },
    toxic: { name: "隐身尸", color: "#3f7d63" },
    heavy: { name: "巨人", color: "#334d5c" }
  };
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
  const ctx = canvas.getContext("2d");
  let session = JSON.parse(localStorage.getItem("pvp-session") || "null");
  let state = null;
  let lastRender = "";
  let lastSeq = -1;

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
    lastRender = "";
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
    showLobby();
  }

  async function poll() {
    if (!session) return;
    try {
      const result = await api(`state?code=${session.code}&role=${session.role}&token=${session.token}`);
      if (result.error) { leave(); return; }
      state = result;
      if (result.seq !== lastSeq) { lastSeq = result.seq; render(); }
    } catch { /* keep polling */ }
    setTimeout(poll, 120);
  }

  function send(action) {
    if (!session || state?.finished) return;
    api("action", { code: session.code, role: session.role, token: session.token, action });
  }

  function attackerTarget(id) {
    const enemies = state.match.enemies;
    if (id === "siege") {
      const giant = enemies.filter(e => e.kind === "heavy" && e.health > 0).sort((a, b) => a.x - b.x)[0];
      return giant ? giant.id : null;
    }
    if (id === "unfreeze") {
      const frozen = enemies.find(e => e.freeze > 0);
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
    const signature = JSON.stringify([a, state.match.wave, state.match.finished]);
    if (signature === lastRender) return;
    lastRender = signature;
    const threat = Math.floor(a.threat);
    const hasGiant = enemies.some(e => e.kind === "heavy" && e.health > 0);
    const hasFrozen = enemies.some(e => e.freeze > 0);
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
    const signature = JSON.stringify([d, state.match.finished]);
    if (signature === lastRender) return;
    lastRender = signature;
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
    draw();
  }

  function enemyY(enemy, levels) {
    const floor = WORLD.ground + (enemy.lane || 0);
    const top = wallTop(levels);
    if (enemy.phase === "climb") return floor + (top - floor) * enemy.timer;
    if (enemy.phase === "parapet") return top;
    return floor;
  }

  function draw() {
    const m = state.match;
    const d = m.defender;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.ground);
    sky.addColorStop(0, "#29424f");
    sky.addColorStop(1, "#82999f");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = "#b8ccd0";
    ctx.fillRect(0, WORLD.ground, WORLD.width, WORLD.height - WORLD.ground);
    if (m.attacker.fogUntil > m.clock && !d.flareTimer) {
      ctx.fillStyle = "rgba(190,216,215,.45)";
      ctx.fillRect(WORLD.wall + 40, 0, WORLD.width - WORLD.wall - 40, WORLD.height);
    }
    const top = wallTop(d.levels);
    const x0 = defenderX(d.levels);
    ctx.fillStyle = "#4a6571";
    ctx.fillRect(x0 - 40, top, WORLD.wall - x0 + 40, WORLD.ground + 10 - top);
    ctx.fillStyle = "#a7c3cd";
    ctx.fillRect(x0 - 40, top - 5, WORLD.wall - x0 + 40, 5);
    ctx.fillStyle = "#20313c";
    ctx.beginPath();
    ctx.arc(x0, top - 18, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x0 - 5, top - 16, 10, 24);
    for (const enemy of [...m.enemies].sort((a, b) => a.x - b.x)) {
      const def = ENEMY[enemy.kind] || ENEMY.walker;
      const y = enemyY(enemy, d.levels);
      const heavy = enemy.kind === "heavy";
      const w = heavy ? 34 : 16;
      const h = heavy ? 34 : 22;
      const body = enemy.freeze > 0 ? "#668f9f" : def.color;
      ctx.globalAlpha = enemy.kind === "toxic" && !d.flareTimer && enemy.phase === "walk" && enemy.x > WORLD.wall + 125 ? .45 : 1;
      ctx.fillStyle = body;
      ctx.fillRect(enemy.x - w / 2, y - h, w, h);
      ctx.fillStyle = "#dff6ff";
      ctx.fillRect(enemy.x - w / 2, y - h, w * Math.max(0, enemy.health / enemy.maxHealth), 3);
      if (enemy.armor > 0) { ctx.fillStyle = "#b5e8ec"; ctx.fillRect(enemy.x - w / 2, y - h - 3, w, 2); }
      ctx.globalAlpha = 1;
    }
    if (d.flareTimer > 0) {
      const glow = ctx.createRadialGradient(WORLD.wall + 260, 80, 10, WORLD.wall + 260, 140, 420);
      glow.addColorStop(0, "rgba(180,255,248,.5)");
      glow.addColorStop(1, "rgba(180,255,248,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    }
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

  canvas.addEventListener("click", event => {
    if (session?.role !== "defender" || state?.finished) return;
    const rect = canvas.getBoundingClientRect();
    const sx = WORLD.width / rect.width;
    const x = (event.clientX - rect.left) * sx;
    const y = (event.clientY - rect.top) * (WORLD.height / rect.height);
    const target = state.match.enemies.filter(e => Math.abs(e.x - x) < 24 && Math.abs(enemyY(e, state.match.defender.levels) - y) < 30)
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    send({ type: "focus", enemyId: target ? target.id : null });
  });

  $("create").addEventListener("click", createRoom);
  $("join").addEventListener("click", joinRoom);
  $("leave").addEventListener("click", leave);
  $("attacker-panel").addEventListener("click", onPanelClick);
  $("defender-panel").addEventListener("click", onPanelClick);

  if (session) { enterGame(); poll(); } else { showLobby(); }
})();
