"use strict";

const assert = require("node:assert/strict");
require("../data.js");
require("../game.js");

const data = globalThis.SentinelData;
const { wall } = data.world;
const initialGun = { ...data.upgrades.gun };
const waves = [18, 22, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44];
const rounds = 12;
const tick = .05;
const epsilon = 1e-8;
const dateIndependentSeed = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const lane = { hit: 4, climb: 3.2, speed: 145, hp: 20, interval: 1.2, coins: 2, kind: "walker", status: "bleed" };
const status = { bleed: { rate: 1.1, duration: 6 }, infection: { rate: 1.5, duration: 8 }, frost: { rate: 1.25, duration: 6 } };
const base = {
  duration: 22, threat: [1.5, 5, 2, 24, .4], stipend: 8, ambientCoin: 2,
  deck: {
    line: { price: 12, wait: 3, wave: 1, units: ["walker", "walker", "climber", "walker", "climber", "walker"] },
    stealth: { price: 20, wait: 7, wave: 2, units: ["toxic", "toxic", "toxic"] },
    giant: { price: 32, wait: 12, wave: 3, units: ["heavy"] }
  },
  units: {
    walker: lane,
    climber: { ...lane, hit: 0, kind: "climber" },
    toxic: { hp: 28, speed: 178, climb: 2.4, coins: 5, status: "infection" },
    heavy: { hp: 156, speed: 108, hit: 12, interval: 1.45, direct: 8, coins: 8, status: "frost" }
  },
  attackPrices: { fire: [30, 50, 80, 115], hp: [32, 52, 82, 120], speed: [26, 45, 72, 105] },
  attackLevels: { fire: [0, .14, .30, .48, .70], hp: [0, .18, .40, .66, .95], speed: [0, .06, .13, .20, .28] },
  gunPrice: [20, 33, 49, 68, 90, 115, 145, 180, 220], gunScale: 1,
  wallPrice: [18, 34, 55, 80], repair: [35, 7, 2.5], armor: [8, 12, 24],
  grenadePrice: 20, grenadePower: [130, 1.45], medkitPrice: 12, giantEntrance: 1170, troopEntrance: 1160, warning: .06, stealthReveal: 268,
  healCap: Infinity, baseScale: 1
};
const proposed = {
  ...base, threat: [1.65, 5, 2, 20, .35], incomeByStage: [1.65, 2.4, 3.05, 3.65], ambientCoin: 1,
  deck: {
    ...base.deck,
    line: { ...base.deck.line, price: 11 },
    stealth: { ...base.deck.stealth, price: 18, units: Array(9).fill("toxic") },
    giant: { ...base.deck.giant, price: 28, wait: 8 }
  },
  units: {
    ...base.units,
    toxic: { ...base.units.toxic, hp: 62, speed: 186, climb: 1.55, direct: 12 },
    heavy: { ...base.units.heavy, hp: 410, speed: 128, hit: 27, interval: 1.2, shell: .63 }
  },
  healthRamp: { heavy: [3, 17, 140], toxic: [2, 8, 65] }, stealthCount: [3, 5, 7, 9],
  gunDamage: [10, 14, 17, 18, 21, 24, 27, 31, 35, 41], gunRate: [4.5, 4.9, 5.3, 5.8, 6.1, 6.5, 6.8, 7.1, 7.4, 7.7],
  grenadePrice: 25, grenadePower: [80, .85], medkitPrice: 18, repair: [28, 11, 5],
  giantEntrance: wall + 130, troopEntrance: wall + 188, warning: .85, squadSpacing: .065, stealthReveal: 125,
  roofSpeed: 168, fuse: { heavy: .75, toxic: .60, climber: .83 }, healCap: .24,
  attackPrices: { fire: [26, 44, 70, 100], hp: [32, 52, 82, 120], speed: [22, 38, 62, 92] }
};

const balanced = {
  ...proposed,
  incomeByStage: [1.9, 2.55, 3.0, 3.55],
  breachDirect: { walker: 4, climber: 3, toxic: 9, heavy: 18 },
  speedClimbScale: 1,
  speedEvasion: 1.4,
  collapseTime: 6,
  fogDuration: 3,
  attackerCooldown: .9,
  flareCost: 9, flareDuration: 9,
  cloakCost: 11,
  roofSpeed: 190,
  healthRamp: { heavy: [3, 22, 180], toxic: [2, 9, 70] },
  stealthCount: [3, 6, 8, 10],
  units: {
    ...proposed.units,
    heavy: { ...proposed.units.heavy, hp: 900, hit: 46, interval: 1.1, shell: .55, direct: 10 },
    toxic: { ...proposed.units.toxic, hp: 110, climb: 1.3, direct: 14 }
  }
};

