const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('src/game.js', 'utf8');
const start = source.indexOf('function seededHash(');
const end = source.indexOf('function generateWorld(');
assert.ok(start >= 0 && end > start, 'Could not find the terrain and block rules');
const rules = vm.runInNewContext(`const THREE = { MathUtils: { lerp: (a, b, t) => a + (b - a) * t } }; const blockMap = new Map();\n${source.slice(start, end)}\n({ seededHash, terrainHeight, setBlock, getBlock, addTree })`);

test('terrain heights are deterministic integers and vary across the map', () => {
  const positions = Array.from({ length: 25 }, (_, i) => [i - 12, i * 3 - 20]);
  const heights = positions.map(([x, z]) => rules.terrainHeight(x, z));
  assert.deepEqual(positions.map(([x, z]) => rules.terrainHeight(x, z)), heights);
  assert.ok(heights.every(Number.isInteger));
  assert.ok(new Set(heights).size > 1);
  assert.ok(positions.every(([x, z]) => rules.seededHash(x, z) >= 0 && rules.seededHash(x, z) <= 1));
});

test('blocks use distinct coordinates and trees grow wood with leaves', () => {
  rules.setBlock(1, 2, 3, 'stone');
  assert.equal(rules.getBlock(1, 2, 3), 'stone');
  assert.equal(rules.getBlock(1, 3, 2), undefined);
  rules.addTree(10, 10, 3);
  assert.equal(rules.getBlock(10, 4, 10), 'wood');
  assert.equal(rules.getBlock(10, 7, 10), 'wood');
  assert.equal(rules.getBlock(10, 9, 10), 'leaves');
});

// Keep rare movement and edit cases in controlled worlds instead of relying on random walks.
const section = (first, next) => {
  const from = source.indexOf("function " + first + "(");
  const to = source.indexOf("function " + next + "(", from + 1);
  assert.ok(from >= 0 && to > from, "Could not find " + first);
  return source.slice(from, to);
};

function sandbox() {
  return vm.runInNewContext(`
const THREE = { MathUtils: { clamp: (n, lo, hi) => Math.max(lo,Math.min(hi,n)) } };
const blockMap = new Map();
const playerRadius = .29, playerHeight = 1.76;
const spawn = { x: 0, y: 3, z: 0 };
const player = { ...spawn, yaw: 0, velocityY: 0, grounded: false };
const pressedKeys = new Set();
const BLOCKS = [{ id: "stone" }];
let currentTarget = null, selectedBlock = 0, rebuilds = 0;
function updateTarget() {}
function rebuildWorldMeshes() { rebuilds++; }
${section("blockKey", "addTree")}
${section("collidesAt", "updateTarget")}
${section("editTarget", "updateLighting")}
({ player, spawn, pressedKeys, setBlock, getBlock, traceBlocks, updatePlayer,
   editTarget, target: hit => { currentTarget = hit; }, rebuilds: () => rebuilds });
`);
}

