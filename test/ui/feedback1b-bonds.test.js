// Player report after the public 0.1.0 release (relayed, untested by the user): "奥术盟约不生效".
// The bond works in battle (test/sim/feedback1b-arcane.test.js). What a player can see instead: 标准模拟 (FUNNY) is one
// of the modes whose official modeDataDict inactiveBondIdList switches 奥术 off (with 拉特兰 阿戈尔 卡西米尔 灵巧 奇迹 投资人
// 突袭 独行 绝技), yet 深靛 洛洛 阿罗玛 夕 圣聆初雪 stay in the pool through their other bond (server pool.js) and their cards
// showed 奥术 like any bond: the detail card's chip read "奥术 0/2 未激活" with three 奥术 operators deployed (the server
// used to leave an inactive bond out of m.private.bonds) and the bond popup "在场 0/2 未激活". The cards, chips and popup
// say 本局禁用 for a bond the mode never activates (gameLogic modeOffBonds over config.modes[modeId].inactiveBondIds);
// since 0.1.3 the view also lists it (`off: true`) so the strip can draw the grey disc — still never in ps.bonds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

globalThis.fetch = async (url) => {
  const name = String(url).split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};

const { modeOffBonds } = await import('../../public/js/ui/gameLogic.js');
const { BondChips } = await import('../../public/js/ui/detailPanel.js');
const { ChessCard } = await import('../../public/js/ui/shopBar.js');
const { BondPopup, BondStrip } = await import('../../public/js/ui/bondStrip.js');
const { data, getMode } = await import('../../public/js/data.js');
const { DATA, makeMatch, give, legalTileFor } = await import('../match/harness.js');
const { tileKey } = await import('../../server/match/board.js');

await data.loadAll('chess', 'bonds', 'assets', 'config');

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (typeof v.type === 'function' && !v.props?.children) return;
  yield* walk(v.props?.children);
}
const hasClass = (v, c) => typeof v?.props?.class === 'string' && v.props.class.split(/\s+/).includes(c);
const textOf = (v) => [...walk(v)].flatMap((n) => (Array.isArray(n.props?.children) ? n.props.children : [n.props?.children])).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const chipOf = (vnode, bondId) => [...walk(vnode)].find((v) => v.props?.['data-bond'] === bondId);

const OFF_FUNNY = ['lateranoShip', 'egirShip', 'kazimierzShip', 'skillfulShip', 'arcaneShip', 'miraShip', 'investShip', 'raidShip', 'soloShip', 'suntShip'];

test('modeOffBonds: 标准 (single and multi) switches off the 10 official inactive bonds, 奥术 included; 险境+ none', () => {
  for (const id of ['mode_single_funny', 'mode_multi_funny']) assert.deepEqual([...modeOffBonds(getMode(id))].sort(), [...OFF_FUNNY].sort(), id);
  for (const id of ['mode_single_normal', 'mode_multi_hard', 'mode_single_abyss']) assert.equal(modeOffBonds(getMode(id)).size, 0, id);
  assert.equal(modeOffBonds(null).size, 0);
});