// Reuse the game's shooting, weapon targeting, wall layers, inventory and effects.
// The overrides below stand in for the online mode that has yet to be implemented.
class BalanceMatch extends globalThis.SentinelGame {
  constructor(rules, seed) {
    super(dateIndependentSeed(seed));
    this.rules = rules;
    this.threat = 30;
    this.paidThreat = 0;
    this.rawThreat = 0;
    this.statsLog = { damageThreat: 0, wall: 0, hp: 0, environment: 0, destroyed: 0, deployments: 0, buys: 0, dropSpent: 0,
      medkits: 0, threatWave: [], minHp: 100, nearDeath: 0, weaponAt: {}, attackingItems: {}, defendingItems: {}, unitSpent: {}, unitWall: {}, unitHp: {},
      collapse: 0, collapseWins: 0 };
    this.attackLevels = { fire: 0, hp: 0, speed: 0 };
    this.orderTimes = { giant: 0, line: 0, stealth: 0 };
    this.ailmentOrigin = {};
    this.nextOrder = 0;
    this.nextRepair = 0;
    this.attackerTactical = 0;
    this.defenderTactical = 0;
    this.cover = false;
    this.dash = false;
    this.reinforce = false;
    this.fogUntil = 0;
    this.attackMarket = new Set();
    this.inventory = { flare: 1, grenade: 1 };
    this.emit = (type, detail) => {
      if (type === "purchase" && detail.kind === "gun") this.statsLog.weaponAt[this.levels.gun] = this.clock;
      if (type !== "item") return;
      this.statsLog.defendingItems[detail.id] = (this.statsLog.defendingItems[detail.id] || 0) + 1;
      if (detail.id === "medkit" || detail.id === "serum") this.statsLog.medkits++;
    };
  }

  get aimRange() { return super.aimRange * (this.clock < this.fogUntil && !this.flareTimer ? .80 : 1); }

  canTarget(enemy, manual = false) {
    if (manual) return enemy.health > 0 && enemy.x <= wall + 380 + (this.flareTimer > 0 ? 145 : 0);
    return super.canTarget(enemy);
  }

  fuseDuration(enemy) { return this.rules.fuse?.[enemy.kind] ?? super.fuseDuration(enemy); }

  veiled(enemy) {
    return enemy.kind === "toxic" && !this.flareTimer && enemy.phase === "walk" && enemy.x > wall + this.rules.stealthReveal;
  }

  advanceWave() {
    this.wavesSurvived = this.wave;
    if (this.wave) {
      this.statsLog.threatWave.push(this.paidThreat);
      this.credit(this.rules.stipend);
    }
    if (this.wave >= rounds) { this.phase = "extracted"; return; }
    this.wave++;
    this.waveClock = 0;
    this.rawThreat = 0;
    this.paidThreat = 0;
    if (this.wavesSurvived && this.wavesSurvived % 3 === 0) {
      const pickTwo = ids => { const omitted = Math.floor(this.random() * ids.length); return ids.filter((_, i) => i !== omitted); };
      this.market = pickTwo(["cloak", "heater", "serum"]);
      this.marketSold.clear();
      this.attackMarket = new Set(pickTwo(["reset", "reinforce", "unfreeze"]));
    }
    const total = Math.round(waves[this.wave - 1] * this.rules.baseScale);
    const carry = this.spawnQueue.filter(entry => entry.paid).map(entry => ({ ...entry, at: entry.at - this.rules.duration }));
    const skeleton = Array.from({ length: total }, (_, index) => {
      const thin = this.wave >= 4 && index % 8 >= 5;
      const spread = thin ? (index % 8 - 5) * .68 : 0;
      return { kind: index % 3 === 2 ? "climber" : "walker", at: .12 + (index - spread) * (21.5 / total),
        x: this.wave === 1 && index < 3 ? 770 + index * 20 : 1155 + this.random() * 45, thin };
    });
    this.spawnQueue = [...carry, ...skeleton].sort((a, b) => a.at - b.at);
  }

