"use strict";

(() => {
  const data = globalThis.SentinelData;
  const byId = id => document.getElementById(id);
  const canvas = byId("scene");
  const intro = byId("intro");
  const modal = byId("modal");
  const shop = byId("shop");
  const belt = byId("belt");
  const supplyCounts = byId("supply-counts");
  const toast = byId("toast");
  const fieldState = byId("field-state");
  const soundButton = byId("sound-button");
  const pauseButton = byId("pause-button");
  const resetButton = byId("reset-button");
  const statusConsole = byId("status-console");
  const statusFeed = byId("status-feed");
  const statusRate = byId("status-rate");
  const statusActive = byId("status-active");
  const field = byId("battlefield");
  const streak = byId("streak");
  const statNames = { health: "生命", food: "饱食", water: "水分", warmth: "体温" };
  const stockNames = { shock: "震荡", ammo: "高热弹", cloak: "披肩", heater: "热源", flare: "显形弹", grenade: "手雷" };
  const statusRows = [];
  const statCells = Array.from(byId("vitals").children).map(cell => ({ cell, key: cell.dataset.stat, text: cell.querySelector("strong"), bar: cell.querySelector(".meter span") }));
  const waveMarkers = Array.from({ length: 12 }, () => document.createElement("span"));
  byId("wave-track").append(...waveMarkers);
  const sounds = {
    shot: [125, 62, .044, .073, "triangle"],
    hit: [252, 143, .045, .032, "sine"],
    armor: [592, 386, .077, .035, "triangle"],
    kill: [342, 580, .071, .055, "triangle"],
    "wall-hit": [87, 42, .16, .08, "triangle"],
    "wall-drop": [109, 37, .39, .13, "triangle"],
    cannon: [98, 29, .43, .14, "sawtooth"],
    grenade: [128, 34, .31, .14, "triangle"],
    reveal: [338, 735, .23, .046, "sine"],
    burst: [514, 860, .16, .084, "triangle"],
    fuse: [691, 751, .15, .076, "sine"],
    explode: [110, 30, .34, .12, "triangle"],
    drop: [456, 905, .17, .075, "sine"],
    item: [402, 777, .18, .067, "sine"],
    purchase: [415, 591, .09, .052, "sine"],
    event: [437, 524, .19, .053, "sine"],
    low: [368, 282, .22, .074, "sine"],
    wave: [199, 282, .29, .062, "sine"],
    defeat: [294, 101, .51, .082, "triangle"]
  };
  let audio;
  let soundOn = true;
  let resetPrompt = false;
  let pausedForReset = false;
  let toastUntil = 0;
  let lastTime = 0;
  let lastUpdate = 0;
  let lastInventory;
  let lastActive;
  let lastModal;
  let shopLayout;
  const lastSound = new Map();
  const soundSpacing = { shot: 42, hit: 55, armor: 53, kill: 82, "wall-hit": 82, fuse: 95, explode: 100, burst: 185 };
  let lastExplosionNotice = 0;
  let damagePulseUntil = 0;
  let burstUntil = 0;
  let canvasPress = null;

  function unlockAudio() {
    if (!soundOn) return;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ??= new Audio();
      if (audio.state === "suspended") audio.resume().catch(() => {});
    } catch { soundOn = false; }
  }

  function play(name) {
    if (!soundOn || !audio || audio.state !== "running" || !sounds[name]) return;
    const now = performance.now();
    if (now - (lastSound.get(name) ?? -Infinity) < (soundSpacing[name] ?? 0)) return;
    lastSound.set(name, now);
    const [from, to, duration, level, type] = sounds[name];
    const time = audio.currentTime;
    const source = audio.createOscillator();
    const volume = audio.createGain();
    source.type = type;
    source.frequency.setValueAtTime(from, time);
    source.frequency.exponentialRampToValueAtTime(to, time + duration);
    volume.gain.setValueAtTime(0.001, time);
    volume.gain.linearRampToValueAtTime(level, time + 0.008);
    volume.gain.exponentialRampToValueAtTime(.001, time + duration);
    source.connect(volume).connect(audio.destination);
    source.start(time);
    source.stop(time + duration + .02);
  }

  function notify(message) {
    toast.textContent = message;
    toast.hidden = false;
    toastUntil = performance.now() + 2300;
  }

  function logStatus(message, tone, repeatKey = "") {
    const time = Math.floor(game.clock);
    const label = `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`;
    if (repeatKey && statusRows.at(-1)?.repeatKey === repeatKey) statusRows.pop();
    statusRows.push({ label, message, tone, repeatKey });
    if (statusRows.length > 4) statusRows.shift();
    statusFeed.innerHTML = statusRows.map(row => `<li class="${row.tone}"><time>${row.label}</time><span>${row.message}</span></li>`).join("");
  }

  const game = new globalThis.SentinelGame(Math.random, (type, detail) => {
    scene.handle(type, detail);
    play(type);
    if (type === "burst") {
      burstUntil = game.clock + 1.65;
      byId("streak-label").textContent = { gun: "扫射", cannon: "一炮", grenade: "手雷" }[detail.source];
      byId("streak-count").textContent = `${detail.count} 杀`;
      byId("streak-reward").textContent = `+${detail.coins} 金币`;
      streak.classList.remove("pop");
      requestAnimationFrame(() => { if (game.clock < burstUntil) streak.classList.add("pop"); });
    }
    if (type === "drop" && data.manualIds.includes(detail.id)) notify(`拾取 · ${data.items[detail.id].name} +1`);
    if (type === "item") {
      const restored = Object.entries(detail.restored).filter(([, amount]) => amount > .05).map(([key, amount]) => `${statNames[key]} +${Math.round(amount)}`).join(" · ");
      if (!data.manualIds.includes(detail.id)) {
        const mode = detail.automatic ? "自动" : "手动";
        logStatus(`${mode}使用${data.items[detail.id].name}${restored ? ` · ${restored}` : ""}`, "good");
      } else notify(`已使用 ${data.items[detail.id].name}`);
    }
    if (type === "event") notify(detail.name);
    if (type === "low") logStatus(`${statNames[detail.key]}偏低`, "warn");
    if (type === "status") logStatus(detail.active ? `出现${detail.label}${detail.noStock ? " · 缺对应补给" : ""}` : `${detail.label}解除`, detail.active ? "bad" : "good");
    if (type === "damage-pulse") {
      logStatus(`${detail.cause}${detail.multiple ? "等异常" : ""} · 生命 −${detail.amount.toFixed(1)}`, "bad", "damage");
      damagePulseUntil = performance.now() + 410;
    }
    if (type === "wall-hit" && detail.broken) notify("城墙破损 · 缺口处的僵尸将翻入");
    if (type === "wall-drop") notify(`城墙外层被啃掉 · 墙厚 Lv.${detail.before} → Lv.${detail.level}`);
    if (type === "explode" && performance.now() - lastExplosionNotice > 1600) {
      lastExplosionNotice = performance.now();
      notify(detail.protectedHit ? "防护披肩已挡下异常" : `翻墙自爆 · ${data.combatStatus[detail.key].label}`);
    }
    if (type === "purchase") {
      const unlocked = detail.kind === "gun" && [1, 3, 6, 9].includes(game.levels.gun);
      notify(unlocked ? `解锁 ${data.upgrades.gun.model(game.levels.gun)}` : detail.id ? `${detail.name} +1 · 已入库` : detail.name);
    }
    if (type === "wave" && detail.stipend) logStatus(`第 ${detail.wave - 1} 波津贴 +${detail.stipend} 金币`, "good");
    if (type === "wave" && detail.extraction) notify("撤离信号已亮起 · 可继续射击或撤离");
    else if (type === "wave" && detail.marketArrived) notify("黑市换货 · 商店已上新");
  });
  const scene = new globalThis.SentinelScene(canvas, game);

  function startWave() {
    unlockAudio();
    if (!game.startWave()) return;
    render();
    globalThis.scrollTo({ top: 0, behavior: "instant" });
  }

  function reset() {
    game.reset();
    scene.reset();
    resetPrompt = false;
    pausedForReset = false;
    toast.hidden = true;
    damagePulseUntil = 0;
    burstUntil = 0;
    statusRows.length = 0;
    statusFeed.innerHTML = "";
    render();
    globalThis.scrollTo({ top: 0, behavior: "instant" });
  }

  function requestReset() {
    pausedForReset = game.phase === "combat" && !game.paused;
    if (pausedForReset) game.togglePause();
    resetPrompt = true;
    render();
    globalThis.scrollTo({ top: 0, behavior: "instant" });
  }

  function cancelReset() {
    resetPrompt = false;
    if (pausedForReset) game.togglePause();
    pausedForReset = false;
    render();
  }

  const disabled = condition => condition ? " disabled" : "";
  const quiet = (label, action, value, inactive = false) => `<button class="quiet" type="button" data-action="${action}" data-value="${value}"${disabled(inactive)}>${label}</button>`;

  function renderShop() {
    const event = game.event && data.events[game.event.id];
    const layout = `${game.event?.id}:${game.event?.resolved}:${game.market.join()}`;
    if (shopLayout !== layout) {
      shopLayout = layout;
      const eventHtml = event ? `<section class="event-box"><h3>${event.name}</h3><p>${event.description}</p>${event.options && !game.event.resolved
        ? event.options.map((option, index) => quiet(option.label, "event", index)).join("") + quiet("略过", "event", -1)
        : event.options ? "<p>已处理</p>" : ""}</section>` : "";
      const upgrades = Object.entries(data.upgrades).map(([id, info]) => `
        <div class="shop-card upgrade-row"><div><strong>${info.name} <span class="price" data-level="${id}"></span></strong><p data-preview="${id}"></p></div>
        ${quiet("升级", "upgrade", id)}</div>`).join("");
      const itemCard = id => {
        const item = data.items[id];
        return `<button type="button" class="shop-card item-button" data-action="buy" data-value="${id}" title="购买后入库"><span class="item-line"><strong>${item.name}</strong><span class="price">${item.cost} ◈</span></span><span class="item-effect" data-item-info="${id}"></span></button>`;
      };
      const items = data.supplyIds.map(itemCard).join("");
      const tactical = data.tacticalStock.map(itemCard).join("");
      const market = game.market.length ? `<section class="shop-section market"><div class="section-head"><h3>黑市商人</h3></div><div class="shop-grid">${game.market.map(id => {
        const item = data.items[id];
        return `<div class="shop-card market-row"><div><strong>${item.name}</strong><p>${item.description}</p></div>${quiet(`${item.cost} ◈`, "buy", id)}</div>`;
      }).join("")}</div></section>` : "";
      shop.innerHTML = `
        <div class="shop-head"><div class="shop-title"><h2>军需商店</h2><span class="shop-time" id="shop-time"></span></div><strong id="shop-balance" class="shop-balance"></strong></div>
        <section class="shop-section"><div class="section-head"><h3>升级</h3>${quiet("维修", "repair", 0)}</div><div class="shop-grid">${upgrades}</div></section>
        <section class="shop-section"><div class="section-head"><h3>补给 · 低值自动用</h3></div><div class="shop-grid supplies">${items}</div></section>
        <section class="shop-section"><div class="section-head"><h3>战术道具</h3></div><div class="shop-grid supplies">${tactical}</div></section>
        ${market}${eventHtml}
        <section class="shop-section" id="withdraw" hidden>${quiet("撤离结算", "extract", 0)}</section>`;
    }

    byId("shop-time").textContent = game.phase === "combat" ? `下波 ${Math.ceil(data.waveDuration - game.waveClock)} 秒` : "战斗时营业";
    byId("shop-balance").textContent = `${game.coins} ◈`;
    byId("withdraw").hidden = !game.canExtract;
    for (const [id, upgrade] of Object.entries(data.upgrades)) {
      const current = game.levels[id];
      shop.querySelector(`[data-level="${id}"]`).textContent = `Lv.${current}`;
      const cannon = id === "gun" && upgrade.cannon(current);
      const stats = id === "gun" ? `${upgrade.model(current)} · 伤害 ${upgrade.damage(current)} → ${upgrade.damage(current + 1)} · ${upgrade.fireRate(current).toFixed(1)} 轮/秒${upgrade.rounds(current) > 1 ? ` · ${upgrade.rounds(current)} 发齐射` : ""}${upgrade.pierce(current) ? ` · 穿透 ${upgrade.pierce(current)} 只` : ""}${cannon ? ` · ${cannon.toFixed(1)} 秒/炮` : ""}`
        : id === "height" ? `攀爬耗时 +${upgrade.extra(current).toFixed(1)} → +${upgrade.extra(current + 1).toFixed(1)} 秒`
          : `耐久 ${upgrade.max(current)} → ${upgrade.max(current + 1)} · 翻墙后跑得更远`;
      const preview = shop.querySelector(`[data-preview="${id}"]`);
      preview.textContent = stats;
      if (id === "gun") preview.title = `穿甲 ${Math.round(upgrade.penetration(current) * 100)}%`;
    }
    for (const button of shop.querySelectorAll("button[data-action]")) {
      const { action, value } = button.dataset;
      let available = game.canShop;
      if (action === "upgrade") {
        const price = data.upgrades[value].price(game.levels[value]);
        button.textContent = `升级 · ${price} ◈`;
        button.setAttribute("aria-label", `升级${data.upgrades[value].name}，${price} 金币`);
        available &&= game.coins >= price;
      }
      if (action === "repair") {
        button.textContent = `维修 +${game.repairAmount} · 7 ◈`;
        available &&= game.coins >= 7 && game.wall < game.wallMax;
      }
      if (action === "buy") {
        available &&= game.inStock(value) && game.coins >= data.items[value].cost;
        if (data.items[value].market) button.textContent = game.inStock(value) ? `${data.items[value].cost} ◈` : "售罄";
        else shop.querySelector(`[data-item-info="${value}"]`).textContent = `库存 ${game.count(value)} · ${data.items[value].description}`;
      }
      if (action === "event") available &&= game.coins >= (event?.options?.[Number(value)]?.cost || 0);
      if (action === "extract") available = game.canExtract;
      button.disabled = !available;
    }
  }

  function renderModal() {
    const state = resetPrompt ? "reset" : game.paused ? "pause" : game.phase;
    if (state === lastModal) return;
    lastModal = state;
    let markup = "";
    const primary = (label, action) => `<button class="primary" type="button" data-action="${action}">${label}</button>`;
    const recap = `守过 ${game.wavesSurvived} 波 · 击杀 ${game.kills} · 最高 ${game.bestCombo} 连杀 · 收入 ${game.earned} 金币`;
    if (state === "reset") markup = `<h2>重新开始这局？</h2><p>当前波次和购买的升级将清空。</p><div class="modal-actions">${primary("重开", "reset")}${quiet("返回", "cancel", 0)}</div>`;
    if (state === "pause") markup = `<h2>防守暂停</h2><p>第 ${game.wave} 波 · ${game.kills} 击杀</p>${primary("继续防守", "pause")}`;
    if (state === "extracted") markup = `<h2>撤离成功</h2><p>${recap}</p>${primary("再守一局", "reset")}`;
    if (state === "defeat") markup = `<h2>哨兵倒下了</h2><p>${recap}<br>最后 5 秒主要扣血来源：${game.lastCause}</p>${primary("再守一局", "reset")}`;
    modal.hidden = !markup;
    modal.innerHTML = markup ? `<section class="modal-card" aria-label="游戏状态">${markup}</section>` : "";
  }

  function renderInventory() {
    const slotsDisabled = !game.canShop;
    const key = JSON.stringify([game.inventory, slotsDisabled]);
    if (key === lastInventory) return;
    lastInventory = key;
    belt.innerHTML = data.manualIds.map((id, index) => {
      const item = data.items[id];
      const count = game.count(id);
      const caption = `${item.name} · ${item.description} · 库存 ${count}`;
      return `<button type="button" class="slot${count ? "" : " empty"}" data-slot="${index}" title="${caption}" aria-label="${caption}"${disabled(!count || slotsDisabled)}><kbd>${index + 1}</kbd><span>${stockNames[id]}</span><strong>${count}</strong></button>`;
    }).join("");
    const otherSupplies = Object.keys(game.inventory).filter(id => !data.manualIds.includes(id) && !data.supplyIds.includes(id) && game.count(id));
    supplyCounts.innerHTML = [...data.supplyIds, ...otherSupplies].map(id => {
      const item = data.items[id];
      const count = game.count(id);
      const trigger = item.clear ? "生命危急时自动使用" : `对应资源降到 ${data.autoThreshold} 时自动使用`;
      return `<button type="button" class="supply-count" data-supply="${id}" title="${item.description} · ${trigger}" aria-label="使用${item.name}，库存 ${count}"${disabled(!count || slotsDisabled)}>${item.name}<strong>×${count}</strong></button>`;
    }).join("");
  }

  function render() {
    const phase = game.phase;
    const upcoming = phase === "ready";
    const shownWave = game.wave || 1;
    const weather = game.weather;
    byId("wave-number").textContent = String(shownWave).padStart(2, "0");
    byId("wave-limit").textContent = shownWave > 12 ? " / ∞" : " / 12";
    byId("wave-state").textContent = { ready: "待命", combat: game.paused ? "已暂停" : game.canExtract ? "撤离就绪" : "尸潮持续涌入", defeat: "防守结束", extracted: "已撤离" }[phase];
    waveMarkers.forEach((element, index) => {
      const wave = index + 1;
      element.classList.toggle("checkpoint", wave % 3 === 0);
      element.classList.toggle("passed", wave <= game.wavesSurvived);
      element.classList.toggle("current", wave === shownWave && wave > game.wavesSurvived);
    });
    byId("weather-label").textContent = upcoming ? "天气预报" : "环境气温";
    byId("weather-name").textContent = weather.name;
    byId("temperature").textContent = weather.temperature;
    byId("weather-note").textContent = `每 40 秒消耗 ${Math.round(game.warmthDrain)} 点体温`;
    byId("coins").textContent = game.coins;
    byId("wall-name").textContent = `墙厚 Lv.${game.levels.thickness}`;
    byId("wall-value").textContent = `${Math.ceil(game.wall)} / ${game.wallMax}`;
    byId("wall-meter").style.width = `${100 * game.wall / game.wallMax}%`;
    const layerLabel = byId("wall-layer");
    layerLabel.hidden = game.levels.thickness === 0;
    layerLabel.textContent = `外层 ${Math.ceil(game.outerLayer)} / ${game.layerMax(game.levels.thickness)} · 耗尽掉级`;
    byId("wall-info").classList.toggle("danger", game.broken || game.wallAttackers > 0);
    fieldState.hidden = phase !== "combat";
    const event = game.event && data.events[game.event.id];
    const eventLabel = game.flareTimer > 0 ? ` · 照明 ${Math.ceil(game.flareTimer)}秒` : phase === "combat" && event?.duration && game.eventActive(game.event.id) ? ` · ${event.name}` : "";
    fieldState.textContent = `${game.kills} 击杀${game.wallAttackers ? ` · ${game.wallAttackers} 在啃墙` : ""}${game.broken ? " · 城墙破损" : ""}${eventLabel}`;
    streak.hidden = phase !== "combat" || game.clock >= burstUntil;
    field.classList.toggle("wounded", game.stats.health < 42 && phase === "combat");
    const statuses = game.statuses();
    statusConsole.hidden = phase === "ready";
    statusConsole.classList.toggle("hazard", statuses.length > 0);
    statusRate.textContent = statuses.length ? `−${game.statusDamage.toFixed(1)} 生命/秒` : game.rallyTimer > 0 ? "击杀回命" : "稳定";
    statusActive.hidden = !statuses.length;
    const active = statuses.map(status => `${status.label}${status.time ? ` ${Math.ceil(status.time)}秒` : ""}`).join("|");
    if (active !== lastActive) {
      lastActive = active;
      statusActive.innerHTML = active ? active.split("|").map(label => `<span>${label}</span>`).join("") : "";
    }
    for (const { cell, key, text, bar } of statCells) {
      const value = game.stats[key];
      const drain = key === "warmth" ? game.warmthDrain : data.resourceDrain[key];
      if (drain !== undefined) cell.title = `每 40 秒消耗 ${Math.round(drain)} 点 · 25 点触发异常`;
      text.textContent = Math.ceil(value);
      bar.style.width = `${value}%`;
      cell.classList.toggle("low", value < 35);
      cell.classList.toggle("rally", key === "health" && game.rallyTimer > 0);
      cell.classList.toggle("taking-damage", key === "health" && performance.now() < damagePulseUntil);
    }
    pauseButton.disabled = phase !== "combat" || resetPrompt;
    pauseButton.textContent = game.paused ? "继续" : "暂停";
    resetButton.disabled = phase === "ready" || resetPrompt;
    soundButton.textContent = `音效 ${soundOn ? "开" : "关"}`;
    soundButton.setAttribute("aria-pressed", String(soundOn));
    intro.hidden = phase !== "ready";
    renderInventory();
    renderModal();
    renderShop();
  }

  function useSlot(index) {
    if (game.useItem(index)) render();
    else if (data.manualIds[index] === "grenade" && game.canShop && game.count("grenade")) notify("还没有可投掷的目标");
  }

  function act(event) {
    const button = event.target.closest("button[data-action]");
    if (!button || button.disabled) return;
    const { action, value } = button.dataset;
    unlockAudio();
    if (action === "reset") return reset();
    if (action === "cancel") return cancelReset();
    if (action === "pause") game.togglePause();
    if (action === "extract") game.extract();
    if (action === "event") game.chooseEvent(Number(value));
    if (action === "upgrade") game.upgrade(value);
    if (action === "repair") game.buyRepair();
    if (action === "buy") game.buyItem(value);
    render();
  }

  byId("start-button").addEventListener("click", startWave);
  pauseButton.addEventListener("click", () => { game.togglePause(); render(); });
  resetButton.addEventListener("click", requestReset);
  soundButton.addEventListener("click", () => { soundOn = !soundOn; unlockAudio(); render(); });
  for (const node of [shop, modal]) node.addEventListener("click", act);
  belt.addEventListener("click", event => {
    const button = event.target.closest("button[data-slot]");
    if (button && !button.disabled) useSlot(Number(button.dataset.slot));
  });
  supplyCounts.addEventListener("click", event => {
    const button = event.target.closest("button[data-supply]");
    if (button && !button.disabled && game.consume(button.dataset.supply)) render();
  });
  canvas.addEventListener("pointerdown", event => {
    if (game.phase !== "combat" || game.paused || event.button !== 0 || !event.isPrimary) return;
    canvasPress = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointerup", event => {
    if (!canvasPress || canvasPress.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - canvasPress.x, event.clientY - canvasPress.y);
    canvasPress = null;
    if (moved > 13 || game.phase !== "combat" || game.paused) return;
    const enemy = scene.targetAt(event.clientX, event.clientY, event.pointerType === "touch");
    game.focus = enemy && game.canTarget(enemy, true) ? enemy.id : null;
  });
  canvas.addEventListener("pointercancel", event => { if (canvasPress?.id === event.pointerId) canvasPress = null; });
  document.addEventListener("keydown", event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^[1-6]$/.test(event.key) && !resetPrompt) {
      event.preventDefault();
      useSlot(Number(event.key) - 1);
    }
    if (event.code === "KeyF" && !resetPrompt && game.upgrade("gun")) {
      event.preventDefault();
      render();
    }
    if (event.key === "Escape" && resetPrompt) cancelReset();
    else if (event.code === "Space" && !resetPrompt && !event.target.closest?.("button[data-supply]") && (game.phase === "combat" || !event.target.closest?.("button, a"))) {
      event.preventDefault();
      if (game.phase === "combat") { game.togglePause(); render(); }
      else if (game.phase === "ready") startWave();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.phase === "combat" && !game.paused) { game.togglePause(); render(); }
  });

  function frame(time) {
    const dt = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0;
    lastTime = time;
    const before = game.phase;
    game.step(dt);
    scene.draw(dt);
    if (time > toastUntil && !toast.hidden) toast.hidden = true;
    if (game.phase !== before || time - lastUpdate > 100) {
      render();
      lastUpdate = time;
    }
    requestAnimationFrame(frame);
  }

  render();
  requestAnimationFrame(frame);
})();