test('a real 标准 match: 奥术 operators are buyable, three on the board never activate the bond — and the card chips say so', () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'FUNNY', humans: 1, seed: 3 }).start();
  h.toPrep(1);
  const m = h.m, ps = h.ps('p_0');
  const members = DATA.bonds.arcaneShip.visibleMembers.filter((id) => m.pool.has(id) && !m.bannedChess.includes(id));
  assert.deepEqual(members.map((id) => DATA.chess[id].name), ['深靛', '洛洛', '阿罗玛', '夕', '圣聆初雪'], 'members kept in the pool by their other bond');
  ps.board.clear();
  const used = new Set();
  for (const id of members.slice(0, 3)) { const t = legalTileFor(m, ps, id, used); used.add(tileKey(t[0], t[1])); give(m, ps, id, 'board', t); }
  ps.recompute();
  assert.equal(ps.bonds.arcaneShip, undefined, 'official: the mode never activates 奥术 — not in the battle state');
  const priv = ps.privateView();
  const arc = priv.bonds.find((b) => b.bondId === 'arcaneShip');
  assert.ok(arc && arc.off === true && arc.active === false && arc.tier === 0 && arc.count === 3, 'the view lists the members as a grey 本局禁用 disc');
  assert.ok(priv.bonds.slice(priv.bonds.findIndex((b) => b.off)).every((b) => b.off), 'off entries come last');
  const off = modeOffBonds(getMode(m.modeId));
  // without the mode's off set the chip would read the new entry as an ordinary inactive bond (在场 3/2，未激活: the
  // first threshold in a 盟约 period, §37.342)
  const bare = chipOf(BondChips({ bondIds: DATA.chess[members[0]].bonds, bonds: priv.bonds }), 'arcaneShip');
  assert.match(bare.props.title, /在场 3\/2，未激活/);
  const chip = chipOf(BondChips({ bondIds: DATA.chess[members[0]].bonds, bonds: priv.bonds, off }), 'arcaneShip');
  assert.ok(hasClass(chip, 'is-off') && !hasClass(chip, 'is-active'));
  assert.equal(chip.props.title, '奥术：本局禁用（该盟约不会激活）');
  assert.match(textOf(chip), /本局禁用/);
  assert.ok(![...walk(chip)].some((v) => hasClass(v, 'dbond__count')), 'no member count');
  // the operator's enabled bond (精准) keeps its normal chip
  const preci = chipOf(BondChips({ bondIds: DATA.chess[members[0]].bonds, bonds: priv.bonds, off }), 'preciShip');
  assert.ok(!hasClass(preci, 'is-off'));
  m.dispose();
});

test("shop / reward card: bond tags carry no 本局禁用 marker (the owner's request, 2026-10-30)", () => {
  const id = 'chess_char_1_17_a'; // 深靛: 奥术 / 精准
  const slot = { kind: 'chess', id, price: 1, basePrice: 1 };
  // §21.62: mode-disabled bonds (奥术 on 标准模拟) are ordinary tags on shop / reward cards. Upstream 0.4.2 still routes
  // `offBonds` to the shop bar; the merged shop bar accepts it for its callers but draws no marker from it.
  const off = modeOffBonds(getMode('mode_single_funny'));
  assert.ok(off.has('arcaneShip'));
  const tags = (offBonds) => [...walk(ChessCard({ slot, idx: 0, priv: { funds: 9, hand: [], board: [], temp: [] }, onBuy() {}, onDetail() {}, offBonds }))].filter((v) => hasClass(v, 'scard__bond'));
  for (const offBonds of [off, modeOffBonds(getMode('mode_single_normal')), null, undefined]) {
    const on = tags(offBonds);
    assert.equal(on.length, 2);
    for (const tag of on) {
      assert.ok(!hasClass(tag, 'is-off'), 'no struck/disabled look');
      assert.equal(tag.props.title, undefined, 'no 本局禁用 tooltip');
    }
    assert.ok(!/本局禁用/.test(textOf(on)), 'no 本局禁用 wording');
    assert.match(textOf(on[0]), /奥术/);
    assert.match(textOf(on[1]), /精准/);
  }
});

test('bond popup: 本局禁用 instead of 未激活, a note, and no misleading member count or 当前效果 numbers', () => {
  const pop = BondPopup({ bondId: 'arcaneShip', entry: null, priv: { board: [], hand: [] }, onClose() {}, off: true });
  const text = textOf(pop);
  assert.match(text, /本局禁用/);
  assert.match(text, /本模式下该盟约不会激活/);
  assert.doesNotMatch(text, /在场/);
  // the 当前效果 block ("提升20% … 68%") would promise an effect the mode never gives; the bond text (盟约效果) stays
  assert.doesNotMatch(text, /当前效果/);
  assert.ok(![...walk(pop)].some((v) => hasClass(v, 'bpop__sec--now')), 'no current-effect section');
  assert.ok([...walk(pop)].some(v => v.props?.class === 'bpop__desc'), 'the bond description remains');
  const plain = textOf(BondPopup({ bondId: 'arcaneShip', entry: null, priv: { board: [], hand: [] }, onClose() {} }));
  assert.match(plain, /未激活/);
  assert.match(plain, /在场/);
  assert.doesNotMatch(plain, /当前效果/, 'enabled bonds also omit the separate current-effect block');
  assert.doesNotMatch(plain, /盟约效果/, 'the description heading is omitted');
});