  spawn(entry) {
    const { fire, hp, speed } = this.attackLevels;
    const levels = this.rules.attackLevels;
    const type = this.rules.units[entry.kind];
    const growth = this.rules.healthRamp?.[entry.kind];
    const stage = growth ? Math.max(0, this.wave - growth[0]) : 0;
    const initialHealth = type.hp + (growth ? Math.min(growth[2], stage * growth[1]) : 0);
    const health = initialHealth * (1 + levels.hp[hp]) * (entry.thin ? .60 : 1);
    this.enemies.push({ ...entry, id: this.nextEnemy++, health, maxHealth: health, lane: this.random() * 22 - 11, phase: "walk", timer: 0,
      age: 0, freeze: 0, hit: 0, armor: 0, shell: type.shell || 0, fire: 1 + levels.fire[fire], speed: levels.speed[speed],
      shield: entry.cover ? this.rules.armor[entry.kind === "heavy" ? 2 : entry.kind === "toxic" ? 1 : 0] : 0,
      coins: entry.paid ? type.coins : this.rules.ambientCoin, team: entry.team || "base" });
  }

  income(raw) {
    const [, , , threshold, after] = this.rules.threat;
    const full = Math.min(raw, Math.max(0, threshold - this.rawThreat));
    const value = full + (raw - full) * after;
    this.rawThreat += raw;
    this.paidThreat += value;
    this.statsLog.damageThreat += value;
    this.threat += value;
  }

  damageWall(amount, enemy) {
    const before = this.wall;
    const wasBroken = this.broken;
    super.damageWall(amount, enemy);
    const actual = before - this.wall;
    this.statsLog.wall += actual;
    this.statsLog.unitWall[enemy.kind] = (this.statsLog.unitWall[enemy.kind] || 0) + actual;
    if (!wasBroken && this.broken) this.statsLog.destroyed++;
    this.income(actual / this.rules.threat[1]);
  }

  hurtPlayer(amount, zombieShare) {
    const actual = Math.min(amount, this.stats.health);
    const credited = actual * zombieShare;
    this.stats.health -= actual;
    this.statsLog.hp += credited;
    this.statsLog.environment += actual - credited;
    this.income(credited / this.rules.threat[2]);
    return actual;
  }

  moveEnemy(enemy, dt) {
    enemy.age += dt;
    if (enemy.freeze > 0) { enemy.freeze = Math.max(0, enemy.freeze - dt); return; }
    const type = this.rules.units[enemy.kind];
    if (enemy.phase === "walk") {
      const dash = enemy.dash && enemy.age <= 4 ? .30 : 0;
      enemy.x -= type.speed * (1 + enemy.speed + dash) * dt;
      if (enemy.x > wall + 15) return;
      enemy.x = wall + 15;
      enemy.phase = this.broken ? "breach" : type.hit ? "attack" : "climb";
      enemy.timer = 0;
    } else if (enemy.phase === "attack") {
      if (this.broken) { enemy.phase = "breach"; enemy.timer = 0; return; }
      enemy.timer += dt;
      const firstWindup = type.kind === "walker" ? .4 : Math.min(.9, type.interval);
      const time = enemy.attacked ? type.interval : firstWindup;
      if (enemy.timer + epsilon >= time) {
        enemy.timer -= time;
        enemy.attacked = true;
        this.damageWall(type.hit * enemy.fire * this.weather.wallDamage * (enemy.siegeUntil > this.clock ? 1.45 : 1), enemy);
      }
    } else if (enemy.phase === "climb") {
      const seconds = type.climb + data.upgrades.height.extra(this.levels.height);
      enemy.timer += dt * this.weather.climbSpeed * (1 + enemy.speed * (this.rules.speedClimbScale ?? .5)) / seconds;
      if (enemy.timer >= 1) { enemy.phase = "parapet"; enemy.x = wall + 7; enemy.timer = 0; }
    } else if (enemy.phase === "parapet" || enemy.phase === "breach") {
      const onTop = enemy.phase === "parapet";
      enemy.x -= (onTop ? this.rules.roofSpeed ?? 86 : 53) * (1 + enemy.speed) * dt;
      if (enemy.x <= this.defenderX + 16) this.beginFuse(enemy, onTop ? "climb" : "breach");
    } else if (enemy.phase === "fuse") {
      enemy.timer += dt;
      if (enemy.timer >= this.fuseDuration(enemy)) this.explode(enemy);
    }
  }

