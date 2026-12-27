"use strict";

globalThis.SentinelData = {
  world: { width: 1280, height: 480, wall: 394, ground: 389 },
  waveDuration: 22,
  resourceDrain: { food: 25, water: 33 },
  autoThreshold: 22,
  supplyIds: ["ration", "water", "warmer", "medkit"],
  manualIds: ["shock", "ammo", "cloak", "heater", "flare", "grenade"],
  tacticalStock: ["shock", "ammo", "flare", "grenade"],
  startingItems: { ration: 1, water: 1, warmer: 1, medkit: 1, shock: 1, flare: 1, grenade: 1 },
  waves: [[52, 7], [60, 10], [68, 12], [76, 15], [84, 18], [92, 20], [100, 23], [107, 26], [114, 28], [121, 31], [128, 34], [136, 37]],
  weather: {
    cold: { name: "寒冷", temperature: "−18°C", drain: 18, wallDamage: 1, climbSpeed: 1 },
    severe: { name: "极寒", temperature: "−46°C", drain: 28, wallDamage: 1.2, climbSpeed: 1 },
    zero: { name: "绝对 0 度", temperature: "白灾预警", drain: 43, wallDamage: 1.2, climbSpeed: 0.85 }
  },
  enemies: {
    horde: { name: "碎冰尸", health: 8, attack: 2, interval: 1, speed: 157, coins: 2, status: "bleed", tint: "#314851" },
    walker: { name: "撞墙尸", health: 20, attack: 4, interval: 1.2, speed: 144, coins: 3, status: "bleed", tint: "#242e36" },
    climber: { name: "攀爬尸", health: 16, climb: 3.2, speed: 163, coins: 3, status: "bleed", tint: "#27343b" },
    heavy: { name: "冻壳重尸", health: 158, attack: 8, interval: .98, speed: 154, coins: 7, status: "frost", tint: "#1c3440", mass: 1.35, shell: .48 },
    brute: { name: "铁甲重尸", health: 240, attack: 13, interval: 1.08, speed: 144, coins: 11, status: "frost", tint: "#2c3039", mass: 1.56, shell: .34 },
    toxic: { name: "尸毒攀爬者", health: 25, climb: 2.45, veil: 0.55, speed: 182, coins: 7, status: "infection", tint: "#283b32" },
    ice: { name: "裂冰攀爬者", health: 32, climb: 2.15, veil: 0.35, speed: 171, coins: 7, status: "frost", tint: "#264958" },
    shellClimber: { name: "背甲攀爬尸", health: 92, climb: 1.92, speed: 163, coins: 9, status: "frost", tint: "#314652", reinforced: true }
  },
  resourceStatus: {
    food: { label: "饥饿", rate: .95 },
    water: { label: "脱水", rate: 1.15 },
    warmth: { label: "冻僵", rate: 1.3 }
  },
  combatStatus: {
    bleed: { label: "流血", rate: 1.35, duration: 10 },
    infection: { label: "感染", rate: 1.7, duration: 12 },
    frost: { label: "冻伤", rate: 1.4, duration: 11 }
  },
  upgrades: {
    gun: {
      name: "枪械火力",
      price: level => Math.round(17 + 11 * level + 1.86 * level ** 2),
      damage: level => Math.round(10 + 4.6 * level + 0.52 * level ** 2),
      penetration: level => Math.min(.67, .062 * level),
      fireRate: level => 4.5 + 25 * level / (level + 13),
      pierce: level => level >= 12 ? 3 : level >= 6 ? 2 : level >= 1 ? 1 : 0,
      rounds: level => level >= 6 ? 3 : level >= 3 ? 2 : 1,
      cannon: level => level >= 9 ? Math.max(1.05, 2.15 - (level - 9) * .065) : 0,
      model: level => level >= 9 ? "转管机枪＋重炮" : level >= 6 ? "转管机枪" : level >= 3 ? "双管机枪" : level >= 1 ? "穿透步枪" : "哨兵步枪"
    },
    height: { name: "城墙高度", price: level => Math.round(18 + 12 * level + 3.2 * level ** 2), extra: level => 2.5 * level / (level + 4) },
    thickness: { name: "城墙厚度", price: level => Math.round(18 + 11 * level + 3.2 * level ** 2), max: level => 100 + 34 * level + 5 * level ** 2 }
  },
  items: {
    ration: { name: "口粮", description: "饱食 +32", cost: 8, stats: { food: 32 } },
    water: { name: "饮水", description: "水分 +36", cost: 8, stats: { water: 36 } },
    warmer: { name: "暖包", description: "体温 +38", cost: 10, stats: { warmth: 38 } },
    medkit: { name: "急救包", description: "生命 +18，清除扣血最快的一种战斗异常", cost: 12, stats: { health: 18 }, clear: "one" },
    shock: { name: "震荡罐", description: "冻结在场僵尸 2.5 秒，暂停引爆倒计时", cost: 18, drop: true },
    ammo: { name: "高热弹匣", description: "6 秒内加快射速，子弹可穿透下一名敌人", cost: 20, drop: true },
    flare: { name: "显形弹", description: "照亮战场 8 秒，射程延长，潜伏尸额外受到 30% 伤害", cost: 12, drop: true },
    grenade: { name: "手雷", description: "优先炸点名目标，否则投向尸群最密处", cost: 20, drop: true },
    cloak: { name: "防护披肩", description: "22 秒内挡下一次引爆异常", cost: 14, market: "defense", drop: true },
    serum: { name: "速效药", description: "生命 +12，清除所有战斗异常", cost: 18, stats: { health: 12 }, clear: "all", market: "recovery", drop: true },
    tonic: { name: "发热饮", description: "体温 +28，水分 +24", cost: 14, stats: { warmth: 28, water: 24 }, market: "recovery", drop: true },
    fieldRation: { name: "野战口粮", description: "饱食 +42，水分 +18", cost: 14, stats: { food: 42, water: 18 }, market: "recovery" },
    heater: { name: "热源罐", description: "体温 +18，20 秒内体温按寒冷档消耗", cost: 16, stats: { warmth: 18 }, market: "defense" }
  },
  events: {
    crate: { name: "雪下货箱", description: "积雪里露出一个补给箱，可挑一件带走。", options: [
      { label: "领取口粮", item: "ration" }, { label: "领取暖包", item: "warmer" }
    ] },
    convoy: { name: "断线车队", description: "车队以 8 金币出售一份饮水和一份口粮。", options: [
      { label: "购买两件补给", cost: 8, items: ["water", "ration"] }
    ] },
    boiler: { name: "临时锅炉", description: "墙内点起了锅炉，添上燃料可以多烤一会儿。", options: [
      { label: "体温 +12", stats: { warmth: 12 } }, { label: "体温 +30 · 6 金币", cost: 6, stats: { warmth: 30 } }
    ] },
    clinic: { name: "临时医站", description: "值班医师可以处理一个异常或恢复 8 点生命。", options: [
      { label: "治疗异常", clear: true }, { label: "生命 +8", stats: { health: 8 } }
    ] },
    workers: { name: "墙内民工", description: "维修队来帮忙，可以花金币追加修复。", options: [
      { label: "墙体 +15", repair: 15 }, { label: "墙体 +45 · 6 金币", cost: 6, repair: 45 }
    ] },
    rescue: { name: "收容请求", description: "消耗 12 点饱食帮助被困者，下波开始获得 10 金币并修复 15 点墙体。", resource: "food", options: [
      { label: "分出口粮", stats: { food: -12 }, favor: true }
    ] },
    cache: { name: "顶楼缓存", description: "楼顶还留着两件守城物资，也可把它们卖给维修队。", options: [
      { label: "高热弹匣", item: "ammo" }, { label: "防护披肩", item: "cloak" }, { label: "领取 6 金币", coins: 6 }
    ] },
    relief: { name: "应急配给", description: "把最低的一项生存数值恢复 18 点。", options: [{ label: "接受配给", lowest: true }] },
    embers: { name: "余烬未熄", description: "前 12 秒停止消耗体温。", at: 0, duration: 12 },
    lights: { name: "巡灯恢复", description: "战斗中段的 8 秒内，枪械射程延长。", at: 14, duration: 8 },
    headwind: { name: "逆风缓行", description: "战斗中段的 8 秒内，僵尸步行速度降低 25%。", at: 14, duration: 8 },
    icewall: { name: "冰墙挂霜", description: "战斗中段的 10 秒内，僵尸攀爬速度降低 25%。", at: 14, duration: 10 },
    whitewind: { name: "白风穿墙", description: "战斗中段的 8 秒内，体温消耗提高 50%。", at: 14, duration: 8, resource: "warmth" },
    loosewall: { name: "墙脚松动", description: "本波开场的 12 秒内，撞墙伤害提高 25%。", at: 0, duration: 12 },
    visitors: { name: "高处来客", description: "战斗中段的两只撞墙尸换成攀爬尸。", at: 14 },
    sled: { name: "负重雪橇", description: "一只携带物资的重尸被击杀时必掉一份补给。", at: 14 }
  }
};