test('the game screen hands the mode-disabled set to the shop bar, the detail card and the bond popup (the shop bar renders no 本局禁用 marker, §21.62)', () => {
  const src = read('public/js/screens/game.js');
  assert.match(src, /const offBonds = modeOffBonds\(getMode\(pub\?\.modeId\)\)/);
  assert.match(src, /<\$\{ShopBar\}[\s\S]*?offBonds=\$\{offBonds\}/);
  assert.match(src, /<\$\{DetailPanel\}[\s\S]*?offBonds=\$\{offBonds\}/);
  assert.match(src, /<\$\{bondOpen\?\.from === 'info' \? MatchBondDialog : BondPopup\}[\s\S]*?off=\$\{offBonds\.has\(bondPop\.bondId\)\}/);
});

test('the bond popup closes on outside presses, while its own region and toggle triggers handle themselves', () => {
  const src = read('public/js/screens/game.js');
  assert.match(src, /const screen = hudElRef\.current\?\.parentElement/);
  // `.team__fly-bonds .bond`: the 「同盟盟约速查」 flyout's discs toggle the popup themselves (PR #922, §37.347)
  assert.match(src, /if \(!live\.current\.bondOpen \|\| e\.target\?\.closest\?\.\('\.bpop, \.bpop-nav__arrow, \.bslot, \.dbond, \.ibond, \.team__fly-bonds \.bond'\)\) return;\s+setBondOpen\(null\)/);
  assert.match(src, /screen\.addEventListener\('pointerdown', onDown, true\)/);
  assert.match(src, /screen\.removeEventListener\('pointerdown', onDown, true\)/);
});

test('hidden-layer bonds show activation and tiers without a stack badge or layer count', () => {
  for (const bondId of ['maniShip', 'emptyShip', 'soloShip', 'suntShip']) {
    const entry = { bondId, active: true, count: 2, tier: 1, layers: 99 };
    const pop = BondPopup({ bondId, entry, priv: { board: [], hand: [] }, onClose() {} });
  assert.ok(![...walk(pop)].some(v => hasClass(v, 'bpop__layers')), 'non-stacking bonds omit the layer label');
    assert.doesNotMatch(textOf(pop), /99|99 层/);
    const strip = BondStrip({ bonds: [entry], onOpen() {} });
    const disc = [...walk(strip)].find((v) => v.props?.name === DATA.bonds[bondId].name);
    assert.ok(disc);
    assert.equal(disc.props.layers, undefined);
    assert.equal(disc.props.active, true);
    // upstream 0.4.x official sprite ring: 在场人数 over the bond's first threshold (BondDisc members / minCount),
    // not the fork's old SVG `goal` arc (§21.62 ring abandoned, MERGE-GUIDE §1)
    assert.equal(disc.props.members, 2);
    assert.equal(disc.props.minCount, DATA.bonds[bondId].thresholds[0]);
    assert.equal(disc.props.tier, 1);
  }
  const disc = [...walk(BondStrip({ bonds: [{ bondId: 'yanShip', active: true, layers: 12 }], onOpen() {} }))]
    .find((v) => v.props?.name === DATA.bonds.yanShip.name);
  assert.equal(disc.props.layers, 12, 'stacking bonds keep their badge');
});