  explode(enemy) {
    enemy.health = 0;
    this.breaches++;
    const type = this.rules.units[enemy.kind];
    const direct = enemy.entry === "breach" ? (this.rules.breachDirect?.[enemy.kind] ?? type.direct ?? 0) : (type.direct ?? 0);
    if (direct) {
      const actual = this.hurtPlayer(direct * enemy.fire, 1);
      this.statsLog.unitHp[enemy.kind] = (this.statsLog.unitHp[enemy.kind] || 0) + actual;
    }
    if (this.cloak > 0) { this.cloak = 0; return; }
    this.combatAilments[type.status] = status[type.status].duration;
    this.ailmentOrigin[type.status] = enemy;
  }

  statuses() {
    return super.statuses().map(s => status[s.key] ? { ...s, rate: status[s.key].rate * (this.ailmentOrigin[s.key]?.fire || 1) } : s);
  }

  drain(dt) {
    this.recover({ food: -data.resourceDrain.food * dt / 40, water: -data.resourceDrain.water * dt / 40, warmth: -this.warmthDrain * dt / 40 });
    const active = this.statuses();
    const total = active.reduce((sum, s) => sum + s.rate, 0);
    if (total > 0 && this.stats.health > 0) {
      const hostile = active.filter(s => status[s.key]);
      const share = hostile.reduce((sum, s) => sum + s.rate, 0) / total;
      const actual = this.hurtPlayer(Math.min(this.currentDamageCap, total) * dt, share);
      for (const effect of hostile) {
        const kind = this.ailmentOrigin[effect.key].kind;
        this.statsLog.unitHp[kind] = (this.statsLog.unitHp[kind] || 0) + actual * effect.rate / total;
      }
    }
    for (const key of Object.keys(this.combatAilments)) {
      this.combatAilments[key] -= dt;
      if (this.combatAilments[key] <= 0) this.endCombatAilment(key);
    }
  }

  hit(enemy, damage, source = "gun") {
    if (this.stats.health <= 0) return false;
    if (source === "gun" && enemy.speed > 0 && this.rules.speedEvasion && this.random() < enemy.speed * this.rules.speedEvasion) return false;
    if (enemy.shield > 0 && enemy.age <= 7) {
      const stopped = Math.min(enemy.shield, damage);
      enemy.shield -= stopped;
      damage -= stopped;
    }
    const health = this.stats.health;
    const killed = this.kills;
    const result = super.hit(enemy, damage, source);
    if (this.kills > killed) {
      this.credit(enemy.coins - data.enemies[enemy.kind].coins);
      this.stats.health = Math.min(this.stats.health, health + this.rules.healCap);
    }
    return result;
  }

  rewardBurst() {}
  drop() {}
  autoResupply(dt) { if (this.stats.health > 0) super.autoResupply(dt); }
  get repairAmount() { return this.rules.repair[0]; }

  buyRepair() {
    if (this.clock + epsilon < this.nextRepair || this.wall === this.wallMax || !this.pay(this.rules.repair[1])) return false;
    this.repair(this.repairAmount);
    this.nextRepair = this.clock + this.rules.repair[2];
    return true;
  }

  applyItem(id, target) {
    super.applyItem(id, target);
    if (id === "flare") { this.fogUntil = 0; this.flareTimer = this.rules.flareDuration ?? 8; }
    if (id === "grenade") this.throws.at(-1).power = this.rules.grenadePower[0] + this.rules.grenadePower[1] * data.upgrades.gun.damage(this.levels.gun);
  }

  canDeploy(key) {
    const card = this.rules.deck[key];
    const giants = this.enemies.filter(e => e.kind === "heavy").length;
    return this.wave >= card.wave && this.threat + epsilon >= card.price && this.clock + epsilon >= Math.max(this.orderTimes[key], this.nextOrder)
      && (key !== "giant" || giants + this.spawnQueue.filter(e => e.kind === "heavy").length < 2);
  }

