"use strict";

globalThis.SentinelGame = (() => {
  const data = globalThis.SentinelData;
  const { wall, ground } = data.world;
  const normalRange = 380;
  const { supplyIds, manualIds } = data;
  const regularStock = [...supplyIds, ...data.tacticalStock];
  const dropIds = Object.keys(data.items).filter(id => data.items[id].drop);
  const autoIds = Object.keys(data.items).filter(id => !manualIds.includes(id));
  const limit = (value, max = 100) => Math.min(max, Math.max(0, value));
  const damageCap = 4.8;

  return class SentinelGame {
    constructor(random = Math.random, emit = () => {}) {
      this.random = random;
      this.emit = emit;
      this.reset();
    }

    reset() {
      this.phase = "ready";
      this.paused = false;
      this.wave = 0;
      this.wavesSurvived = 0;
      this.coins = 0;
      this.earned = 0;
      this.kills = 0;
      this.wallLayers = [data.upgrades.thickness.max(0)];
      this.broken = false;
      this.levels = { gun: 0, height: 0, thickness: 0 };
      this.stats = { health: 100, food: 80, warmth: 85, water: 85 };
      this.resourceWarnings = {};
      this.resourceAilments = {};
      this.combatAilments = {};
      this.inventory = { ...data.startingItems };
      this.resupplyTimer = 0;
      this.lossPulse = 0;
      this.lossAmount = 0;
      this.enemies = [];
      this.spawnQueue = [];
      this.nextEnemy = 1;
      this.dryKills = 0;
      this.nextSupplyLoot = 5;
      this.nextTacticalLoot = 0;
      this.focus = null;
      this.forecasts = [];
      this.eventHistory = new Set();
      this.prepareWeather();
      this.event = null;
      this.market = [];
      this.marketSold = new Set();
      this.favor = false;
      this.ammo = 0;
      this.heater = 0;
      this.cloak = 0;
      this.flareTimer = 0;
      this.throws = [];
      this.clock = 0;
      this.waveClock = 0;
      this.shotTimer = 0;
      this.cannonTimer = 0;
      this.breaches = 0;
      this.wallHits = 0;
      this.wallDowngrades = 0;
      this.damageHistory = [];
      this.lastCause = "";
      this.combo = 0;
      this.bestCombo = 0;
      this.comboTime = 0;
      this.rallyTimer = 0;
      this.burstKills = 0;
      this.burstEnds = 0;
    }

    get wall() { return this.wallLayers.reduce((total, layer) => total + layer, 0); }
    get wallMax() { return data.upgrades.thickness.max(this.levels.thickness); }
    get outerLayer() { return this.wallLayers.at(-1); }
    get wallSpan() { return this.extraSpan(this.levels.thickness); }
    get defenderX() { return wall - 62 - this.wallSpan; }
    get wallAttackers() { return this.enemies.filter(enemy => enemy.phase === "attack").length; }
    get wallTop() { return 271 - Math.min(7, this.levels.height) * 10; }
    get weatherId() { return this.forecasts[Math.max(0, this.wave - 1)]; }
    get weather() { return data.weather[this.weatherId]; }
    get aimRange() { return normalRange + (this.eventActive("lights") ? 118 : 0) + (this.flareTimer > 0 ? 145 : 0); }
    get currentDamageCap() { return this.stats.health < 15 && this.comboTime > 0 ? 2.7 : damageCap; }
    get statusDamage() { return limit(this.statuses().reduce((sum, status) => sum + status.rate, 0), this.currentDamageCap); }
    get warmthDrain() {
      if (this.eventActive("embers")) return 0;
      if (this.heater > 0) return data.weather.cold.drain;
      return this.weather.drain * (this.eventActive("whitewind") ? 1.5 : 1);
    }
    get canShop() { return this.phase === "combat" && !this.paused; }
    get repairAmount() { return Math.max(35, Math.ceil(this.wallMax * 0.26)); }
    get canExtract() { return this.phase === "combat" && this.wavesSurvived >= 12; }

    extraSpan(level) { return 124 * level / (level + 4); }

    layerMax(level) { return data.upgrades.thickness.max(level) - (level > 0 ? data.upgrades.thickness.max(level - 1) : 0); }

    pick(list) { return list[Math.floor(this.random() * list.length)]; }

    prepareWeather() {
      this.forecasts = ["cold", "severe", "cold", "severe", "zero"];
      this.appendWeatherGroup(1);
      this.appendWeatherGroup(3);
      this.appendWeatherGroup(2);
      this.forecasts.push("zero");
    }

    appendWeatherGroup(size) {
      const start = this.forecasts.length + 1;
      let zeroAt = 0;
      if (start === 7) zeroAt = this.pick([7, 8, 9]);
      if (start === 10) zeroAt = this.random() < 0.55 && this.forecasts.at(-1) !== "zero" ? 10 : 0;
      if (start > 12) zeroAt = this.pick(this.forecasts.at(-1) === "zero" ? [start + 1, start + 2] : [start, start + 1, start + 2]);
      for (let wave = start; wave < start + size; wave++) {
        const last = this.forecasts.at(-1);
        this.forecasts.push(wave === zeroAt ? "zero" : last === "cold" ? "severe" : last === "severe" ? "cold" : this.pick(["cold", "severe"]));
      }
    }

    selectEvent() {
      const upcoming = this.wave;
      let id = upcoming === 2 ? "crate" : upcoming === 3 ? "icewall" : null;
      if (upcoming > 3 && this.random() < 0.65) {
        const eligible = Object.keys(data.events).filter(key => {
          const event = data.events[key];
          if (key === "whitewind" && this.weatherId === "zero") return false;
          if (event.resource && this.stats[event.resource] < 35) return false;
          return key !== "sled" || upcoming >= 5;
        });
        let fresh = eligible.filter(key => !this.eventHistory.has(key));
        if (!fresh.length) {
          this.eventHistory.clear();
          fresh = eligible;
        }
        id = this.pick(fresh);
      }
      this.event = id ? { id, resolved: false, announced: false } : null;
      if (id) this.eventHistory.add(id);
    }

    makeSpawnQueue() {
      const [baseTotal, specials] = data.waves[Math.min(this.wave, 12) - 1];
      const extra = Math.max(0, this.wave - data.waves.length);
      const total = Math.min(210, baseTotal + extra * 5);
      const eliteCount = Math.min(specials + extra * 2, Math.floor(total * .55));
      const kinds = this.wave < 3 ? ["toxic", "toxic", "heavy"] : ["toxic", "ice", "heavy", "ice", "toxic", "brute"];
      const packSize = this.wave === 1 ? 3 : Math.min(11, 3 + Math.floor((this.wave + 1) * .63));
      const packTimes = this.wave === 1 ? [9.5] : this.wave < 7 ? [5.1, 14.8] : [6.9, 16.4];
      const regularElites = eliteCount - packSize * packTimes.length;
      const regularSize = total - packSize * packTimes.length;
      const hordeCount = Math.round((regularSize - regularElites) * .63);
      const ordinaryQueueSize = regularSize - hordeCount;
      const specialAt = new Map(Array.from({ length: regularElites }, (_, i) => [
        Math.floor((i + 0.82) * ordinaryQueueSize / regularElites), kinds[i % kinds.length]
      ]));
      const step = data.waveDuration / ordinaryQueueSize;
      const queue = Array.from({ length: ordinaryQueueSize }, (_, index) => {
        const group = index % 4;
        const at = (index - group * .19) * step + .05;
        const kind = specialAt.get(index) || (this.random() < .58 ? "walker" : "climber");
        const x = this.wave === 1 && index < 3 ? wall + 370 + index * 31 : 1130 + this.random() * 85;
        return { at, kind, x };
      });
      const hordeTimes = [.52, 5.1, 10.1, 15.1, 19.4];
      for (let group = 0; group < hordeTimes.length; group++) {
        const size = Math.floor(hordeCount / hordeTimes.length) + Number(group < hordeCount % hordeTimes.length);
        const firstX = wall + (this.wave === 1 && group === 0 ? 322 : 438 + (group % 2) * 29);
        for (let index = 0; index < size; index++) {
          queue.push({ at: hordeTimes[group] + index * .035, kind: "horde", x: firstX + index * 9 });
        }
      }
      for (let surge = 0; surge < packTimes.length; surge++) {
        const regular = (this.wave + surge) % 2 ? "toxic" : "ice";
        for (let index = 0; index < packSize; index++) {
          const reinforced = this.wave >= 7 && (surge === 1 || this.wave >= 12) && index < Math.min(5, Math.floor(this.wave / 2));
          const kind = reinforced ? "shellClimber" : regular;
          const travel = this.wave < 4 ? 1.77 : this.wave < 7 ? 1.10 : .69;
          const x = wall + 15 + data.enemies[kind].speed * (travel + (index % 2) * .045);
          queue.push({ at: packTimes[surge] + index * .029, kind, x, rush: true });
        }
      }
      const siegeTimes = this.wave === 1 ? [3.4, 14.8] : this.wave < 4 ? [2.4, 8.6, 15.8]
        : this.wave < 7 ? [1.4, 6.4, 11.6, 16.8] : [8.35, 8.58, 17.85, 18.08];
      for (let index = 0; index < siegeTimes.length; index++) {
        const at = siegeTimes[index];
        const column = `${this.wave}:${index}`;
        const kind = this.wave >= 4 && index % 2 === 0 ? "brute" : "heavy";
        const distance = this.wave === 1 ? 142 : this.wave < 7 ? 197 : index % 2 ? 80 : 143;
        const x = wall + distance + index * 6;
        queue.push({ at, kind, x, column });
        const followers = this.wave < 4 ? 2 : 3;
        for (let follower = 0; follower < followers; follower++) {
          queue.push({ at: at + .13 * (follower + 1), kind: "walker", x: x + 24 + follower * 12, column });
        }
        if (this.wave >= 5 && index % 2 === 1) queue.push({ at: at + .2, kind: "heavy", x: x + 18, column });
        if (this.wave >= 9 && index % 2 === 0) queue.push({ at: at + .17, kind: "heavy", x: x + 14, column });
      }
      if (this.event?.id === "visitors") {
        const walkers = queue.filter(entry => entry.at >= 12 && entry.kind === "walker");
        for (const entry of walkers.slice(0, 2)) entry.kind = "climber";
      }
      if (this.event?.id === "sled") {
        const entry = queue.find(spawn => spawn.at >= 14 && spawn.kind === "heavy") || queue.findLast(spawn => spawn.kind === "heavy");
        if (entry) entry.cargo = true;
      }
      return queue.sort((a, b) => a.at - b.at);
    }

    startWave() {
      if (this.phase !== "ready") return false;
      this.phase = "combat";
      this.advanceWave();
      return true;
    }

    advanceWave() {
      const endedWave = this.wave;
      this.wavesSurvived = endedWave;
      this.wave++;
      if (this.wave >= this.forecasts.length) this.appendWeatherGroup(3);
      this.waveClock = 0;
      this.selectEvent();
      this.spawnQueue = this.makeSpawnQueue();
      if (this.favor) {
        this.credit(10);
        this.repair(15);
        this.favor = false;
      }
      const stipend = endedWave ? 10 + (endedWave - 1) * 2 : 0;
      this.credit(stipend);
      const marketArrived = endedWave > 0 && endedWave % 3 === 0;
      if (marketArrived) {
        const ids = Object.keys(data.items).filter(id => data.items[id].market);
        const attack = this.pick(ids.filter(id => data.items[id].market === "defense"));
        const recovery = this.pick(ids.filter(id => data.items[id].market === "recovery"));
        this.market = [attack, recovery, this.pick(ids.filter(id => id !== attack && id !== recovery))];
        this.marketSold.clear();
      }
      this.emit("wave", { wave: this.wave, marketArrived, extraction: endedWave === 12, stipend });
    }

    extract() {
      if (!this.canExtract) return false;
      this.paused = false;
      this.phase = "extracted";
      return true;
    }

    togglePause() {
      if (this.phase !== "combat") return false;
      this.paused = !this.paused;
      return true;
    }

    pay(amount) {
      if (this.coins < amount) return false;
      this.coins -= amount;
      return true;
    }

    credit(amount) { this.coins += amount; this.earned += amount; }

    upgrade(kind) {
      if (!this.canShop || !Object.hasOwn(this.levels, kind)) return false;
      const price = data.upgrades[kind].price(this.levels[kind]);
      if (!this.pay(price)) return false;
      this.levels[kind]++;
      if (kind === "thickness") {
        this.wallLayers.push(this.layerMax(this.levels.thickness));
        if (this.wall >= this.wallMax * .2) this.broken = false;
      }
      if (kind === "gun") this.shotTimer = Math.min(this.shotTimer, 1 / data.upgrades.gun.fireRate(this.levels.gun));
      this.emit("purchase", { name: `${data.upgrades[kind].name} Lv.${this.levels[kind]}`, kind });
      return true;
    }

    repair(amount) {
      for (let level = this.levels.thickness; level >= 0 && amount > 0; level--) {
        const restored = Math.min(amount, this.layerMax(level) - this.wallLayers[level]);
        this.wallLayers[level] += restored;
        amount -= restored;
      }
      if (this.wall >= this.wallMax * .2) this.broken = false;
    }

    damageWall(amount, enemy) {
      const before = this.levels.thickness;
      const durability = this.wall;
      for (let level = before; level >= 0 && amount > 0; level--) {
        const damage = Math.min(amount, this.wallLayers[level]);
        this.wallLayers[level] -= damage;
        amount -= damage;
        if (level && this.wallLayers[level] <= 0) {
          this.wallLayers.pop();
          this.levels.thickness--;
        }
      }
      const brokenNow = !this.broken && this.wall <= 0;
      if (brokenNow) this.broken = true;
      this.wallHits++;
      const lost = before - this.levels.thickness;
      this.wallDowngrades += lost;
      const position = this.enemyPosition(enemy);
      this.emit("wall-hit", { position, amount: durability - this.wall, broken: brokenNow });
      if (lost) this.emit("wall-drop", { position, before, level: this.levels.thickness });
    }

    buyRepair() {
      if (!this.canShop || this.wall === this.wallMax || !this.pay(7)) return false;
      this.repair(this.repairAmount);
      this.emit("purchase", { name: "墙体已维修" });
      return true;
    }

    inStock(id) { return regularStock.includes(id) || this.market.includes(id) && !this.marketSold.has(id); }

    buyItem(id) {
      if (!this.canShop || !this.inStock(id)) return false;
      const item = data.items[id];
      if (!this.pay(item.cost)) return false;
      if (!regularStock.includes(id)) this.marketSold.add(id);
      this.collect(id);
      this.emit("purchase", { name: item.name, id });
      return true;
    }

    count(id) { return this.inventory[id] || 0; }

    collect(id) {
      this.inventory[id] = this.count(id) + 1;
    }

    consume(id, automatic = false) {
      if (!this.canShop || !this.count(id)) return false;
      const target = id === "grenade" && this.blastTarget(142, true);
      if (id === "grenade" && !target) return false;
      this.inventory[id]--;
      const before = { ...this.stats };
      this.applyItem(id, target);
      const restored = Object.fromEntries(Object.keys(data.items[id].stats || {}).map(key => [key, this.stats[key] - before[key]]));
      this.emit("item", { id, automatic, restored });
      return true;
    }

    useItem(index) { return this.consume(manualIds[index]); }

    autoResupply(dt) {
      this.resupplyTimer = Math.max(0, this.resupplyTimer - dt);
      if (this.resupplyTimer > 0) return;
      const ailments = Object.keys(this.combatAilments).length;
      const medical = this.stats.health <= 36 || (ailments >= 2 && this.stats.health <= 57);
      let choice;
      if (medical) {
        if (ailments >= 2 && this.count("serum")) choice = "serum";
        else if (this.count("medkit")) choice = "medkit";
        else if (this.count("serum")) choice = "serum";
      }
      if (!choice) {
        const low = Object.keys(data.resourceStatus).filter(key => this.stats[key] <= data.autoThreshold).sort((a, b) => this.stats[a] - this.stats[b]);
        for (const resource of low) {
          const options = autoIds.filter(id => this.count(id) && data.items[id].stats?.[resource] > 0);
          const value = id => low.filter(key => data.items[id].stats[key] > 0).length;
          choice = options.sort((a, b) => value(b) - value(a))[0];
          if (choice) break;
        }
      }
      if (choice && this.consume(choice, true)) this.resupplyTimer = .55;
    }

    recover(changes) {
      for (const [stat, amount] of Object.entries(changes)) this.stats[stat] = limit(this.stats[stat] + amount);
      this.updateResourceAilments();
    }

    clearCombatAilment() {
      const ids = Object.keys(this.combatAilments);
      ids.sort((a, b) => data.combatStatus[b].rate - data.combatStatus[a].rate || this.combatAilments[b] - this.combatAilments[a]);
      if (ids.length) this.endCombatAilment(ids[0]);
    }

    endCombatAilment(key) {
      delete this.combatAilments[key];
      this.emit("status", { key, label: data.combatStatus[key].label, active: false });
    }

    applyItem(id, target) {
      const item = data.items[id];
      if (item.stats) this.recover(item.stats);
      if (item.clear === "one") this.clearCombatAilment();
      if (item.clear === "all") Object.keys(this.combatAilments).forEach(key => this.endCombatAilment(key));
      if (id === "shock") this.enemies.forEach(enemy => { enemy.freeze = 2.5; });
      if (id === "ammo") this.ammo = 6;
      if (id === "heater") this.heater = 20;
      if (id === "cloak") this.cloak = data.waveDuration;
      if (id === "flare") {
        this.flareTimer = 8;
        this.emit("reveal", {});
      }
      if (id === "grenade") {
        const { enemy, point } = target;
        const flight = .28;
        const drift = enemy.phase === "walk" ? data.enemies[enemy.kind].speed * flight : 0;
        const landing = { x: Math.max(Math.min(point.x, wall + 15), point.x - drift), y: point.y };
        this.throws.push({ point: landing, at: this.clock + flight, power: 130 + data.upgrades.gun.damage(this.levels.gun) * 1.45 });
        this.emit("throw", { position: landing, flight });
      }
    }

    chooseEvent(index) {
      if (!this.canShop || !this.event || this.event.resolved) return false;
      const options = data.events[this.event.id].options;
      const option = options?.[index];
      if (!options || (index !== -1 && (!option || !this.pay(option.cost || 0)))) return false;
      this.event.resolved = true;
      if (index === -1) return true;
      if (option.stats) this.recover(option.stats);
      if (option.item) this.collect(option.item);
      if (option.items) option.items.forEach(id => this.collect(id));
      if (option.repair) this.repair(option.repair);
      if (option.clear) this.clearCombatAilment();
      if (option.favor) this.favor = true;
      if (option.coins) this.credit(option.coins);
      if (option.lowest) {
        const lowest = ["food", "water", "warmth"].sort((a, b) => this.stats[a] - this.stats[b])[0];
        this.recover({ [lowest]: 18 });
      }
      this.emit("event", { name: data.events[this.event.id].name });
      return true;
    }

    eventActive(id) {
      if (this.event?.id !== id) return false;
      const event = data.events[id];
      return this.waveClock >= event.at && this.waveClock < event.at + event.duration;
    }

    updateResourceAilments() {
      for (const key of Object.keys(data.resourceStatus)) {
        if (this.stats[key] >= 35) {
          if (this.resourceAilments[key]) this.emit("status", { key, label: data.resourceStatus[key].label, active: false });
          delete this.resourceAilments[key];
          delete this.resourceWarnings[key];
        } else if (this.stats[key] < 35 && !this.resourceWarnings[key]) {
          this.resourceWarnings[key] = true;
          if (this.phase === "combat") this.emit("low", { key });
        }
        if (this.stats[key] <= 25 && !this.resourceAilments[key]) {
          this.resourceAilments[key] = true;
          const noStock = !autoIds.some(id => this.count(id) && data.items[id].stats?.[key] > 0);
          this.emit("status", { key, label: data.resourceStatus[key].label, active: true, noStock });
        }
      }
    }

    statuses() {
      const resource = Object.keys(this.resourceAilments).map(key => {
        const status = data.resourceStatus[key];
        return { label: status.label, rate: status.rate * (this.stats[key] === 0 ? 2 : 1), key };
      });
      const combat = Object.entries(this.combatAilments).map(([key, time]) => ({ ...data.combatStatus[key], time, key }));
      return [...resource, ...combat];
    }

    spawn(entry) {
      const step = this.wave - 1;
      const type = data.enemies[entry.kind];
      const siegeGrowth = type.mass ? .78 + .073 * step + .0055 * step ** 2 : 1;
      const rushGrowth = entry.rush ? 1.54 + Math.min(1, .055 * this.wave) : 1;
      const scaling = entry.kind === "horde" ? 1 + .045 * step + .0016 * step ** 2 : 1 + .095 * step + .008 * step ** 2;
      const maxHealth = Math.round(type.health * scaling * siegeGrowth * rushGrowth);
      const armor = entry.rush ? Math.min(11, 1 + Math.floor(this.wave / 2)) : 0;
      this.enemies.push({ id: this.nextEnemy++, kind: entry.kind, cargo: entry.cargo, health: maxHealth, maxHealth, armor, rush: entry.rush, column: entry.column,
        x: entry.x, lane: this.random() * 22 - 11, phase: "walk", age: 0, timer: 0, freeze: 0, hit: 0,
        shell: type.shell || 0 });
    }

    enemyPosition(enemy) {
      const floor = ground + enemy.lane;
      if (enemy.phase === "climb") return { x: enemy.x, y: floor + (this.wallTop - floor) * enemy.timer };
      if (enemy.phase === "parapet") return { x: enemy.x, y: this.wallTop };
      if (enemy.phase === "fuse") return { x: enemy.x, y: enemy.entry === "breach" ? ground - 23 : this.wallTop };
      return { x: enemy.x, y: floor };
    }

    veiled(enemy) {
      const veil = data.enemies[enemy.kind].veil;
      return Boolean(veil && this.flareTimer <= 0 && enemy.phase === "walk" && enemy.x > wall + 268);
    }

    canTarget(enemy, manual = false) {
      return enemy.health > 0 && enemy.x <= wall + this.aimRange && (manual || !this.veiled(enemy));
    }

    fuseDuration(enemy) { return enemy.rush ? .56 : data.enemies[enemy.kind].veil ? .92 : 1.08; }

    moveEnemy(enemy, dt) {
      enemy.hit = Math.max(0, enemy.hit - dt);
      enemy.bite = Math.max(0, (enemy.bite || 0) - dt);
      if (enemy.freeze > 0) {
        enemy.freeze = Math.max(0, enemy.freeze - dt);
        return;
      }
      const type = data.enemies[enemy.kind];
      enemy.age += dt;
      if (enemy.phase === "walk") {
        const waveSpeed = 1 + Math.min(.25, this.wave * .011);
        enemy.x -= type.speed * waveSpeed * (this.eventActive("headwind") ? 0.75 : 1) * dt;
        if (enemy.x > wall + 15) return;
        enemy.x = wall + 15;
        enemy.phase = this.broken ? "breach" : type.climb ? "climb" : "attack";
        enemy.timer = enemy.phase === "attack" ? type.interval * (type.mass ? .82 : .67) : 0;
      } else if (enemy.phase === "attack") {
        if (this.broken) {
          enemy.phase = "breach";
          enemy.timer = 0;
          return;
        }
        enemy.timer += dt;
        if (enemy.timer >= type.interval) {
          enemy.timer -= type.interval;
          enemy.bite = .2;
          const opening = Math.min(1, .74 + .085 * (this.wave - 1));
          const protection = 1 - .36 * this.levels.thickness / (this.levels.thickness + 3);
          const attack = type.attack * this.weather.wallDamage * opening * protection * (this.eventActive("loosewall") ? 1.25 : 1);
          this.damageWall(attack, enemy);
        }
      } else if (enemy.phase === "climb") {
        const heightDelay = data.upgrades.height.extra(this.levels.height);
        const duration = type.reinforced ? (type.climb + heightDelay) * .63 : type.climb * (enemy.rush ? .76 : 1) + heightDelay;
        enemy.timer += dt * this.weather.climbSpeed * (this.eventActive("icewall") ? 0.75 : 1) / duration;
        if (enemy.timer >= 1) {
          enemy.phase = "parapet";
          enemy.x = wall + 7;
          enemy.timer = 0;
        }
      } else if (enemy.phase === "parapet") {
        enemy.x -= (enemy.rush ? 174 : 86) * dt;
        if (enemy.x <= this.defenderX + 16) this.beginFuse(enemy, "climb");
      } else if (enemy.phase === "breach") {
        enemy.timer += dt;
        enemy.x = wall + 15 + (this.defenderX + 16 - wall - 15) * Math.min(1, enemy.timer / 1.5);
        if (enemy.timer >= 1.5) this.beginFuse(enemy, "breach");
      } else if (enemy.phase === "fuse") {
        enemy.timer += dt;
        if (enemy.timer >= this.fuseDuration(enemy)) this.explode(enemy);
      }
    }

    beginFuse(enemy, entry) {
      enemy.phase = "fuse";
      enemy.entry = entry;
      enemy.timer = 0;
      enemy.x = this.defenderX + 16;
      this.emit("fuse", { kind: enemy.kind });
    }

    explode(enemy) {
      enemy.health = 0;
      this.breaches++;
      const key = data.enemies[enemy.kind].status;
      const protectedHit = this.cloak > 0;
      if (protectedHit) this.cloak = 0;
      else {
        if (!this.combatAilments[key]) this.emit("status", { key, label: data.combatStatus[key].label, active: true });
        this.combatAilments[key] = data.combatStatus[key].duration;
      }
      this.emit("explode", { position: this.enemyPosition(enemy), kind: enemy.kind, protectedHit, key });
    }

    target() {
      const marked = this.enemies.find(enemy => enemy.id === this.focus && this.canTarget(enemy, true));
      if (marked) return marked;
      this.focus = null;
      const reachable = this.enemies.filter(enemy => this.canTarget(enemy));
      const priority = enemy => {
        if (enemy.phase === "fuse") return -3 - enemy.timer;
        if (enemy.phase === "parapet") return -2.35 + (enemy.x - this.defenderX) / 400;
        if (enemy.phase === "climb") return -1 - enemy.timer;
        if (enemy.phase === "breach") return -1 - enemy.timer / 1.5;
        if (enemy.phase === "attack") return -.25;
        return enemy.x / data.world.width;
      };
      return reachable.sort((a, b) => priority(a) - priority(b))[0];
    }

    fire(target) {
      const gun = data.upgrades.gun;
      const hot = this.ammo > 0;
      const level = this.levels.gun;
      const damage = gun.damage(level);
      const point = this.enemyPosition(target);
      const points = [point];
      const penetrable = this.hit(target, damage);
      const pierce = gun.pierce(level) + Number(hot);
      const struck = new Set([target.id]);
      if (pierce > 0 && penetrable) {
        const near = this.enemies.filter(e => e.id !== target.id && e.armor === 0 && this.canTarget(e) && e.x >= target.x - 4 && e.x < target.x + 190 && Math.abs(this.enemyPosition(e).y - point.y) < 44);
        near.sort((a, b) => a.x - b.x);
        for (const enemy of near.slice(0, pierce)) {
          this.hit(enemy, damage * .57);
          struck.add(enemy.id);
          points[0] = this.enemyPosition(enemy);
        }
      }
      for (let shot = 1; shot < gun.rounds(level); shot++) {
        const side = this.enemies.find(enemy => !struck.has(enemy.id) && enemy.armor === 0 && this.canTarget(enemy)
          && Math.abs(enemy.x - target.x) < 230 && Math.abs(this.enemyPosition(enemy).y - point.y) < 80);
        const victim = side || (target.health > 0 && target.armor === 0 ? target : null);
        if (victim) {
          points.push(this.enemyPosition(victim));
          this.hit(victim, damage * .48);
          struck.add(victim.id);
        } else points.push({ x: point.x + 16 * shot, y: point.y + (shot % 2 ? 11 : -11) });
      }
      this.emit("shot", { point, points, hot, level });
      const interval = 1 / (gun.fireRate(level) * (hot ? 1.5 : 1));
      this.shotTimer += interval;
    }

    blastTarget(radius, grenade = false) {
      const candidates = this.enemies.filter(enemy => grenade
        ? enemy.health > 0 && enemy.x <= wall + this.aimRange + 190
        : this.canTarget(enemy)).map(enemy => ({ enemy, point: this.enemyPosition(enemy) }));
      if (!candidates.length) return null;
      if (grenade) {
        const marked = candidates.find(target => target.enemy.id === this.focus);
        if (marked) return marked;
      }
      let center = candidates[0];
      let best = 0;
      for (const candidate of candidates) {
        const score = candidates.reduce((sum, current) => sum + Number(Math.hypot(current.point.x - candidate.point.x, current.point.y - candidate.point.y) <= radius), 0);
        if (score > best) { best = score; center = candidate; }
      }
      return center;
    }

    detonate(source, point, radius, power) {
      const before = this.kills;
      this.emit(source, { position: point, radius });
      for (const enemy of this.enemies) {
        if (enemy.health <= 0) continue;
        const at = this.enemyPosition(enemy);
        const distance = Math.hypot(at.x - point.x, at.y - point.y);
        if (distance <= radius) this.hit(enemy, power * (1 - .39 * distance / radius), source);
      }
      this.rewardBurst(this.kills - before, source);
    }

    fireCannon() {
      const radius = 132;
      const center = this.blastTarget(radius);
      if (!center) return false;
      this.detonate("cannon", center.point, radius, data.upgrades.gun.damage(this.levels.gun) * 2.1);
      return true;
    }

    rewardBurst(count, source) {
      const threshold = source === "gun" ? Math.min(7, 5 + Math.floor(this.wave / 4)) : this.wave < 5 ? 4 : 5;
      if (count < threshold) return;
      const coins = Math.min(18, 2 + count);
      this.credit(coins);
      this.emit("burst", { count, coins, source });
    }

    settleBurst() {
      if (this.burstKills && this.clock >= this.burstEnds) {
        this.rewardBurst(this.burstKills, "gun");
        this.burstKills = 0;
      }
    }

    hit(enemy, damage, source = "gun") {
      const blast = source !== "gun";
      enemy.hit = 0.09;
      const position = this.enemyPosition(enemy);
      const type = data.enemies[enemy.kind];
      const penetration = data.upgrades.gun.penetration(this.levels.gun);
      if (type.veil && this.flareTimer > 0) damage *= 1.3;
      const plated = enemy.armor > 0;
      if (plated) {
        damage *= blast ? .81 : .28 + penetration * .54;
        enemy.armor--;
        this.emit("armor", { position, broken: enemy.armor === 0 });
      }
      if (enemy.phase === "walk") {
        if (enemy.shell) {
          const multiplier = enemy.shell + (1 - enemy.shell) * penetration * .60;
          damage *= blast ? Math.sqrt(multiplier) : multiplier;
        } else if (!blast && enemy.column && this.enemies.some(lead => lead.column === enemy.column && lead.health > 0 && data.enemies[lead.kind].mass && Math.abs(lead.x - enemy.x) < 120)) {
          damage *= .56 + penetration * .42;
        }
      }
      const applied = Math.min(damage, enemy.health);
      enemy.health -= damage;
      if (type.mass || type.reinforced || enemy.id === this.focus) {
        enemy.damageReadout = (enemy.damageReadout || 0) + applied;
        if (this.clock >= (enemy.damageReadoutAt || 0) || enemy.health <= 0) {
          this.emit("enemy-damage", { position, amount: Math.round(enemy.damageReadout), blast });
          enemy.damageReadout = 0;
          enemy.damageReadoutAt = this.clock + .37;
        }
      }
      if (enemy.health > 0) {
        this.emit("hit", { position, kind: enemy.kind });
        return !plated || enemy.armor === 0 || penetration >= .42;
      }
      this.kills++;
      if (!blast) {
        this.settleBurst();
        if (!this.burstKills) this.burstEnds = this.clock + .58;
        this.burstKills++;
      }
      this.combo++;
      this.bestCombo = Math.max(this.combo, this.bestCombo);
      this.comboTime = 1.32;
      const reward = type.coins;
      this.credit(reward);
      const health = this.stats.health;
      if (health < 79) {
        const rally = health <= 25 ? .95 : health <= 44 ? .58 : .10;
        this.stats.health = Math.min(79, health + rally);
        if (health <= 44) this.rallyTimer = .7;
      }
      this.emit("kill", { position, kind: enemy.kind, coins: reward });
      if (type.coins >= 5) {
        if (this.clock >= this.nextSupplyLoot && this.random() < .27) {
          this.drop(this.pick(supplyIds));
          this.nextSupplyLoot = this.clock + 19;
        }
        if (this.clock >= this.nextTacticalLoot) {
          if (this.dryKills >= 2 || this.random() < .35) {
            this.drop(this.pick(dropIds));
            this.dryKills = 0;
            this.nextTacticalLoot = this.clock + 11;
          } else this.dryKills++;
        }
      }
      if (enemy.cargo) this.drop(this.pick(supplyIds));
      return true;
    }

    drop(id) {
      this.collect(id);
      this.emit("drop", { id });
    }

    drain(dt) {
      this.recover({ food: -data.resourceDrain.food * dt / 40, water: -data.resourceDrain.water * dt / 40, warmth: -this.warmthDrain * dt / 40 });
      const statuses = this.statuses();
      if (statuses.length) {
        const total = statuses.reduce((sum, status) => sum + status.rate, 0);
        const damage = Math.min(this.currentDamageCap, total);
        this.stats.health = limit(this.stats.health - damage * dt);
        const step = damage / total * dt;
        this.lossAmount += damage * dt;
        this.lossPulse += dt;
        if (this.lossPulse >= 1.15) {
          const strongest = statuses.reduce((peak, status) => status.rate > peak.rate ? status : peak);
          this.emit("damage-pulse", { cause: strongest.label, amount: this.lossAmount, multiple: statuses.length > 1 });
          this.lossPulse = 0;
          this.lossAmount = 0;
        }
        this.damageHistory.push({ at: this.clock, effects: statuses.map(status => [status.label, status.rate * step]) });
        while (this.damageHistory[0].at < this.clock - 5) this.damageHistory.shift();
      } else {
        this.lossPulse = 0;
        this.lossAmount = 0;
      }
      for (const key of Object.keys(this.combatAilments)) {
        this.combatAilments[key] -= dt;
        if (this.combatAilments[key] <= 0) this.endCombatAilment(key);
      }
    }

    defeat() {
      const totals = new Map();
      for (const sample of this.damageHistory) {
        for (const [label, amount] of sample.effects) totals.set(label, (totals.get(label) || 0) + amount);
      }
      this.lastCause = Array.from(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || "异常";
      this.phase = "defeat";
      this.emit("defeat", { cause: this.lastCause });
    }

    step(dt) {
      if (this.phase !== "combat" || this.paused) return;
      this.clock += dt;
      this.waveClock += dt;
      this.settleBurst();
      this.flareTimer = Math.max(0, this.flareTimer - dt);
      this.comboTime = Math.max(0, this.comboTime - dt);
      this.rallyTimer = Math.max(0, this.rallyTimer - dt);
      if (this.comboTime === 0) this.combo = 0;
      const event = this.event && data.events[this.event.id];
      if (event && !this.event.announced && this.waveClock >= event.at) {
        this.event.announced = true;
        this.emit("event", { name: event.name });
      }
      while (this.spawnQueue[0]?.at <= this.waveClock) this.spawn(this.spawnQueue.shift());
      for (const enemy of this.enemies) this.moveEnemy(enemy, dt);
      while (this.throws[0]?.at <= this.clock) {
        const thrown = this.throws.shift();
        this.detonate("grenade", thrown.point, 142, thrown.power);
      }
      this.shotTimer -= dt;
      while (this.shotTimer <= 0) {
        const target = this.target();
        if (!target) {
          this.shotTimer = 0;
          break;
        }
        this.fire(target);
      }
      const cannonInterval = data.upgrades.gun.cannon(this.levels.gun);
      if (cannonInterval) {
        this.cannonTimer = Math.max(0, this.cannonTimer - dt);
        if (this.cannonTimer === 0 && this.fireCannon()) this.cannonTimer = cannonInterval;
      }
      this.enemies = this.enemies.filter(enemy => enemy.health > 0);
      this.drain(dt);
      this.autoResupply(dt);
      this.ammo = Math.max(0, this.ammo - dt);
      this.heater = Math.max(0, this.heater - dt);
      this.cloak = Math.max(0, this.cloak - dt);
      if (this.stats.health <= 0) this.defeat();
      else if (this.waveClock >= data.waveDuration) {
        const overflow = this.waveClock - data.waveDuration;
        this.advanceWave();
        this.waveClock = overflow;
      }
    }
  };
})();