test('a mode-off bond is an ordinary disc: layers kept, no 本局禁用 marker (DESIGN §21.40 / §21.62)', () => {
  // 灵巧 is on 标准模拟's inactive list, yet 「无需激活盟约」 sources keep feeding it (灵知 +5, 随身身份牌 +3/+6 …) and the
  // server sends them (offBondCounts { count, layers }). §21.40 made the layers visible; §21.62 (2026-10-30) dropped
  // the ✕ and the 本局禁用 label, so under upstream 0.4.2's official sprite ring it shares the ordinary branch:
  // normal `bslot` class, member-progress ring (members / minCount), stack count = layers — only the popup explains off.
  const entry = { bondId: 'skillfulShip', active: false, tier: 0, count: 2, layers: 13, off: true };
  const strip = BondStrip({ bonds: [entry], onOpen() {} });
  const slot = [...walk(strip)].find((v) => v.props?.['data-off'] === '1');
  assert.ok(slot, 'the off bond keeps its slot');
  assert.ok(!hasClass(slot, 'is-off'), 'no disabled look on the slot');
  assert.ok(![...walk(slot)].some((v) => hasClass(v, 'bslot__off') || hasClass(v, 'is-disabled') || hasClass(v, 'bond__ban')), 'no ✕ badge and no 本局禁用 label');
  assert.ok(!/本局禁用/.test(textOf(slot)));
  const disc = [...walk(strip)].find((v) => v.props?.name === DATA.bonds.skillfulShip.name);
  assert.equal(disc.props.members, 2, 'the ring still shows the members in play');
  assert.equal(disc.props.minCount, DATA.bonds.skillfulShip.thresholds[0]);
  assert.equal(disc.props.active, false);
  assert.equal(disc.props.tier, 0);
  assert.equal(disc.props.layers, 13, 'the layers the traits and items granted are visible');
  assert.ok(!disc.props.disabled && !disc.props.cross, 'no ✕ badge');
  assert.doesNotMatch(disc.props.title, /本局禁用/);
  assert.match(disc.props.title, /2\/\d+/);
  // the off entry takes the very same ordinary branch as an ordinary inactive disc: same ring / stack / active props
  const plain = [...walk(BondStrip({ bonds: [{ ...entry, off: false }], onOpen() {} }))]
    .find((v) => v.props?.name === DATA.bonds.skillfulShip.name);
  for (const key of ['layers', 'members', 'minCount', 'active', 'tier', 'disabled', 'cross', 'title']) {
    assert.deepEqual(disc.props[key], plain.props[key], key);
  }
  // zero layers: the ordinary branch passes the numeric total 0 (upstream BondDisc draws its stack); off or not, same
  const none = [...walk(BondStrip({ bonds: [{ ...entry, layers: 0 }], onOpen() {} }))]
    .find((v) => v.props?.name === DATA.bonds.skillfulShip.name);
  assert.equal(none.props.layers, 0);
  // hidden-layer bonds (noStack) never show a layer badge, off or not
  for (const bondId of ['soloShip', 'suntShip']) {
    const hidden = [...walk(BondStrip({ bonds: [{ bondId, active: false, tier: 0, count: 2, layers: 40, off: true }], onOpen() {} }))]
      .find((v) => v.props?.name === DATA.bonds[bondId].name);
    assert.equal(hidden.props.layers, undefined, bondId);
  }
});


test('bond navigation keeps the card and invokes only the requested direction', () => {
  const calls = [];
  const props = { bondId: 'arcaneShip', priv: { board: [], hand: [] }, onClose: () => calls.push('close') };
  const popup = BondPopup({ ...props, place: 'center', onPrevious: () => calls.push('previous'), onNext: () => calls.push('next') });
  const nodes = [...walk(popup)];
  const arrows = nodes.filter(v => hasClass(v, 'bpop-nav__arrow'));
  assert.equal(arrows.length, 2);
  assert.ok(nodes.some(v => hasClass(v, 'bpop')));
  arrows[0].props.onClick();
  arrows[1].props.onClick();
  assert.deepEqual(calls, ['previous', 'next']);
  assert.equal([...walk(BondPopup(props))].filter(v => hasClass(v, 'bpop-nav__arrow')).length, 0);
});


// §37.342: the 盟约 popup has no 阶段 tag at any tier or layer count (the official shows the disc, the name, members /
// first threshold with the check, and 层数; 规程's phase levels: test/ui/bond-stage.test.js)
test('bond header (盟约 data) draws no 阶段 tag at any tier, only the check; 尚未激活 / 本局禁用 unchanged', () => {
  const props = { bondId: 'arcaneShip', priv: { board: [], hand: [] } };
  for (const tier of [1, 2, 3]) {
    const popup = BondPopup({ ...props, entry: { active: true, tier, count: 6, layers: 99 } });
    const nodes = [...walk(popup)];
    assert.equal(nodes.filter(v => hasClass(v, 'bpop__stage')).length, 0, `tier ${tier}`);
    assert.ok(nodes.some(v => hasClass(v, 'bpop__check')), `tier ${tier}`);
    assert.ok(!nodes.some(v => hasClass(v, 'bpop__close') || hasClass(v, 'bpop__sec--now')));
  }
  for (const [off, label] of [[false, '尚未激活'], [true, '本局禁用']]) {
    const popup = BondPopup({ ...props, off, entry: { active: false, tier: 0, count: 0, layers: 99 } });
    assert.equal(textOf([...walk(popup)].find(v => hasClass(v, 'bpop__stage'))), label);
  }
});