test('voxel trace resolves both directions on all axes with the previous cell', () => {
  for (const axis of ['x', 'y', 'z']) {
    for (const sign of [-1, 1]) {
      const s = sandbox();
      const ray = { x: 0, y: 0, z: 0, [axis]: sign };
      const p = { x: 0, y: 0, z: 0, [axis]: 2 * sign };
      s.setBlock(p.x, p.y, p.z, 'dirt');
      const hit = s.traceBlocks({ x: 0, y: 0, z: 0 }, ray);
      assert.equal(hit.type, 'dirt');
      assert.equal(hit[axis], 2 * sign);
      assert.equal(hit.previous[axis], sign);
      assert.equal(s.traceBlocks({ x: 0, y: 0, z: 0 }, ray, 1), null);
    }
  }
  const s = sandbox();
  s.setBlock(0, 0, 0, 'bedrock');
  const inside = s.traceBlocks({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  assert.equal(inside.distance, 0);
  assert.equal(inside.previous, null);
});

test('editing protects bedrock and rejects player overlap, occupied cells and each world edge', () => {
  const s = sandbox();
  s.editTarget(0);
  s.setBlock(2, 3, 0, 'bedrock');
  s.target({ x: 2, y: 3, z: 0, type: 'bedrock', previous: null });
  s.editTarget(0); s.editTarget(2); s.editTarget(1);
  assert.equal(s.getBlock(2, 3, 0), 'bedrock');
  assert.equal(s.rebuilds(), 0);

  s.setBlock(1, 3, 0, 'dirt');
  const hit = { x: 2, y: 3, z: 0, type: 'bedrock' };
  for (const [x,y,z] of [[0,-4,0],[0,13,0],[-25,3,0],[24,3,0],[0,3,-25],[0,3,24],[1,3,0],[0,3,0]]) {
    const before = s.getBlock(x,y,z);
    s.target({ ...hit, previous: { x,y,z } });
    s.editTarget(2);
    assert.equal(s.getBlock(x,y,z), before);
  }
  assert.equal(s.rebuilds(), 0);

  s.target({ ...hit, previous: { x: 3, y: 3, z: 0 } });
  s.editTarget(2);
  assert.equal(s.getBlock(3, 3, 0), 'stone');
  s.target({ x: 3, y: 3, z: 0, type: 'stone', previous: null });
  s.editTarget(0);
  assert.equal(s.getBlock(3, 3, 0), undefined);
  assert.equal(s.rebuilds(), 2);
});

test('movement lands, stops beneath a ceiling, and respawns after a fall', () => {
  const s = sandbox();
  s.setBlock(0, 2, 0, 'stone');
  s.updatePlayer(.2);
  assert.equal(s.player.y, 2.5);
  assert.equal(s.player.grounded, true);
  s.setBlock(0, 5, 0, 'stone');
  s.pressedKeys.add('Space');
  s.updatePlayer(.15);
  assert.equal(s.player.velocityY, 0);
  assert.equal(s.player.y, 2.5);
  assert.equal(s.player.grounded, false);

  s.pressedKeys.clear();
  s.player.y = -9;
  s.updatePlayer(.1);
  assert.deepEqual([s.player.x,s.player.y,s.player.z], [s.spawn.x,s.spawn.y,s.spawn.z]);
  assert.equal(s.player.velocityY, 0);
});

test('walls block each movement axis while sprinting remains faster in open ground', () => {
  const east = sandbox(), north = sandbox(), fast = sandbox(), normal = sandbox();
  east.setBlock(1, 3, 0, 'stone'); north.setBlock(0, 3, -1, 'stone');
  east.pressedKeys.add('KeyD'); north.pressedKeys.add('KeyW');
  east.updatePlayer(.12); north.updatePlayer(.12);
  assert.equal(east.player.x, 0);
  assert.equal(north.player.z, 0);

  for (const fixture of [fast, normal]) fixture.pressedKeys.add('KeyS');
  fast.pressedKeys.add('ShiftRight');
  fast.updatePlayer(.1); normal.updatePlayer(.1);
  assert.ok(fast.player.z > normal.player.z && normal.player.z > 0);
});

test('opposite keys cancel and diagonal movement does not increase speed', () => {
  const still = sandbox(), diagonal = sandbox(), forward = sandbox();
  for (const key of ['KeyW','KeyS','KeyA','KeyD']) still.pressedKeys.add(key);
  still.updatePlayer(.1);
  assert.equal(still.player.x, 0);
  assert.equal(still.player.z, 0);

  diagonal.pressedKeys.add('KeyW');
  diagonal.pressedKeys.add('KeyA');
  forward.pressedKeys.add('KeyW');
  diagonal.updatePlayer(.1);
  forward.updatePlayer(.1);
  assert.ok(diagonal.player.x < 0 && diagonal.player.z < 0);
  assert.ok(Math.abs(Math.hypot(diagonal.player.x, diagonal.player.z) - Math.abs(forward.player.z)) < 1e-10);
});

test('trace stops at its reach and a zero direction never advances beyond the starting voxel', () => {
  const s = sandbox();
  s.setBlock(3, 0, 0, 'stone');
  const origin = { x:0, y:0, z:0 };
  assert.equal(s.traceBlocks(origin,{ x:1, y:0, z:0 }, 2.49), null);
  const endpoint = s.traceBlocks(origin,{ x:1, y:0, z:0 }, 2.5);
  assert.equal(endpoint.distance,2.5);
  assert.equal(endpoint.previous.x,2);
  assert.equal(s.traceBlocks(origin,{ x:0, y:0, z:0 }),null);
});

test('an open jump takes off, but holding jump while airborne cannot reset vertical speed', () => {
  const s = sandbox();
  s.setBlock(0, 2, 0, 'stone');
  s.updatePlayer(.2);
  assert.equal(s.player.grounded,true);
  s.pressedKeys.add('Space');
  s.updatePlayer(.04);
  const velocity = s.player.velocityY;
  assert.ok(s.player.y > 2.5 && velocity > 0);
  s.updatePlayer(.04);
  assert.ok(s.player.velocityY < velocity && s.player.y > 2.5);
  assert.equal(s.player.grounded,false);
});