  deploy(key) {
    if (!this.canDeploy(key)) return false;
    const { price, wait, units } = this.rules.deck[key];
    this.threat -= price;
    this.statsLog.unitSpent[key] = (this.statsLog.unitSpent[key] || 0) + price;
    this.orderTimes[key] = this.clock + wait;
    this.nextOrder = this.clock + 1.5;
    const number = key === "stealth" && this.rules.stealthCount ? this.rules.stealthCount[Math.floor((this.wave - 1) / 3)] : units.length;
    const group = key === "line" && this.reinforce ? [...units, "walker", "walker"] : units.slice(0, number);
    const team = `${key}-${this.statsLog.deployments++}`;
    for (const [i, kind] of group.entries()) {
      // Use a near-entry position for the adjusted giant to model a fully visible, pre-warned entrance.
      const x = kind === "heavy" ? this.rules.giantEntrance : this.rules.troopEntrance + i * 7;
      this.spawnQueue.push({ kind, team, x, at: this.waveClock + this.rules.warning + i * (this.rules.squadSpacing ?? .13), paid: true, cover: this.cover, dash: this.dash });
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.cover = this.dash = false;
    if (key === "line") this.reinforce = false;
    return true;
  }

  attackUpgrade(name) {
    const price = this.rules.attackPrices[name][this.attackLevels[name]];
    if (!price || this.threat + epsilon < price) return false;
    this.threat -= price;
    this.attackLevels[name]++;
    this.statsLog.buys++;
    return true;
  }

  attackItem(id, target) {
    const price = { cover: 14, dash: 11, fog: 16, siege: 17, reset: 19, reinforce: 17, unfreeze: 14 }[id];
    const market = ["reset", "reinforce", "unfreeze"].includes(id);
    if (this.threat + epsilon < price || this.clock < this.attackerTactical || (market && !this.attackMarket.has(id))) return false;
    if ((id === "cover" && this.cover) || (id === "dash" && this.dash) || (id === "fog" && this.flareTimer > 0) || (id === "reinforce" && this.reinforce)) return false;
    if (id === "siege" && !target) return false;
    if (id === "unfreeze" && !target?.freeze) return false;
    if (id === "reset" && this.orderTimes[target] <= this.clock) return false;
    this.threat -= price;
    this.statsLog.dropSpent += price;
    this.statsLog.attackingItems[id] = (this.statsLog.attackingItems[id] || 0) + 1;
    this.attackerTactical = this.clock + (this.rules.attackerCooldown ?? .6);
    if (market) this.attackMarket.delete(id);
    if (id === "siege") target.siegeUntil = this.clock + 6;
    if (id === "fog") this.fogUntil = this.clock + (this.rules.fogDuration ?? 5);
    if (id === "reset") this.orderTimes[target] = this.clock;
    if (id === "unfreeze") this.enemies.filter(e => e.team === target.team).forEach(e => { e.freeze = Math.max(0, e.freeze - 1); });
    if (["cover", "dash", "reinforce"].includes(id)) this[id] = true;
    return true;
  }

  step(dt) {
    const rate = this.rules.incomeByStage?.[Math.floor((this.wave - 1) / 3)] ?? this.rules.threat[0];
    this.threat += rate * dt;
    super.step(dt);
    this.statsLog.minHp = Math.min(this.statsLog.minHp, this.stats.health);
    if (this.stats.health < 25) this.statsLog.nearDeath += dt;
    if (this.phase === "combat" && this.rules.collapseTime) {
      const intruders = this.enemies.some(e => e.phase === "breach" || (e.phase === "fuse" && e.entry === "breach"));
      if (this.broken && intruders) {
        this.statsLog.collapse += dt;
        if (this.statsLog.collapse >= this.rules.collapseTime) {
          this.statsLog.collapseWins++;
          this.lastCause = "前线崩溃";
          this.phase = "defeat";
          this.emit("defeat", { cause: this.lastCause });
        }
      } else {
        this.statsLog.collapse = Math.max(0, this.statsLog.collapse - dt * .5);
      }
    }
  }

  snapshot() {
    return {
      phase: this.phase,
      wave: this.wave,
      clock: this.clock,
      waveClock: this.waveClock,
      win: this.phase === "defeat",
      cause: this.lastCause,
      defender: {
        stats: { ...this.stats },
        levels: { ...this.levels },
        coins: this.coins,
        wall: this.wall,
        wallMax: this.wallMax,
        wallLayers: [...this.wallLayers],
        broken: this.broken,
        inventory: { ...this.inventory },
        market: [...this.market],
        focus: this.focus,
        ammo: this.ammo,
        heater: this.heater,
        cloak: this.cloak,
        flareTimer: this.flareTimer,
        weatherId: this.weatherId,
        combatAilments: { ...this.combatAilments },
        resourceAilments: { ...this.resourceAilments }
      },
      attacker: {
        threat: this.threat,
        deployments: this.statsLog.deployments,
        attackLevels: { ...this.attackLevels },
        orderTimes: { ...this.orderTimes },
        cover: this.cover,
        dash: this.dash,
        reinforce: this.reinforce,
        fogUntil: this.fogUntil,
        attackMarket: [...this.attackMarket]
      },
      enemies: this.enemies.map(enemy => ({
        id: enemy.id,
        kind: enemy.kind,
        team: enemy.team,
        x: enemy.x,
        lane: enemy.lane,
        phase: enemy.phase,
        timer: enemy.timer,
        health: enemy.health,
        maxHealth: enemy.maxHealth,
        armor: enemy.armor,
        shield: enemy.shield,
        freeze: enemy.freeze,
        hit: enemy.hit,
        age: enemy.age,
        entry: enemy.entry,
        coins: enemy.coins
      }))
    };
  }
}

function attackStrategy(match, policy) {
  const { wave, threat, clock, enemies, attackLevels, rules } = match;
  const priority = { siege: "fire", survival: "hp", chase: "speed", combo: "hp" }[policy];
  const upgradeCaps = { siege: 3, survival: 3, chase: 3, combo: 2 };
  const tier = attackLevels[priority];
  if (tier < upgradeCaps[policy] && wave >= [2, 5, 9][tier]) {
    if (match.attackUpgrade(priority)) return;
    // Bank for a chosen upgrade instead of letting the recurring cheap card empty the wallet.
    if (wave <= [2, 6, 9][tier]) return;
  }
  const giant = enemies.find(e => e.kind === "heavy" && e.health > 0 && e.x < 850);
  const frozen = enemies.find(e => e.paid && e.freeze > 1.15 && e.x < 700);
  if (policy === "combo" && wave >= 3) {
    if (frozen && match.threat > 30) match.attackItem("unfreeze", frozen);
    if (giant && giant.x < 590 && threat > 40) match.attackItem("fog");
    if (giant && giant.phase === "attack" && threat > 46) match.attackItem("siege", giant);
    if (giant && giant.x < 620 && match.canDeploy("stealth") && threat > rules.deck.stealth.price + 15) match.attackItem("dash");
    if (giant && giant.x < 700 && match.deploy("stealth")) return;
    if (!giant && match.canDeploy("giant")) {
      if (threat > 47) match.attackItem("cover");
      if (match.deploy("giant")) return;
    }
    if (threat > 52 && clock < match.orderTimes.giant && !giant) match.attackItem("reset", "giant");
    if (giant && threat > 42) match.attackItem("reinforce");
    if (giant || threat >= 44) match.deploy("line");
    return;
  }
  if (wave >= 3 && giant && giant.x < 625 && policy !== "chase") {
    if (policy === "siege" && giant.phase === "attack" && threat > 45 && !giant.siegeUntil) match.attackItem("siege", giant);
    if (policy === "survival" && threat > rules.deck.stealth.price + 17 && !match.cover && match.canDeploy("stealth")) match.attackItem("cover");
    if (match.deploy("stealth")) return;
  }
  if (policy === "chase" && wave >= 3 && !giant && wave % 3 !== 2 && !match.canDeploy("stealth") && threat > rules.deck.giant.price + 6) {
    if (match.deploy("giant")) return;
  }
  const order = policy === "chase" ? ["stealth", "line", "giant"] : ["giant", "line", "stealth"];
  for (const key of order) {
    if (key === "line" && wave >= 3 && policy !== "chase" && !giant && threat < rules.deck.giant.price + rules.deck.line.price) continue;
    if (key === "line" && policy === "chase" && wave >= 2 && threat < rules.deck.stealth.price + 5) continue;
    if (match.deploy(key)) return;
  }
}

function defendStrategy(match, policy) {
  const { health, warmth, food, water } = match.stats;
  const { gun, height, thickness } = match.levels;
  for (const [item, value] of [["ration", food], ["water", water], ["warmer", warmth], ["medkit", health]]) {
    if (value < (item === "medkit" ? 51 : 31) && match.count(item) < 1) match.buyItem(item);
  }
  const live = match.enemies.filter(e => e.health > 0);
  const crowded = live.filter(e => e.paid && e.x <= wall + 325).length;
  const giant = live.find(e => e.kind === "heavy" && e.x <= wall + 320);
  const rush = live.filter(e => e.phase === "parapet" || e.phase === "breach" || e.phase === "fuse").length;
  const invisible = live.filter(e => e.kind === "toxic" && e.x <= wall + 420).length;
  const fortifier = policy === "thickness" || policy === "height";
  if (match.wall < (fortifier ? .68 : .34) * match.wallMax && (fortifier || match.wallAttackers || match.broken)) match.buyRepair();
  if (match.clock >= match.defenderTactical) {
    let item;
    if ((invisible >= 2 || match.fogUntil > match.clock) && match.flareTimer < .2) item = "flare";
    else if (rush >= 3) item = "shock";
    else if (crowded >= (policy === "tactics" ? 4 : 7) || giant?.phase === "attack") item = "grenade";
    else if (policy === "tactics" && crowded >= 3 && match.ammo < .2) item = "ammo";
    if (item && !match.count(item) && (item === "flare" || policy === "tactics" || match.coins >= data.items[item].cost + 24)) match.buyItem(item);
    if (item && match.consume(item)) match.defenderTactical = match.clock + .6;
  }
  if (health <= 56 && match.market.includes("serum") && !match.count("serum")) match.buyItem("serum");
  if (warmth <= 22 && match.market.includes("heater") && !match.heater) {
    if (match.buyItem("heater")) match.consume("heater");
  }
  if (policy === "tactics" && match.market.includes("cloak") && (rush || health < 65) && !match.cloak) {
    if (match.buyItem("cloak")) match.consume("cloak");
  }
  if (gun < 1) { match.upgrade("gun"); return; }
  if (policy === "height" && height < Math.min(3, gun)) { if (match.upgrade("height")) return; }
  if (policy === "thickness" && thickness < Math.min(3, gun)) { if (match.upgrade("thickness")) return; }
  if (policy === "tactics" && gun >= 3 && match.coins < 34) return;
  if (policy === "gun" && match.coins >= 28 && giant && giant.phase === "attack") match.focus = giant.id;
  match.upgrade("gun");
}

function configure(rules) {
  data.waveDuration = rules.duration;
  data.upgrades.gun.price = level => rules.gunPrice[level] ?? Infinity;
  data.upgrades.gun.damage = level => rules.gunDamage?.[level] ?? initialGun.damage(level) * rules.gunScale;
  data.upgrades.gun.fireRate = level => rules.gunRate?.[level] ?? initialGun.fireRate(level);
  data.upgrades.height.price = level => rules.wallPrice[level] ?? Infinity;
  data.upgrades.height.extra = level => level * .45;
  data.upgrades.thickness.price = data.upgrades.height.price;
  data.upgrades.thickness.max = level => [100, 135, 180, 235, 300][level];
  data.items.grenade.cost = rules.grenadePrice;
  data.items.medkit.cost = rules.medkitPrice;
  data.items.flare.cost = rules.flareCost ?? data.items.flare.cost;
  data.items.cloak.cost = rules.cloakCost ?? data.items.cloak.cost;
}

function play(rules, seed, offense, defense) {
  const match = new BalanceMatch(rules, seed);
  match.startWave();
  let nextAttack = 0, nextDefend = 0;
  const botRandom = dateIndependentSeed(seed * 139 + 971);
  while (match.phase === "combat") {
    if (match.clock + epsilon >= nextAttack) {
      attackStrategy(match, offense);
      nextAttack = match.clock + .30 + botRandom() * .28;
    }
    if (match.clock + epsilon >= nextDefend) {
      defendStrategy(match, defense);
      nextDefend = match.clock + .36 + botRandom() * .30;
    }
    match.step(tick);
  }
  assert(match.threat >= -epsilon && match.coins >= -epsilon);
  assert.equal(match.wallLayers.length, match.levels.thickness + 1);
  return { ...match.statsLog, offense, defense, seed, win: match.phase === "defeat", time: match.clock, endHp: match.stats.health,
    kills: match.kills, breaches: match.breaches, gun: match.levels.gun, attackLevels: match.attackLevels };
}

function verifyRules() {
  configure(base);
  const match = new BalanceMatch(base, 1);
  match.rawThreat = 21;
  match.income(8);
  assert.equal(match.paidThreat, 5);
  match.stats.health = 3;
  match.hurtPlayer(20, .60);
  assert.equal(match.stats.health, 0);
  assert(Math.abs(match.statsLog.hp - 1.8) < epsilon);
  const wallTest = new BalanceMatch(base, 1);
  wallTest.wallLayers[0] = 7;
  wallTest.damageWall(12, { x: 420, lane: 0, phase: "attack" });
  assert.equal(wallTest.statsLog.wall, 7);
  assert.equal(wallTest.threat, 31.4);
  assert(wallTest.broken);
  const items = new BalanceMatch(base, 1);
  items.startWave();
  assert(items.attackItem("fog"));
  assert.equal(items.aimRange, 304);
  assert(items.consume("flare"));
  assert.equal(items.fogUntil, 0);
  assert.equal(items.aimRange, 525);
}

const attack = ["siege", "survival", "chase", "combo"];
const defend = ["gun", "height", "thickness", "tactics"];
const average = (runs, key) => runs.reduce((sum, run) => sum + run[key], 0) / runs.length;
const summarize = runs => Object.fromEntries(["win", "time", "endHp", "minHp", "wall", "hp", "environment", "destroyed", "breaches", "nearDeath", "damageThreat", "deployments", "buys", "gun", "medkits", "collapseWins"].map(key => [key, +average(runs, key).toFixed(2)]));

function runMatrix(name, rules, firstSeed, seedCount, json) {
  configure(rules);
  const results = [];
  for (const offense of attack) {
    for (const defense of defend) {
      for (let seed = firstSeed; seed < firstSeed + seedCount; seed++) results.push(play(rules, seed, offense, defense));
    }
  }
  if (json) { console.log(JSON.stringify({ name, results })); return; }
  console.log(name, `${results.length} matches`, JSON.stringify(summarize(results)));
  const wins = results.filter(r => r.win);
  const losses = results.filter(r => !r.win);
  const close = {
    wins: wins.length,
    earlyWin: wins.filter(r => r.time < 66).length,
    lateWin: wins.filter(r => r.time >= 176).length,
    contested: results.filter(r => r.minHp < 25).length,
    collapseWins: results.reduce((sum, r) => sum + r.collapseWins, 0),
    survivorsHp: losses.length ? +average(losses, "endHp").toFixed(2) : null,
    wallTouched: results.filter(r => r.wall > 0).length,
    playerTouched: results.filter(r => r.hp > 0).length
  };
  console.log(JSON.stringify(close));
  console.table(attack.map(offense => Object.fromEntries([["attack", offense], ...defend.map(defense => {
    const cell = results.filter(r => r.offense === offense && r.defense === defense);
    const stats = summarize(cell);
    return [defense, `${cell.filter(x => x.win).length}/${cell.length} · HP ${stats.endHp} · wall ${stats.wall}`];
  })])));
}

if (require.main === module) {
  verifyRules();
  const count = Number(process.argv[2] || 24);
  const first = Number(process.argv[3] || 1);
  const mode = process.argv[4] || "both";
  assert(Number.isInteger(count) && count > 0 && Number.isInteger(first) && first > 0);
  assert(["base", "proposed", "balanced", "both", "sensitivity"].includes(mode));
  const json = process.argv.includes("--json");
  if (["base", "both"].includes(mode)) runMatrix("v0.2", base, first, count, json);
  if (["proposed", "both"].includes(mode)) runMatrix("candidate", proposed, first, count, json);
  if (["balanced", "both"].includes(mode)) runMatrix("balanced v0.3", balanced, first, count, json);
  if (mode === "sensitivity") {
    runMatrix("candidate", proposed, first, count, json);
    runMatrix("candidate + old paid spawn distance", { ...proposed, giantEntrance: base.giantEntrance, troopEntrance: base.troopEntrance }, first, count, json);
    runMatrix("candidate + old gun", { ...proposed, gunDamage: null, gunRate: null }, first, count, json);
    runMatrix("candidate + old repair", { ...proposed, repair: base.repair }, first, count, json);
    runMatrix("candidate + flat passive threat", { ...proposed, threat: [base.threat[0], ...proposed.threat.slice(1)], incomeByStage: null }, first, count, json);
  }
}

module.exports = { base, proposed, balanced, configure, play, verifyRules, BalanceMatch, attackStrategy, defendStrategy, attack, defend, dateIndependentSeed };
