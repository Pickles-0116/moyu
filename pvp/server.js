"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

require("../data.js");
require("../game.js");
const { balanced, configure, BalanceMatch, attackStrategy, defendStrategy } = require("../tools/pvp-balance.cjs");

configure(balanced);

const PORT = Number(process.env.PORT || 8787);
const SPEED = Number(process.env.SPEED || 1);
const TICK_MS = 50;
const rooms = new Map();

const randomCode = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
};
const newToken = () => crypto.randomBytes(16).toString("hex");
const json = (response, status, body, headers = {}) => {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(body));
};

const readBody = request => new Promise(resolve => {
  let raw = "";
  request.on("data", chunk => { raw += chunk; });
  request.on("end", () => {
    try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve(null); }
  });
});

function seatFor(room, role) {
  return room.seats[role];
}

function resolveTarget(match, action) {
  if (!action.target && action.target !== 0) return null;
  if (action.type === "attackItem" && action.id === "reset") return action.target;
  return match.enemies.find(enemy => enemy.id === action.target) || null;
}

function applyAction(match, role, action) {
  if (!action || typeof action.type !== "string") return false;
  if (role === "attacker") {
    if (action.type === "deploy") return match.deploy(action.key);
    if (action.type === "attackUpgrade") return match.attackUpgrade(action.name);
    if (action.type === "attackItem") {
      const target = resolveTarget(match, action);
      if (action.id === "siege" || action.id === "unfreeze") return target ? match.attackItem(action.id, target) : false;
      if (action.id === "reset") return action.target ? match.attackItem(action.id, action.target) : false;
      return match.attackItem(action.id, target);
    }
    return false;
  }
  if (action.type === "upgrade") return match.upgrade(action.kind);
  if (action.type === "repair") return match.buyRepair();
  if (action.type === "buyItem") return match.buyItem(action.id);
  if (action.type === "consume") return match.consume(action.id);
  if (action.type === "focus") {
    match.focus = action.enemyId || null;
    return true;
  }
  return false;
}

function allReady(room) {
  return room.seats.attacker && room.seats.defender
    && (room.seats.attacker.bot || room.seats.attacker.ready)
    && (room.seats.defender.bot || room.seats.defender.ready);
}

function runBots(room, now) {
  for (const role of ["attacker", "defender"]) {
    const seat = room.seats[role];
    if (!seat || !seat.bot) continue;
    if (now - room.lastBot[role] < 400) continue;
    room.lastBot[role] = now;
    if (role === "attacker") attackStrategy(room.match, seat.policy);
    else defendStrategy(room.match, seat.policy);
  }
}

function tick(now) {
  for (const room of rooms.values()) {
    if (room.finished) continue;
    if (room.match.phase === "ready") {
      if (allReady(room)) room.match.startWave();
      continue;
    }
    if (room.match.phase !== "combat") { room.finished = true; continue; }
    runBots(room, now);
    for (const role of ["attacker", "defender"]) {
      const queue = room.actions[role];
      while (queue.length) applyAction(room.match, role, queue.shift());
    }
    room.match.step(TICK_MS / 1000 * SPEED);
    room.seq++;
  }
}

function roomState(room, role) {
  return {
    code: room.code,
    role,
    seq: room.seq,
    finished: room.match.phase === "defeat" || room.match.phase === "extracted",
    match: room.match.snapshot(),
    seats: {
      attacker: Boolean(room.seats.attacker),
      defender: Boolean(room.seats.defender)
    }
  };
}

function findSeat(request, body) {
  const room = rooms.get(body.code);
  if (!room) return null;
  const role = body.role;
  const seat = room.seats[role];
  if (!seat || seat.token !== body.token) return null;
  return { room, role, seat };
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function serveStatic(request, response) {
  const urlPath = decodeURIComponent((request.url || "/").split("?")[0]);
  const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const root = path.resolve(__dirname, "..");
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) return json(response, 403, { error: "forbidden" });
  fs.readFile(file, (error, data) => {
    if (error) return json(response, 404, { error: "not found" });
    response.writeHead(200, { "Content-Type": contentTypes[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    response.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" });
    return response.end();
  }
  const cors = { "Access-Control-Allow-Origin": "*" };
  const route = (request.url || "/").split("?")[0];
  if (route.startsWith("/api/")) {
    if (request.method === "POST" && route === "/api/create") {
      const body = await readBody(request);
      if (!body || (body.role !== "attacker" && body.role !== "defender")) return json(response, 400, { error: "role" });
      const code = randomCode();
      const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
      const room = { code, match: new BalanceMatch(balanced, seed), seq: 0, finished: false,
        seats: { attacker: null, defender: null }, actions: { attacker: [], defender: [] }, lastBot: { attacker: 0, defender: 0 } };
      room.seats[body.role] = { token: newToken(), bot: false, ready: true };
      const other = body.role === "attacker" ? "defender" : "attacker";
      if (body.opponentBot) room.seats[other] = { token: newToken(), bot: true, ready: true, policy: body.opponentBot };
      rooms.set(code, room);
      return json(response, 200, { code, role: body.role, token: room.seats[body.role].token }, cors);
    }
    if (request.method === "POST" && route === "/api/join") {
      const body = await readBody(request);
      const room = rooms.get(body?.code);
      if (!room) return json(response, 404, { error: "room" });
      const open = room.seats.attacker ? "defender" : "attacker";
      if (room.seats.attacker && room.seats.defender) return json(response, 409, { error: "full" });
      room.seats[open] = { token: newToken(), bot: false, ready: true };
      return json(response, 200, { code: room.code, role: open, token: room.seats[open].token }, cors);
    }
    if (request.method === "POST" && route === "/api/ready") {
      const body = await readBody(request);
      const found = findSeat(request, body);
      if (!found) return json(response, 403, { error: "seat" }, cors);
      found.seat.ready = true;
      return json(response, 200, { ok: true }, cors);
    }
    if (request.method === "GET" && route === "/api/state") {
      const params = new URL(request.url, "http://localhost").searchParams;
      const room = rooms.get(params.get("code"));
      if (!room) return json(response, 404, { error: "room" }, cors);
      const role = params.get("role");
      const seat = room.seats[role];
      if (!seat || seat.token !== params.get("token")) return json(response, 403, { error: "seat" }, cors);
      return json(response, 200, roomState(room, role), cors);
    }
    if (request.method === "POST" && route === "/api/action") {
      const body = await readBody(request);
      const found = findSeat(request, body);
      if (!found) return json(response, 403, { error: "seat" }, cors);
      if (roomFinished(found.room)) return json(response, 200, { ok: false }, cors);
      found.room.actions[found.role].push(body.action);
      return json(response, 200, { ok: true }, cors);
    }
    return json(response, 404, { error: "route" }, cors);
  }
  if (request.method === "GET") return serveStatic(request, response);
  json(response, 405, { error: "method" }, cors);
});

function roomFinished(room) {
  return room.finished || room.match.phase !== "combat";
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`pvp relay http://localhost:${PORT}/pvp/index.html`);
});

setInterval(() => tick(Date.now()), TICK_MS);
