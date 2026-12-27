"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

const PORT = 8899;
const SPEED = 25;
const base = `http://localhost:${PORT}`;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(route, body) {
  const response = await fetch(`${base}/api/${route}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  return response.json();
}

async function waitFor(predicate, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const value = await predicate();
    if (value) return value;
    await sleep(80);
  }
  throw new Error("timed out");
}

async function main() {
  const child = spawn(process.execPath, ["pvp/server.js"], {
    env: { ...process.env, PORT: String(PORT), SPEED: String(SPEED) },
    cwd: require("node:path").resolve(__dirname, ".."),
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.on("data", chunk => process.stderr.write(chunk));

  try {
    await waitFor(async () => {
      try { return (await fetch(`${base}/pvp/index.html`)).ok || false; } catch { return false; }
    });

    const page = await (await fetch(`${base}/pvp/index.html`)).text();
    assert.match(page, /双人攻防/);

    const room = await request("create", { role: "attacker", opponentBot: "thickness" });
    assert.equal(room.role, "attacker");
    assert.equal(room.code.length, 4);
    assert(room.token);

    const attacker = { code: room.code, role: "attacker", token: room.token };
    const combat = await waitFor(async () => {
      const state = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
      return state.match?.phase === "combat" ? state : null;
    });
    assert.equal(combat.seats.defender, true, "bot defender seat is present");

    const before = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
    const threatBefore = before.match.attacker.threat;
    assert.equal(before.match.attacker.attackLevels.fire, 0);

    const upgrade = await request("action", { ...attacker, action: { type: "attackUpgrade", name: "fire" } });
    assert.equal(upgrade.ok, true);

    await waitFor(async () => {
      const state = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
      return state.match.attacker.attackLevels.fire === 1 ? state : null;
    });
    await waitFor(async () => {
      const state = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
      return state.match.attacker.threat >= 11 ? state : null;
    });
    const deploy = await request("action", { ...attacker, action: { type: "deploy", key: "line" } });
    assert.equal(deploy.ok, true);
    await waitFor(async () => {
      const state = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
      return state.match.attacker.deployments === 1 ? state : null;
    });
    const after = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
    assert.equal(after.match.attacker.attackLevels.fire, 1);
    assert.equal(after.match.attacker.deployments, 1);
    assert(after.match.attacker.threat < threatBefore, "deploy and upgrade cost threat");
    assert(after.match.enemies.length > 0, "deployed zombies are on the field");

    const terminal = await waitFor(async () => {
      const state = await request(`state?code=${attacker.code}&role=attacker&token=${attacker.token}`);
      return state.finished ? state : null;
    }, 30000);
    assert(["defeat", "extracted"].includes(terminal.match.phase), `terminal phase ${terminal.match.phase}`);

    const two = await request("create", { role: "defender" });
    assert.equal(two.role, "defender");
    const joined = await request("join", { code: two.code });
    assert.equal(joined.role, "attacker");
    const defender = { code: two.code, role: "defender", token: two.token };
    const second = { code: two.code, role: "attacker", token: joined.token };

    const synced = await waitFor(async () => {
      const left = await request(`state?code=${two.code}&role=defender&token=${two.token}`);
      const right = await request(`state?code=${two.code}&role=attacker&token=${joined.token}`);
      return left.match?.phase === "combat" && right.match?.phase === "combat" && left.seats.attacker && left.seats.defender ? { left, right } : null;
    });
    assert.equal(synced.left.match.wave, synced.right.match.wave);

    console.log("PASS create/join, seat sync, bot fill, deploy and upgrade actions, and terminal match.");
  } finally {
    child.kill();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
