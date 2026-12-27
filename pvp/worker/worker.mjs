import { balanced, configure, BalanceMatch, attackStrategy, defendStrategy } from "./engine.mjs";

const DT = 0.05;
const BOT_EVERY = 0.4;
const MAX_STEPS = 80;

function randomCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" }
  });
}

export class Room {
  constructor(state) {
    this.state = state;
    this.code = "";
    this.seats = { attacker: null, defender: null };
    this.actions = { attacker: [], defender: [] };
    this.match = null;
    this.seq = 0;
    this.started = false;
    this.lastStep = Date.now();
    this.botClock = { attacker: 0, defender: 0 };
  }

  ensureMatch() {
    configure(balanced);
    if (!this.match) this.match = new BalanceMatch(balanced, (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    return this.match;
  }

  startIfReady() {
    if (!this.started && this.match && this.match.phase === "ready" && this.seats.attacker && this.seats.defender) {
      this.match.startWave();
      this.started = true;
      this.lastStep = Date.now();
    }
  }

  catchUp() {
    if (!this.match || this.match.phase !== "combat") return;
    const now = Date.now();
    const elapsed = Math.min((now - this.lastStep) / 1000, 4);
    this.lastStep = now;
    for (const role of ["attacker", "defender"]) {
      while (this.actions[role].length) this.applyAction(role, this.actions[role].shift());
    }
    const steps = Math.min(Math.floor(elapsed / DT), MAX_STEPS);
    for (let i = 0; i < steps; i++) {
      this.runBots(DT);
      this.match.step(DT);
      this.seq++;
    }
  }

  runBots(dt) {
    for (const role of ["attacker", "defender"]) {
      const seat = this.seats[role];
      if (!seat || !seat.bot) continue;
      this.botClock[role] += dt;
      if (this.botClock[role] < BOT_EVERY) continue;
      this.botClock[role] = 0;
      if (role === "attacker") attackStrategy(this.match, seat.policy);
      else defendStrategy(this.match, seat.policy);
    }
  }

  resolveTarget(action) {
    if (action.id === "reset") return action.target;
    return this.match.enemies.find(enemy => enemy.id === action.target) || null;
  }

  applyAction(role, action) {
    if (!action || typeof action.type !== "string") return false;
    if (role === "attacker") {
      if (action.type === "deploy") return this.match.deploy(action.key);
      if (action.type === "attackUpgrade") return this.match.attackUpgrade(action.name);
      if (action.type === "attackItem") {
        const target = this.resolveTarget(action);
        if (action.id === "siege" || action.id === "unfreeze") return target ? this.match.attackItem(action.id, target) : false;
        if (action.id === "reset") return action.target ? this.match.attackItem(action.id, action.target) : false;
        return this.match.attackItem(action.id, target);
      }
      return false;
    }
    if (action.type === "upgrade") return this.match.upgrade(action.kind);
    if (action.type === "repair") return this.match.buyRepair();
    if (action.type === "buyItem") return this.match.buyItem(action.id);
    if (action.type === "consume") return this.match.consume(action.id);
    if (action.type === "focus") { this.match.focus = action.enemyId || null; return true; }
    return false;
  }

  snapshot(role) {
    return {
      code: this.code,
      role,
      seq: this.seq,
      finished: this.match.phase === "defeat" || this.match.phase === "extracted",
      match: this.match.snapshot(),
      seats: { attacker: Boolean(this.seats.attacker), defender: Boolean(this.seats.defender) }
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    this.catchUp();

    if (path === "/api/create" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const role = body.role;
      if (role !== "attacker" && role !== "defender") return json({ error: "role" }, 400);
      if (this.seats[role]) return json({ error: "taken" }, 409);
      this.code = url.searchParams.get("code") || this.code;
      this.seats[role] = { token: crypto.randomUUID(), bot: false };
      const other = role === "attacker" ? "defender" : "attacker";
      if (body.opponentBot) this.seats[other] = { token: crypto.randomUUID(), bot: true, policy: body.opponentBot };
      this.ensureMatch();
      this.startIfReady();
      return json({ code: this.code, role, token: this.seats[role].token });
    }

    if (path === "/api/join" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (this.seats.attacker && this.seats.defender) return json({ error: "full" }, 409);
      const open = this.seats.attacker ? "defender" : "attacker";
      this.code = url.searchParams.get("code") || body.code || this.code;
      this.seats[open] = { token: crypto.randomUUID(), bot: false };
      this.ensureMatch();
      this.startIfReady();
      return json({ code: this.code, role: open, token: this.seats[open].token });
    }

    if (path === "/api/state" && method === "GET") {
      const role = url.searchParams.get("role");
      const token = url.searchParams.get("token");
      const seat = this.seats[role];
      if (!seat || seat.token !== token) return json({ error: "seat" }, 403);
      if (!this.match) return json({ error: "room" }, 404);
      this.startIfReady();
      return json(this.snapshot(role));
    }

    if (path === "/api/action" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const role = body.role;
      const seat = this.seats[role];
      if (!seat || seat.token !== body.token) return json({ error: "seat" }, 403);
      if (this.match.phase !== "combat") return json({ ok: false });
      this.actions[role].push(body.action);
      return json({ ok: true });
    }

    return json({ error: "route" }, 404);
  }
}

async function readCode(request) {
  const url = new URL(request.url);
  if (url.pathname === "/api/create") return randomCode();
  let code = url.searchParams.get("code");
  if (!code && request.method === "POST") code = (await request.clone().json().catch(() => ({}))).code;
  return code || "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const code = await readCode(request);
      if (!code) return json({ error: "code" }, 400);
      const forwarded = new URL(request.url);
      forwarded.searchParams.set("code", code);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(new Request(forwarded.toString(), request));
    }
    return env.ASSETS.fetch(request);
  }
};
