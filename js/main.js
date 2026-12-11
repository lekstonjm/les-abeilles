// Les Abeilles — contrôleur de l'application.
import { SCENARIOS, scenarioById, NATIONS } from './scenarios.js';
import {
  createGame, step, DT, endTurnIfDone, issueOrder, cancelQueued, couriersFree, fmtTime, weatherAt, daylight,
  TYPES, ACTIONS, actionsFor, actionNeedsTarget, unitById, moraleWord, scnOf, hqPos, stepTurn, resign, score, armyState,
} from './sim.js';
import { aiOrders } from './ai.js';
import { composeOrderText, letterHeader, signature } from './orders.js';
import { landmarksById } from './terrain.js';
import { drawMap, mapHit, ENEMY_WORD, bearingWord } from './mapview.js';
import { le, de } from './fr.js';
import { Sound } from './audio.js';
import { adviceFor, staffOf } from './advisors.js';
import { spouseOf, composeLove, replyFor, OPENINGS, NEWS, FEELINGS, CLOSINGS } from './letters.js';
import { leaderVisit, visitsLeft, leaderAway, sendLetter, letterPending, visibleFromHQ } from './sim.js';
import { inventory } from './inventory.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const SAVE_KEY = 'abeilles.save.v1';
const TUTO_KEY = 'abeilles.tuto.v1';

const G = {
  st: null, scn: null, dio: null, phase: 'menu', side: 'A', speed: 1, acc: 0, fx: [],
  planners: [], form: { unitId: null, action: null, target: null }, seen: { A: 0, B: 0 }, cameraBySide: {},
  pick: { scn: SCENARIOS[0].id, side: 'A', mode: 'ai', adv: localStorage.getItem('abeilles.adv.v1') !== '0' },
};

/* ------------------------------ écrans ------------------------------ */
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  G.screen = id;
  Sound.setActive(id === 'game');
}

function soundLabel() { $('#btnSound').textContent = `Fond sonore : ${Sound.enabled ? 'oui' : 'non'}`; }

function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  const box = $('#toast');
  while (box.children.length >= 3) box.firstChild.remove();
  box.appendChild(d);
  setTimeout(() => d.remove(), 4300);
}

function banner(msg, ms = 2600) {
  const b = $('#phaseBanner');
  b.textContent = msg;
  b.classList.add('show');
  clearTimeout(banner.t);
  banner.t = setTimeout(() => b.classList.remove('show'), ms);
}

/* ------------------------------ menu ------------------------------ */
function initMenu() {
  $('#btnNew').onclick = () => { buildSelect(); show('select'); };
  $('#btnHelp').onclick = () => { G.helpBack = 'menu'; show('help'); };
  $$('[data-back]').forEach((b) => (b.onclick = () => show(G.helpBack === 'game' && b.closest('#help') ? 'game' : 'menu')));
  $('#btnContinue').hidden = !localStorage.getItem(SAVE_KEY);
  $('#btnContinue').onclick = () => { goLandscape(); loadSaved(); };
  $('#btnStart').onclick = () => startGame(G.pick.scn, G.pick.side, G.pick.mode);
  const advSeg = () => $$('#advChoice button').forEach((x) => x.classList.toggle('on', (x.dataset.adv === '1') === G.pick.adv));
  advSeg();
  $$('#advChoice button').forEach((b) => (b.onclick = () => {
    G.pick.adv = b.dataset.adv === '1';
    localStorage.setItem('abeilles.adv.v1', G.pick.adv ? '1' : '0');
    advSeg();
  }));
  $$('#modeChoice button').forEach((b) => (b.onclick = () => {
    G.pick.mode = b.dataset.mode;
    $$('#modeChoice button').forEach((x) => x.classList.toggle('on', x === b));
    buildSides();
  }));
}

function buildSelect() {
  const box = $('#battleCards');
  box.innerHTML = '';
  for (const s of SCENARIOS) {
    const b = document.createElement('button');
    b.className = 'card' + (s.id === G.pick.scn ? ' on' : '');
    const w0 = s.weather[0];
    b.innerHTML = `<h4>${s.name}</h4><div class="d">${s.date} — ${s.subtitle}</div>
      <div class="vs">${s.sides.A.name} <i>contre</i> ${s.sides.B.name}</div>
      <p>${s.blurb}</p><div class="wx">☁ ${w0.label} · de ${fmtTime(s.start)} à ${fmtTime(s.end)}</div>`;
    b.onclick = () => { G.pick.scn = s.id; buildSelect(); };
    box.appendChild(b);
  }
  buildSides();
}

function buildSides() {
  const s = scenarioById(G.pick.scn);
  const box = $('#sideChoice');
  box.innerHTML = '';
  if (G.pick.mode === 'hotseat') {
    box.innerHTML = `<button class="on" disabled>${s.sides.A.leader} <i>et</i> ${s.sides.B.leader}</button>`;
    return;
  }
  for (const side of ['A', 'B']) {
    const b = document.createElement('button');
    b.className = side === G.pick.side ? 'on' : '';
    b.innerHTML = `${s.sides[side].leader}<br><small>${s.sides[side].name}</small>`;
    b.onclick = () => { G.pick.side = side; buildSides(); };
    box.appendChild(b);
  }
}

/* ------------------------------ partie ------------------------------ */
async function ensureDiorama() {
  if (G.dio) return G.dio;
  const { Diorama } = await import('./render.js');
  G.dio = new Diorama($('#view'));
  initViewControls();
  window.addEventListener('resize', () => { G.dio.resize(); sizeWeather(); });
  requestAnimationFrame(loop);
  return G.dio;
}

function goLandscape() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || document.fullscreenElement) return;
  Promise.resolve(req.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}

function checkRotate() {
  const portrait = innerHeight > innerWidth && innerWidth < 700;
  $('#rotate').hidden = !(G.screen === 'game' && portrait && !G.rotateDismissed);
}

async function startGame(scnId, side, mode) {
  goLandscape();
  const humans = mode === 'hotseat' ? ['A', 'B'] : [side];
  const st = createGame(scnId, { mode, humans });
  st.advisors = !!G.pick.adv;
  await enterGame(st);
  beginTurn();
}

async function enterGame(st) {
  $('#loading').hidden = false;
  await new Promise((r) => setTimeout(r, 30));
  G.st = st;
  G.scn = scnOf(st);
  G.seen = { A: 0, B: 0 };
  G.cameraBySide = {};
  G.briefed = {};
  G.follow = null;
  if (G.mapCam) G.mapCam.init = false;
  show('game');
  checkRotate();
  const dio = await ensureDiorama();
  dio.resize();
  st.viewSide = st.humans[0];
  dio.load(G.scn, st);
  buildLabels();
  $('#loading').hidden = true;
  $('#hudBattle').textContent = G.scn.name;
  $('#hudDate').textContent = G.scn.date;
  sizeWeather();
}

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.st)); $('#btnContinue').hidden = false; } catch (e) { /* plein */ }
}

async function loadSaved() {
  try {
    const st = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!st || !scenarioById(st.scnId)) throw new Error('save');
    await enterGame(st);
    if (st.result) return showEnd();
    beginTurn();
  } catch (e) {
    localStorage.removeItem(SAVE_KEY);
    toast('La sauvegarde est illisible.');
  }
}

function beginTurn() {
  G.planners = [...G.st.humans];
  nextPlanner();
}

function nextPlanner() {
  closePanels();
  if (!G.planners.length) {
    for (const s of ['A', 'B']) if (!G.st.humans.includes(s)) aiOrders(G.st, s);
    return startPlayback();
  }
  const side = G.planners.shift();
  if (G.st.humans.length > 1) {
    G.phase = 'handoff';
    const sd = G.scn.sides[side];
    $('#handoffTitle').textContent = `${sd.leader}, à vous`;
    $('#handoffText').innerHTML = `${G.scn.name}, ${fmtTime(G.st.time)}.<br>Que l'autre joueur détourne les yeux : ${sd.leaderTitle} rédige ses ordres pour la demi-heure qui vient.`;
    show('handoff');
    $('#btnHandoff').onclick = () => { show('game'); enterOrders(side); };
  } else enterOrders(side);
}

function enterOrders(side) {
  G.phase = 'orders';
  G.side = side;
  G.st.viewSide = side;
  const dio = G.dio;
  dio.placeCamera(G.st, side);
  const cam = G.cameraBySide[side];
  if (cam) { dio.yaw = cam.yaw; dio.pitch = cam.pitch; dio.setFov(cam.fov); }
  else {
    const other = side === 'A' ? 'B' : 'A';
    const L = landmarksById(G.scn);
    const tgt = L[G.scn.landmarks.filter((l) => l.vp).sort((a, b) => b.vp - a.vp)[0].id];
    dio.lookAtPoint(G.st, tgt || hqPos(G.st, other));
    dio.setFov(50);
  }
  dio.showOwnCouriers = true;
  $('#tGo').hidden = false;
  $('#tGo').disabled = false;
  $('#playCtl').hidden = true;
  $('#tDesk').disabled = false;
  const sd = G.scn.sides[side];
  banner(`${fmtTime(G.st.time)} — ${sd.leaderTitle[0].toUpperCase() + sd.leaderTitle.slice(1)} rédige ses ordres`);
  updateHud();
  updateJournalBadge();
  G.form = { unitId: null, action: null, target: null };
  refreshAdvisors(true);
  G.briefed = G.briefed || {};
  if (!G.briefed[side] && G.st.turn === 1) {
    G.briefed[side] = true;
    togglePanel('objPanel');
    if (!localStorage.getItem(TUTO_KEY)) G.afterBrief = () => startTutorial();
  }
}

function endOrders() {
  if (G.phase !== 'orders') return;
  G.cameraBySide[G.side] = { yaw: G.dio.yaw, pitch: G.dio.pitch, fov: G.dio.fovTarget };
  nextPlanner();
}

function startPlayback() {
  closePanels();
  const st = G.st;
  if (st.humans.length > 1) {
    // à deux joueurs : la demi-heure s'écoule en coulisses
    G.phase = 'interlude';
    $('#handoffTitle').textContent = `${fmtTime(st.time)} — ${fmtTime(st.turnEnd)}`;
    $('#handoffText').innerHTML = 'Le canon gronde, les estafettes galopent…<br>La bataille fait rage pendant une demi-heure.';
    show('handoff');
    $('#btnHandoff').onclick = null;
    $('#btnHandoff').hidden = true;
    setTimeout(() => {
      stepTurn(st);
      $('#btnHandoff').hidden = false;
      show('game');
      finishTurn();
    }, 1600);
    return;
  }
  G.phase = 'playing';
  G.acc = 0;
  $('#tGo').hidden = true;
  $('#playCtl').hidden = false;
  setSpeed(G.speed);
  banner(`Le temps s'écoule jusqu'à ${fmtTime(st.turnEnd)}`);
  if (!G.follow) {
    const fresh = st.couriers.filter((x) => x.side === G.side && x.phase === 'out' && st.time - x.sentT < 1);
    const c = fresh.find((x) => x.kind === 'visit') || fresh[0];
    if (c) followCourier(c.id, true);
  }
}

function finishTurn() {
  const st = G.st;
  endTurnIfDone(st);
  save();
  if (st.result) return showEnd();
  beginTurn();
}

function setSpeed(s) {
  G.speed = s;
  $$('#playCtl [data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === s));
}

function skipTurn() {
  if (G.phase !== 'playing') return;
  const st = G.st;
  while (st.time < st.turnEnd - 1e-6 && !st.result) G.fx.push(...step(st));
  G.fx = G.fx.slice(-60);
  finishTurn();
}

function showEnd() {
  const st = G.st, scn = G.scn, r = st.result;
  G.phase = 'end';
  localStorage.removeItem(SAVE_KEY);
  $('#btnContinue').hidden = true;
  const human = st.humans.length === 1 ? st.humans[0] : null;
  const wName = r.winner ? scn.sides[r.winner].name : null;
  let title;
  if (!r.winner) title = 'Bataille indécise';
  else if (human) title = r.winner === human ? r.grade : 'Défaite';
  else title = `${r.grade} — ${scn.sides[r.winner].leader}`;
  $('#endTitle').textContent = title;
  const why = { broken: "L'armée vaincue s'est débandée.", time: 'La nuit tombe sur le champ de bataille.', resign: "Un parlementaire s'avance avec un drapeau blanc." }[r.why] || '';
  $('#endText').innerHTML = `${scn.name}, ${scn.date}, ${fmtTime(r.t)}. ${why}${wName ? `<br>La journée appartient à : <b>${wName}</b>.` : ''}`;
  const row = (lbl, a, b) => `<tr><td>${lbl}</td><td>${a}</td><td>${b}</td></tr>`;
  const aA = armyState(st, 'A'), aB = armyState(st, 'B');
  $('#endTable').innerHTML = `<tr><th></th><th>${scn.sides.A.leader}</th><th>${scn.sides.B.leader}</th></tr>` +
    row('Objectifs tenus (points)', r.scores.A.vp, r.scores.B.vp) +
    row('Pertes subies', Math.round(aA.lost).toLocaleString('fr-FR'), Math.round(aB.lost).toLocaleString('fr-FR')) +
    row('Estafettes perdues', st.stats.A.couriersLost, st.stats.B.couriersLost) +
    (scn.naval ? row('Vaisseaux pris', st.stats.A.captured, st.stats.B.captured) : '');
  $('#btnEndMenu').onclick = () => show('menu');
  $('#btnEndAgain').onclick = () => startGame(scn.id, st.humans[0], st.mode);
  setTimeout(() => show('end'), 900);
}

/* ------------------------------ HUD ------------------------------ */
function updateHud() {
  const st = G.st, scn = G.scn;
  if (!st) return;
  $('#hudClock').textContent = fmtTime(st.time);
  const turns = Math.ceil((scn.end - scn.start) / scn.turnMinutes);
  $('#hudTurn').textContent = `Tour ${st.turn} / ${turns} · nuit à ${fmtTime(scn.end)}`;
  const w = weatherAt(scn, st.time);
  const dl = daylight(scn, st.time);
  $('#hudWeather').textContent = w.label + (dl < 0.5 ? ' · la nuit tombe' : '');
  const sd = scn.sides[G.side];
  $('#hudSide').textContent = sd.leader;
  const free = couriersFree(st, G.side), total = st.sides[G.side].couriers;
  const box = $('#hudCouriers');
  if (box.dataset.k !== free + '/' + total) {
    box.dataset.k = free + '/' + total;
    box.innerHTML = '<small>Estafettes&nbsp;</small>' + Array.from({ length: total }, (_, i) => `<svg class="${i < free ? '' : 'busy'}"><use href="#i-horse"/></svg>`).join('');
  }
  if (G.phase === 'playing') {
    const t0 = st.turnEnd - scn.turnMinutes;
    $('#progBar').style.width = `${Math.min(100, ((st.time - t0) / scn.turnMinutes) * 100)}%`;
  }
}

function refreshAdvisors(newTurn) {
  const on = !!(G.st && G.st.advisors);
  $('#tAdv').hidden = !on;
  $('#btnAdv').textContent = `Conseillers : ${on ? 'oui' : 'non'}`;
  if (!on || G.phase !== 'orders') return;
  const n = adviceFor(G.st, G.side).filter((x) => x.order).length;
  $('#advBadge').textContent = n;
  $('#advBadge').hidden = !n;
  if (newTurn && n) { $('#tAdv').classList.remove('pulse'); void $('#tAdv').offsetWidth; $('#tAdv').classList.add('pulse'); }
}

function renderAdvice() {
  const st = G.st, box = $('#advList');
  box.innerHTML = '';
  const list = adviceFor(st, G.side);
  const L = landmarksById(G.scn);
  for (const who of staffOf(st, G.side)) {
    const mine = list.filter((x) => x.who === who);
    if (!mine.length) continue;
    const card = document.createElement('div');
    card.className = 'adv ' + who.mood;
    const ini = who.name.replace(/^(Le|La|L')\s*/i, '').replace(/^prince de /i, '').charAt(0).toUpperCase();
    card.innerHTML = `<div class="med">${ini}</div><div><div class="who">${who.name}<small>${who.title}</small></div><div class="says"></div></div>`;
    const says = card.querySelector('.says');
    for (const s of mine) {
      const p = document.createElement('p');
      p.textContent = `« ${s.text} »`;
      if (s.order) {
        p.className = 'sug';
        const u = unitById(st, s.order.unitId);
        const t = s.order.target ? L[s.order.target] : null;
        const b = document.createElement('button');
        b.textContent = `Dicter : ${u.name} — ${ACTIONS[s.order.action].label.toLowerCase()}${t ? ' ' + t.name : ''}`;
        b.disabled = G.phase !== 'orders';
        if (s.order.action === 'visit') {
          b.textContent = `Y aller en personne : ${u.name}`;
          b.onclick = () => { doVisit(s.order.unitId); renderAdvice(); };
        } else b.onclick = () => {
          G.form = { unitId: s.order.unitId, action: s.order.action, target: s.order.target || null };
          closePanels('desk'); $('#desk').hidden = false; renderDesk();
        };
        p.appendChild(document.createElement('br'));
        p.appendChild(b);
      }
      says.appendChild(p);
    }
    box.appendChild(card);
  }
}

function updateJournalBadge() {
  const n = G.st.journal[G.side].slice(G.seen[G.side] || 0).filter((e) => e.kind !== 'order' && !e.out).length;
  const b = $('#jBadge');
  b.hidden = n <= 0;
  b.textContent = n;
}

/* ------------------------------ panneaux ------------------------------ */
function closePanels(except) {
  for (const id of ['desk', 'mapPanel', 'journal', 'ingame', 'objPanel', 'advPanel', 'invPanel']) if (id !== except) $('#' + id).hidden = true;
  $('#tInv').classList.toggle('on', except === 'invPanel');
  if (except !== 'mapPanel') { G.mapMark = null; $('#mapPoint').hidden = true; }
  $('#tAdv').classList.toggle('on', except === 'advPanel');
  $('#tDesk').classList.toggle('on', except === 'desk');
  $('#tMap').classList.toggle('on', except === 'mapPanel');
  $('#tJournal').classList.toggle('on', except === 'journal');
  $('#tObj').classList.toggle('on', except === 'objPanel');
}

function togglePanel(id) {
  const el = $('#' + id);
  if (!el.hidden) { closePanels(); return; }
  if (id === 'mapPanel') G.mapPick = !$('#desk').hidden && G.phase === 'orders' && !!G.form.unitId;
  closePanels(id);
  el.hidden = false;
  if (id === 'desk') renderDesk();
  if (id === 'advPanel') { renderAdvice(); $('#tAdv').classList.remove('pulse'); $('#advBadge').hidden = true; }
  if (id === 'mapPanel') {
    if (!G.mapCam.init) {
      const mc = $('#mapCanvas');
      const ratio = (mc.clientWidth / 5000) / (mc.clientHeight / 3600);
      const h = hqPos(G.st, G.side);
      G.mapCam = { zoom: Math.max(1, Math.min(1.7, ratio)), cx: (h.x + 2500) / 2, cz: 1800, init: true };
      renderMap(); clampMap();
    }
    renderMap();
  }
  if (id === 'journal') renderJournal();
  if (id === 'objPanel') renderObjectives();
  if (id === 'invPanel') renderInventory();
}

function initPanels() {
  $('#tDesk').onclick = () => {
    if (G.phase !== 'orders') { toast("On n'écrit pas pendant que le temps s'écoule : attendez la fin du tour."); return; }
    togglePanel('desk');
  };
  $('#tMap').onclick = () => togglePanel('mapPanel');
  $('#tJournal').onclick = () => togglePanel('journal');
  $('#tInv').onclick = () => togglePanel('invPanel');
  $$('#invTabs button').forEach((b) => (b.onclick = () => {
    G.invTab = b.dataset.f;
    $$('#invTabs button').forEach((x) => x.classList.toggle('on', x === b));
    renderInventory();
  }));
  $('#mapPointSpy').onclick = () => { const m = G.mapMark; if (m) { closePanels(); aimSpyglass(m.x, m.z, m.what); } };
  $('#mapPointClose').onclick = () => { G.mapMark = null; $('#mapPoint').hidden = true; renderMap(); };
  $('#tObj').onclick = () => togglePanel('objPanel');
  $('#tAdv').onclick = () => togglePanel('advPanel');
  $('#btnAdv').onclick = () => { G.st.advisors = !G.st.advisors; refreshAdvisors(); closePanels(); };
  $('#btnObjOk').onclick = () => { closePanels(); if (G.afterBrief) { const f = G.afterBrief; G.afterBrief = null; f(); } };
  $('#btnTuto').onclick = () => { closePanels(); startTutorial(); };
  $('#rotateDismiss').onclick = () => { G.rotateDismissed = true; checkRotate(); };
  window.addEventListener('resize', checkRotate);
  $('#tSpy').onclick = () => toggleSpy();
  $('#tGo').onclick = () => endOrders();
  $('#tSkip').onclick = () => skipTurn();
  $$('#playCtl [data-speed]').forEach((b) => (b.onclick = () => setSpeed(+b.dataset.speed)));
  $('#tMenu').onclick = () => togglePanel('ingame');
  $$('[data-close]').forEach((b) => (b.onclick = () => closePanels()));
  $('#btnResume').onclick = () => closePanels();
  $('#letterText').onclick = finishLetter;
  $('#btnVisit').onclick = () => { if (G.form.unitId) doVisit(G.form.unitId); };
  $('#btnLove').onclick = () => openLove(!G.love);
  $('#btnLoveBack').onclick = () => openLove(false);
  $('#btnLoveSend').onclick = sendLove;
  $('#loveText').onclick = finishLetter;
  document.querySelectorAll('#jFilters button').forEach((b) => (b.onclick = () => {
    G.jFilter = b.dataset.f;
    document.querySelectorAll('#jFilters button').forEach((x) => x.classList.toggle('on', x === b));
    renderJournal();
  }));
  $('#btnSound').onclick = () => { Sound.setEnabled(!Sound.enabled); soundLabel(); };
  soundLabel();
  window.addEventListener('pointerdown', () => Sound.unlock(), { capture: true });
  window.addEventListener('keydown', () => Sound.unlock(), { capture: true });
  $('#btnHelp2').onclick = () => { closePanels(); G.helpBack = 'game'; show('help'); };
  $('#btnQuit').onclick = () => { save(); closePanels(); G.phase = 'menu'; show('menu'); };
  $('#btnResign').onclick = () => {
    if (!confirm("Demander l'armistice ? La bataille sera perdue.")) return;
    resign(G.st, G.side); closePanels(); showEnd();
  };
  $('#targetSel').onchange = (e) => { G.form.target = e.target.value || null; renderLetter(); };
  $('#btnSeal').onclick = sealOrder;
  $('#btnPickMap').onclick = () => togglePanel('mapPanel');
  initMapControls();
  window.addEventListener('keydown', (e) => {
    if (G.screen !== 'game' || e.target.tagName === 'SELECT' || !$('#coach').hidden) return;
    if (e.code === 'Space') { e.preventDefault(); toggleSpy(); }
    else if (e.key === 'c' || e.key === 'C' || e.key === 'm') togglePanel('mapPanel');
    else if (e.key === 'e' || e.key === 'E') $('#tDesk').click();
    else if (e.key === 'j' || e.key === 'J') togglePanel('journal');
    else if (e.key === 't' || e.key === 'T') togglePanel('invPanel');
    else if (e.key === 'o' || e.key === 'O') togglePanel('objPanel');
    else if ((e.key === 'a' || e.key === 'A') && G.st && G.st.advisors) togglePanel('advPanel');
    else if (e.key === 'Escape') closePanels();
    else if (e.key === 'Enter' && G.phase === 'orders' && $('#desk').hidden) endOrders();
    else if (e.key === 'ArrowLeft') G.dio.addLook(0.05 * G.dio.fov / 50, 0);
    else if (e.key === 'ArrowRight') G.dio.addLook(-0.05 * G.dio.fov / 50, 0);
    else if (e.key === 'ArrowUp') G.dio.addLook(0, 0.03 * G.dio.fov / 50);
    else if (e.key === 'ArrowDown') G.dio.addLook(0, -0.03 * G.dio.fov / 50);
    else if (e.key === '+' || e.key === '=') G.dio.setFov(G.dio.fovTarget / 1.3);
    else if (e.key === '-') G.dio.setFov(G.dio.fovTarget * 1.3);
  });
}

function toggleSpy() {
  stopFollow();
  const d = G.dio;
  if (d.fovTarget < 30) d.setFov(50); else d.setFov(11);
}

/* ---- écritoire ---- */
function openLove(on) {
  G.love = on;
  if (on && !G.lovePick) G.lovePick = { open: 0, news: 'vrai', feel: 0, close: 0 };
  $('.desk-body .letter:not(.love-letter)').hidden = on;
  $('#loveDesk').hidden = !on;
  if (on) renderLove(); else renderLetter();
}

function renderLove() {
  const st = G.st, side = G.side, sp = spouseOf(st, side), P = G.lovePick;
  $('#loveHead').textContent = letterHeader(st, side);
  const box = $('#lovePicks');
  box.innerHTML = '';
  const row = (label, items, key) => {
    const r = document.createElement('div'); r.className = 'row';
    r.innerHTML = `<span>${label}</span>`;
    items.forEach((it, i) => {
      const b = document.createElement('button');
      const val = it.id ?? i;
      b.textContent = (it.label ?? it).replace('{n}', sp.name);
      b.className = P[key] === val ? 'on' : '';
      b.onclick = () => { P[key] = val; renderLove(); };
      r.appendChild(b);
    });
    box.appendChild(r);
  };
  row('Commencer', OPENINGS, 'open');
  row('Nouvelles', NEWS, 'news');
  row('Le cœur', FEELINGS, 'feel');
  row('Finir', CLOSINGS, 'close');
  const pending = letterPending(st, side);
  writeLetter(composeLove(st, side, P), true, $('#loveText'));
  const s = $('#btnLoveSend');
  s.disabled = pending || G.phase !== 'orders';
  s.textContent = pending ? 'Un courrier est déjà en route : attendez la réponse' : 'Cacheter de cire rouge et confier au courrier';
}

function sendLove() {
  const st = G.st, side = G.side, sp = spouseOf(st, side);
  finishLetter();
  Sound.seal();
  const text = composeLove(st, side, G.lovePick);
  const rep = replyFor(st, side, G.lovePick);
  sendLetter(st, side, { text, toWhom: sp.to, reply: rep.text, from: rep.from });
  toast(`La lettre ${sp.to} part au grand galop. La réponse mettra un bon moment à venir…`);
  openLove(false);
  updateJournalBadge();
}

function renderDesk() {
  const st = G.st, side = G.side, scn = G.scn;
  const K = st.knowledge[side].own;
  const list = $('#unitList');
  list.innerHTML = '';
  const units = st.units.filter((u) => u.side === side && u.status !== 'reserve');
  const L = landmarksById(scn);
  for (const u of units) {
    const r = K[u.id] || {};
    const b = document.createElement('button');
    const gone = r.status === 'destroyed' || r.status === 'captured';
    b.className = 'uitem' + (G.form.unitId === u.id ? ' on' : '') + (gone ? ' gone' : '');
    const near = r.x !== undefined ? nearestName(r.x, r.z) : '?';
    const inFlight = st.couriers.filter((c) => c.side === side && c.unitId === u.id && c.phase === 'out' && c.kind !== 'visit').length;
    const visiting = st.couriers.some((c) => c.side === side && c.unitId === u.id && c.phase === 'out' && c.kind === 'visit');
    const queued = st.sides[side].queue.filter((o) => o.unitId === u.id).length;
    const how = r.how === 'seen' ? 'vue à la longue-vue' : r.how === 'initial' ? 'position initiale' : 'rapport';
    b.innerHTML = `<span class="ty ${u.type}"></span><b>${u.name}</b><br>
      <span class="meta">Gén. ${u.gen.name} · fermeté ${stars(u.gen.moral, 0.6, 1.45)} · initiative ${stars(u.gen.autonomy, 0, 1)}</span><br>
      <span class="meta">${how} de ${fmtTime(r.t ?? st.time)} : ${r.men ? '~' + r.men.toLocaleString('fr-FR') + ' h, ' : ''}${moraleWord(r.morale ?? 80, r.status)}, près ${de(near)}${r.task ? ' — ' + r.task : ''}</span>
      ${inFlight ? `<br><span class="st">✉ estafette en route</span>` : ''}${visiting ? `<br><span class="st">🐎 ${scn.sides[side].leaderTitle} se rend auprès d'elle</span>` : ''}${queued ? `<br><span class="st">⌛ ordre en attente d'un cavalier</span>` : ''}`;
    b.onclick = () => { selectRecipient(u.id); };
    if (gone) b.disabled = true;
    list.appendChild(b);
  }
  // cibles
  const sel = $('#targetSel');
  sel.innerHTML = '<option value="">— choisir —</option>' + [...scn.landmarks].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    .map((l) => `<option value="${l.id}">${l.vp ? '★ ' : ''}${l.name}</option>`).join('');
  renderLetter();
  renderDispatches();
  $('#deskCouriers').textContent = `${couriersFree(st, side)} estafette(s) disponible(s) sur ${st.sides[side].couriers}`;
  $('#letterHead').textContent = letterHeader(st, side);
  $('#letterSig').textContent = signature(st, side);
  const sp = spouseOf(st, side);
  $('#btnLove').hidden = !sp;
  if (sp) $('#btnLove').textContent = `✉ Écrire à ${sp.name}`;
  if (!sp && G.love) openLove(false);
  if (G.love) renderLove();
}

function stars(v, lo, hi) {
  const n = Math.max(1, Math.min(5, Math.round(((v - lo) / (hi - lo)) * 4) + 1));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function nearestName(x, z) {
  let best = null, bd = Infinity;
  for (const l of G.scn.landmarks) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } }
  return best ? best.name : '?';
}

function selectRecipient(id) {
  const u = unitById(G.st, id);
  G.form.unitId = id;
  const acts = actionsFor(u.type);
  if (!acts.includes(G.form.action)) G.form.action = acts[0];
  if (!$('#desk').hidden) renderDesk();
}

// la lettre s'écrit à la plume : seule la partie qui change est réécrite
const pen = { text: '', shown: 0, raf: 0, stop: null, el: null };
function writeLetter(text, animate = false, el = $('#letterText')) {
  if (pen.el !== el) { pen.el = el; pen.text = ''; pen.shown = 0; }
  cancelAnimationFrame(pen.raf);
  if (pen.stop) { pen.stop(); pen.stop = null; }
  let k = 0;
  const cur = pen.text.slice(0, pen.shown);
  while (k < cur.length && k < text.length && cur[k] === text[k]) k++;
  pen.text = text;
  if (!animate || k >= text.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pen.shown = text.length; el.textContent = text; el.classList.remove('writing'); return;
  }
  const CPS = 70; // lettres par seconde
  const t0 = performance.now(), start = k;
  pen.stop = Sound.quill((text.length - k) / CPS);
  el.classList.add('writing');
  const tick = (now) => {
    pen.shown = Math.min(text.length, start + Math.floor(((now - t0) / 1000) * CPS));
    el.textContent = text.slice(0, pen.shown);
    if (pen.shown < text.length) pen.raf = requestAnimationFrame(tick);
    else { el.classList.remove('writing'); if (pen.stop) { pen.stop(); pen.stop = null; } }
  };
  pen.raf = requestAnimationFrame(tick);
}
function finishLetter() { if (pen.shown < pen.text.length) writeLetter(pen.text); }

function renderLetter() {
  const st = G.st, f = G.form;
  const u = f.unitId ? unitById(st, f.unitId) : null;
  const box = $('#actionBtns');
  box.innerHTML = '';
  $('#targetSel').value = f.target || '';
  if (!u) {
    $('#letterTo').innerHTML = 'Choisissez le destinataire dans la liste.';
    writeLetter('');
    $('#btnSeal').disabled = true;
    highlightTarget(null);
    return;
  }
  $('#letterTo').innerHTML = `À <b>${u.gen.name}</b>, commandant « ${u.name} » <span class="muted">(${TYPES[u.type].label.toLowerCase()})</span>`;
  for (const a of actionsFor(u.type)) {
    const b = document.createElement('button');
    b.textContent = a === 'attack' && u.type === 'cav' ? 'Charger' : ACTIONS[a].label;
    b.className = f.action === a ? 'on' : '';
    b.onclick = () => { f.action = a; renderLetter(); };
    box.appendChild(b);
  }
  const need = actionNeedsTarget(f.action);
  $('.targets').style.visibility = need ? 'visible' : 'hidden';
  const ok = f.action && (!need || f.target);
  if (ok) {
    writeLetter(composeOrderText(st, G.side, { unitId: u.id, action: f.action, target: need ? f.target : null }), true);
  } else writeLetter(need ? '… (désignez un point de repère)' : '');
  $('#btnSeal').disabled = !ok;
  highlightTarget(need ? f.target : null);
  renderVisitBtn(u);
}

function renderVisitBtn(u) {
  const st = G.st, side = G.side, b = $('#btnVisit');
  const sd = G.scn.sides[side];
  const n = visitsLeft(st, side);
  if (G.scn.naval || !u) { b.hidden = true; return; }
  b.hidden = false;
  const away = leaderAway(st, side);
  const r = st.knowledge[side].own[u.id] || {};
  const gone = r.status === 'destroyed' || r.status === 'captured';
  b.disabled = !n || away || gone || G.phase !== 'orders';
  b.textContent = away ? `${cap(sd.leaderTitle)} est déjà parti au galop` : n ? `🐎 Me rendre moi-même auprès de cette troupe (${n} visite${n > 1 ? 's' : ''} restante${n > 1 ? 's' : ''})` : 'Plus de visites possibles aujourd\'hui';
  b.title = 'Sa présence ranime la troupe et ses voisines : moral regagné, pertes mieux supportées pendant une heure, ralliement si elle fuyait loin de l\'ennemi.';
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function doVisit(unitId) {
  const st = G.st, side = G.side;
  const u = unitById(st, unitId);
  const c = leaderVisit(st, side, unitId);
  const sd = G.scn.sides[side];
  if (!c) { toast(`${cap(sd.leaderTitle)} ne peut pas partir maintenant.`); return; }
  toast(`On selle le cheval blanc : ${sd.leaderTitle} partira rejoindre « ${u.name} » dès que le temps s'écoulera.`);
  renderDesk(); updateHud(); refreshAdvisors();
}

function renderDispatches() {
  const st = G.st, side = G.side;
  const box = $('#dispatches');
  const rows = [];
  for (const o of st.sides[side].queue) {
    const u = unitById(st, o.unitId);
    rows.push(`<div class="d"><span class="s">en attente d'un cavalier</span><span>${u.name} — ${ACTIONS[o.action].label.toLowerCase()}</span><button data-cancel="${o.id}">annuler</button></div>`);
  }
  for (const s of [...st.sides[side].sent].reverse().slice(0, 12)) {
    const u = unitById(st, s.unitId);
    const label = { out: `partie à ${fmtTime(s.sentT)}, en route`, delivered: `partie à ${fmtTime(s.sentT)}, sans nouvelles`, back: `partie à ${fmtTime(s.sentT)}, revenue`, lost: `partie à ${fmtTime(s.sentT)}, sans nouvelles` }[s.state];
    const live = st.couriers.find((c) => c.id === s.courierId);
    rows.push(`<div class="d"><span class="s">${label}</span><span>${u ? u.name : '?'}</span>${live ? `<button data-follow="${live.id}">suivre à la longue-vue</button>` : ''}</div>`);
  }
  box.innerHTML = rows.length ? rows.join('') : '<span class="muted">Aucune dépêche expédiée pour l\'instant.</span>';
  box.querySelectorAll('[data-follow]').forEach((b) => (b.onclick = () => { closePanels(); followCourier(b.dataset.follow); }));
  box.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = () => { cancelQueued(st, side, b.dataset.cancel); renderDesk(); updateHud(); }));
}

function sealOrder() {
  const st = G.st, f = G.form;
  const u = unitById(st, f.unitId);
  if (!u) return;
  finishLetter();
  Sound.seal();
  const need = actionNeedsTarget(f.action);
  const order = { unitId: u.id, action: f.action, target: need ? f.target : null };
  order.text = composeOrderText(st, G.side, order);
  const free = couriersFree(st, G.side);
  issueOrder(st, G.side, order);
  toast(free > 0 ? `Une estafette se met en selle pour ${u.name} : elle partira au galop dès que le temps s'écoulera.` : `Tous les cavaliers sont en course : la dépêche attendra le prochain retour.`);
  G.form = { unitId: null, action: null, target: null };
  renderDesk();
  updateHud();
  refreshAdvisors();
}

function highlightTarget(id) {
  for (const el of G.labelEls || []) el.el.classList.toggle('target', el.id === id);
}

/* ---- suivre une estafette ---- */
function followCourier(id, auto) {
  const c = G.st.couriers.find((x) => x.id === id);
  if (!c) return;
  G.follow = { id, unitId: c.unitId, kind: c.kind };
  const u = unitById(G.st, c.unitId);
  const who = c.kind === 'visit' ? `${G.scn.sides[c.side].leaderTitle} et son escorte, partis` : "l'estafette partie";
  toast(`${auto ? 'La longue-vue suit' : 'Vous suivez'} ${who} pour « ${u.name} ». Faites glisser la vue pour reprendre la main.`);
}

let roseYaw = null;
function updateRose() {
  const y = G.dio.yaw;
  if (roseYaw !== null && Math.abs(y - roseYaw) < 0.002) return;
  roseYaw = y;
  $('#roseCard').setAttribute('transform', `rotate(${(y * 180) / Math.PI})`);
  $('#roseWord').textContent = bearingWord(y);
}

function stopFollow() {
  if (!G.follow) return;
  G.follow = null;
}

/* ---- carte ---- */
function clampMap() {
  const m = G.mapCam;
  m.zoom = Math.max(1, Math.min(6, m.zoom));
  const v = G.mapView;
  const halfW = v ? v.W / 2 / (v.k0 * m.zoom) : 0, halfH = v ? v.H / 2 / (v.k0 * m.zoom) : 0;
  m.cx = Math.max(Math.min(halfW, 2500), Math.min(5000 - Math.min(halfW, 2500), m.cx));
  m.cz = Math.max(Math.min(halfH, 1800), Math.min(3600 - Math.min(halfH, 1800), m.cz));
}

function zoomMapAt(f, sx, sy) {
  const m = G.mapCam, v = G.mapView;
  if (!v) return;
  const [wx, wz] = v.toWorld(sx, sy);
  const nz = Math.max(1, Math.min(6, m.zoom * f));
  const k = v.k0 * nz;
  m.cx = wx - (sx - v.W / 2) / k;
  m.cz = wz - (sy - v.H / 2) / k;
  m.zoom = nz;
  clampMap();
  renderMap();
}

function mapTap(sx, sy) {
  const v = G.mapView;
  const uid = mapHit(v, sx, sy, true);
  if (uid && G.phase === 'orders' && !G.mapPick) {
    selectRecipient(uid);
    closePanels('desk'); $('#desk').hidden = false; renderDesk();
    return;
  }
  const eid = !G.mapPick && mapHit(v, sx, sy, 'enemy');
  if (eid) {
    const e = G.st.knowledge[G.side].enemy[eid];
    const near = nearestName(e.x, e.z);
    const who = e.ident && e.name ? `« ${e.name} » (${(ENEMY_WORD[e.type] || 'troupe ennemie').toLowerCase()})` : (ENEMY_WORD[e.type] || 'Troupe ennemie') + ', non identifiée';
    G.dio.lookAtPoint(G.st, e);
    G.dio.setFov(Math.min(G.dio.fovTarget, 14));
    closePanels();
    toast(`${who} : environ ${e.men.toLocaleString('fr-FR')} hommes, vue à ${fmtTime(e.t)} près ${de(near)}${e.status === 'routed' ? ', en déroute' : ''}. La longue-vue s'y tourne.`);
    return;
  }
  const id = mapHit(v, sx, sy);
  if (!id) { const [wx, wz] = v.toWorld(sx, sy); markMap(wx, wz); return; }
  if (G.mapPick && G.phase === 'orders') {
    G.form.target = id;
    closePanels('desk'); $('#desk').hidden = false; renderDesk();
  } else {
    const l = landmarksById(G.scn)[id];
    G.dio.lookAtPoint(G.st, l);
    G.dio.setFov(Math.min(G.dio.fovTarget, 14));
    closePanels();
    toast(`La longue-vue se tourne vers ${le(l.name)}.`);
  }
}

function initMapControls() {
  const mc = $('#mapCanvas');
  G.mapCam = { zoom: 1, cx: 2500, cz: 1800 };
  const ptrs = new Map();
  let drag = null, pinch = null;
  const rel = (e) => { const r = mc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  mc.addEventListener('pointerdown', (e) => {
    mc.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, rel(e));
    if (ptrs.size === 1) drag = { p: rel(e), moved: 0 };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) };
      drag = null;
    }
  });
  mc.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, rel(e));
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomMapAt(d / pinch.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch.d = d;
      return;
    }
    if (drag) {
      const p = rel(e);
      const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.p = p;
      if (drag.moved > 6 && G.mapView) {
        const k = G.mapView.k;
        G.mapCam.cx -= dx / k; G.mapCam.cz -= dy / k;
        clampMap(); renderMap();
      }
    }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (drag && drag.moved <= 6 && ptrs.size === 0) mapTap(...rel(e));
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0) drag = null;
  };
  mc.addEventListener('pointerup', up);
  mc.addEventListener('pointercancel', up);
  mc.addEventListener('wheel', (e) => { e.preventDefault(); zoomMapAt(Math.exp(-e.deltaY * 0.0015), ...rel(e)); }, { passive: false });
  $('#mapZoomIn').onclick = () => zoomMapAt(1.5, mc.clientWidth / 2, mc.clientHeight / 2);
  $('#mapZoomOut').onclick = () => zoomMapAt(1 / 1.5, mc.clientWidth / 2, mc.clientHeight / 2);
  $('#rose').onclick = () => {
    stopFollow();
    G.dio.yaw = 0;
    toast('La longue-vue se tourne plein nord.');
  };
  $('#mapKey').onclick = () => { $('#mapLegend').hidden = !$('#mapLegend').hidden; };
  $('#mapHome').onclick = () => { G.mapCam = { zoom: 1, cx: 2500, cz: 1800 }; renderMap(); };
  $('#mapHq').onclick = () => { const h = hqPos(G.st, G.side); G.mapCam = { zoom: 2.5, cx: h.x, cz: h.z }; clampMap(); renderMap(); };
}

function renderMap() {
  if ($('#mapPanel').hidden) return;
  G.mapView = drawMap($('#mapCanvas'), G.scn, G.st, G.side, { yaw: G.dio.yaw, fov: G.dio.fov, target: G.form.target, selected: G.form.unitId, mark: G.mapMark, ...G.mapCam });
}

/* ---- point désigné, longue-vue, inventaire ---- */
const WIND8 = ['au nord', 'au nord-est', "à l'est", 'au sud-est', 'au sud', 'au sud-ouest', "à l'ouest", 'au nord-ouest'];
function spotWords(x, z) {
  const hq = hqPos(G.st, G.side);
  const d = Math.hypot(x - hq.x, z - hq.z);
  const b = ((Math.atan2(x - hq.x, -(z - hq.z)) * 180) / Math.PI + 360) % 360;
  const dist = d < 1000 ? `${Math.round(d / 50) * 50} m` : `${(Math.round(d / 100) / 10).toLocaleString('fr-FR')} km`;
  return { d, txt: `à ${dist} ${WIND8[Math.round(b / 45) % 8]} de la tente, près ${de(nearestName(x, z))}` };
}

function aimSpyglass(x, z, what) {
  stopFollow();
  const hq = hqPos(G.st, G.side);
  const d = Math.max(60, Math.hypot(x - hq.x, z - hq.z));
  G.dio.lookAtPoint(G.st, { x, z });
  G.dio.setFov(Math.max(5, Math.min(30, (2 * Math.atan(260 / d) * 180) / Math.PI)));
  const seen = visibleFromHQ(G.st, G.side, x, z, true);
  toast(`La longue-vue se tourne vers ${what || 'le point désigné'}, ${spotWords(x, z).txt}.${seen ? '' : " On n'y distingue pas grand-chose d'ici : relief, bois, distance ou temps bouché."}`);
}

function markMap(x, z, opts = {}) {
  G.mapMark = { x, z, r: opts.r || 0, label: opts.label || '', what: opts.what };
  const seen = visibleFromHQ(G.st, G.side, x, z, true);
  $('#mapPointText').innerHTML = `${opts.html || '<b>Point désigné</b>'}<br><span class="muted">${spotWords(x, z).txt} · ${seen ? 'en vue depuis la tente' : 'hors de vue depuis la tente'}</span>`;
  $('#mapPoint').hidden = false;
  renderMap();
}

function showOnMap(x, z, opts) {
  closePanels('mapPanel');
  $('#mapPanel').hidden = false;
  G.mapPick = false;
  G.mapCam = { ...G.mapCam, zoom: Math.max(G.mapCam.zoom || 1, 2.6), cx: x, cz: z, init: true };
  renderMap(); clampMap();
  markMap(x, z, opts);
}

const TYPE_ICON = { inf: '╳', cav: '╱', art: '●', ship: '⛵', frigate: '⛵' };
function ago(m) { m = Math.round(m); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `il y a ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; }
const km = (r) => (r >= 1000 ? (Math.round(r / 100) / 10).toLocaleString('fr-FR') + ' km' : Math.round(r / 50) * 50 + ' m');

function renderInventory() {
  if ($('#invPanel').hidden || !G.st) return;
  const tab = G.invTab || 'own';
  const list = inventory(G.st, G.side).filter((e) => e.own === (tab === 'own'));
  const box = $('#invList');
  const groups = { sure: 'Position avérée', guess: 'Position supposée', lost: tab === 'own' ? 'Perdues ou sans nouvelles' : 'Perdues de vue ou hors de combat' };
  const nameOf = (e) => (e.name ? `« ${e.name} »` : (ENEMY_WORD[e.type] || 'Troupe ennemie') + ' non identifiée');
  const html = [];
  for (const cat of ['sure', 'guess', 'lost']) {
    const rows = list.filter((e) => e.cat === cat);
    html.push(`<h3 class="inv-h ${cat}">${groups[cat]} <span class="muted">(${rows.length})</span></h3>`);
    if (!rows.length) { html.push('<p class="muted inv-none">Aucune.</p>'); continue; }
    for (const e of rows) {
      const src = e.own ? (e.how === 'seen' ? 'vue' : e.how === 'initial' ? 'position de départ' : 'rapport') : 'vue';
      const when = `${src} à <b>${fmtTime(e.t)}</b> (${ago(e.age)})`;
      const lines = [];
      if (cat === 'lost') lines.push(`<span class="why">${e.why}</span> — dernière position près ${de(e.near)}, ${when}`);
      else lines.push(`Près ${de(e.near)}, ${when}`);
      if (e.own && cat !== 'lost') lines.push(`${e.men.toLocaleString('fr-FR')} h · ${moraleWord(e.morale, e.status)}${e.task ? ' · ' + e.task : ''}`);
      if (!e.own && cat !== 'lost') lines.push(`~${e.men.toLocaleString('fr-FR')} h estimés${e.status === 'routed' ? ' · en déroute' : ''}`);
      if (e.presumed) {
        const p = e.presumed;
        lines.push(`<i>Supposée</i> : ${p.verb} ${le(p.lm)}${p.arrived ? ', devrait y être depuis ' + fmtTime(p.eta) : p.started ? `, en chemin · arrivée vers ${fmtTime(p.eta)}` : `, va se mettre en marche · arrivée vers ${fmtTime(p.eta)}`}`);
      } else if (e.radius) lines.push(`<i>Supposée</i> : a pu se déplacer de ${km(e.radius)} depuis`);
      if (e.pending) lines.push(`✉ Ordre en route (parti à ${fmtTime(e.pending.sentT)})`);
      const btnWrite = e.own && cat !== 'lost' && G.phase === 'orders' ? `<button data-w="${e.id}">✉ Écrire</button>` : '';
      html.push(`<div class="inv-row ${e.own ? 'own' : 'foe'} ${cat}"><span class="ic">${TYPE_ICON[e.type] || '•'}</span><div class="tx"><b>${nameOf(e)}</b>${e.own && e.gen ? ` <span class="muted">· ${e.gen}</span>` : ''}<br>${lines.join('<br>')}</div><div class="bt"><button data-m="${e.id}">🗺 Carte</button><button data-s="${e.id}">🔭 Longue-vue</button>${btnWrite}</div></div>`);
    }
  }
  box.innerHTML = html.join('');
  const byId = new Map(list.map((e) => [e.id, e]));
  const spot = (e) => ({ x: e.gx ?? e.x, z: e.gz ?? e.z });
  box.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
    const e = byId.get(b.dataset.m);
    const p = spot(e);
    const kind = e.cat === 'sure' ? 'position avérée' : e.cat === 'guess' ? 'position supposée' : 'dernière position connue';
    const detail = e.presumed ? `${e.how === 'seen' ? 'vue' : 'rapport'} à ${fmtTime(e.t)}, puis ${e.presumed.verb} ${le(e.presumed.lm)}` : `${e.own && e.how !== 'seen' ? 'rapport' : 'vue'} à ${fmtTime(e.t)} (${ago(e.age)})${e.radius ? ` · a pu aller jusqu'à ${km(e.radius)}` : ''}`;
    showOnMap(p.x, p.z, { r: e.radius || 0, label: e.own ? '' : (e.name ? '' : ENEMY_WORD[e.type] || ''), what: nameOf(e), html: `<b>${nameOf(e)}</b> — ${kind}<br>${detail}` });
  }));
  box.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => {
    const e = byId.get(b.dataset.s);
    const p = spot(e);
    closePanels();
    aimSpyglass(p.x, p.z, nameOf(e) + (e.cat === 'sure' ? '' : e.cat === 'guess' ? ' (là où on la suppose)' : " (là où on l'a vue pour la dernière fois)"));
  }));
  box.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => {
    selectRecipient(b.dataset.w);
    closePanels('desk'); $('#desk').hidden = false; renderDesk();
  }));
}

/* ---- ordre du jour ---- */
function renderObjectives() {
  const st = G.st, scn = G.scn, side = G.side;
  const sd = scn.sides[side], other = side === 'A' ? 'B' : 'A';
  const b = scn.brief[side];
  const L = landmarksById(scn);
  $('#objSub').textContent = `${sd.leader} · ${sd.name}`;
  $('#objTitle').textContent = b.title;
  $('#objText').textContent = b.text;
  $('#objTip').textContent = b.tip;
  $('#objTip').hidden = st.turn > 2;
  $('#objRules').textContent = `La bataille s'achève à la nuit, à ${fmtTime(scn.end)}. On compte alors les objectifs ★ tenus et les pertes infligées. Briser l'armée adverse — la moitié de ses forces perdue ou en déroute — donne une victoire immédiate.`;
  const goals = [...b.goals, ...scn.landmarks.filter((l) => l.vp && !b.goals.includes(l.id)).map((l) => l.id)];
  const list = $('#objList');
  list.innerHTML = '';
  goals.forEach((id, i) => {
    const l = L[id];
    const own = st.owners[id];
    const row = document.createElement('div');
    row.className = 'goal' + (i === 0 ? ' key' : '');
    const who = own === side ? '<span class="who mine">tenu par nous</span>' : own === other ? '<span class="who theirs">tenu par l\'ennemi</span>' : '<span class="who">disputé</span>';
    row.innerHTML = `<span class="pts">${l.vp ? '★ ' + l.vp : '—'}</span><span>${l.name}${i === 0 ? ' <i class="muted">(objectif principal)</i>' : ''}</span>${who}<button>voir</button>`;
    row.querySelector('button').onclick = () => { closePanels(); G.dio.lookAtPoint(st, l); G.dio.setFov(12); };
    list.appendChild(row);
  });
  const me = score(st, side), them = score(st, other);
  $('#objScore').innerHTML = `Objectifs tenus : <b>${me.vp}</b> points contre <b>${them.vp}</b> à l'ennemi.`;
  const reinf = st.units.filter((u) => u.side === side && u.status === 'reserve');
  $('#objReinf').textContent = reinf.length ? 'Renforts attendus : ' + reinf.map((u) => `${u.name} vers ${fmtTime(u.arrive)}`).join(' ; ') + '.' : '';
}

/* ---- tutoriel ---- */
const TUTO = [
  { sel: null, title: 'Sous votre tente', text: "Vous ne quittez pas votre quartier général : vous voyez la bataille de vos propres yeux, et vous la commandez par dépêches. Ce petit guide montre l'essentiel en une minute." },
  { sel: '#tObj', title: "L'ordre du jour", text: 'Votre mission et les objectifs ★ à tenir à la nuit. Revenez-y pour savoir qui tient quoi, et quels renforts sont attendus.' },
  { sel: '#view', area: 'center', title: 'Regarder', text: "Faites glisser pour tourner la tête. Pincez l'écran (ou la molette) pour régler la longue-vue. Touchez une troupe amie pour lui écrire, un repère pour le désigner comme objectif." },
  { sel: '#tSpy', title: 'La longue-vue', text: "À l'œil nu, on ne distingue que les troupes proches. La longue-vue porte loin… sauf dans le brouillard, la pluie, au crépuscule ou derrière la fumée de la poudre." },
  { sel: '#tMap', title: "La carte d'état-major", text: "Vos troupes y figurent là où le dernier rapport les plaçait : elles ont peut-être bougé depuis ! L'ennemi apparaît là où on l'a aperçu. Glissez et pincez pour zoomer." },
  { sel: '#tInv', title: 'Inventaire des troupes', text: "Où sont vos troupes et celles de l'ennemi : position avérée (avec l'heure), supposée, ou perdue. Un bouton les montre sur la carte, un autre y pointe la longue-vue." },
  { sel: '#tDesk', title: "L'écritoire", text: "Choisissez une troupe, une action (marcher, occuper, attaquer, tenir…) et un point de repère : ferme, pont, village. Puis cachetez la dépêche." },
  { sel: '#hudCouriers', title: 'Les estafettes', text: "Chaque dépêche part avec un cavalier. Il met du temps, peut être intercepté si l'ennemi tient la route, et revient avec un rapport. Leur nombre est compté : choisissez bien vos ordres." },
  { sel: '#tGo', title: "Laisser le temps s'écouler", text: "Quand vos dépêches sont parties, une demi-heure de bataille se déroule sous vos yeux. Les troupes sans ordre agissent selon l'initiative de leur général." },
  { sel: '#tJournal', title: 'Le journal', text: 'Rapports des estafettes, nouvelles des combats, dépêches ennemies interceptées : tout y est consigné.' },
  { sel: '#tDesk', title: 'À vous !', text: null },
];

function startTutorial() {
  if (G.screen !== 'game') return;
  closePanels();
  G.tuto = 0;
  $('#coach').hidden = false;
  showCoach();
}

function endTutorial() {
  $('#coach').hidden = true;
  localStorage.setItem(TUTO_KEY, '1');
}

function showCoach() {
  const step = TUTO[G.tuto];
  if (!step) return endTutorial();
  const hole = $('.coach-hole'), bub = $('.coach-bubble');
  $('#coachStep').textContent = `${G.tuto + 1} / ${TUTO.length}`;
  $('#coachTitle').textContent = step.title;
  $('#coachText').textContent = step.text || `Premier conseil : ${G.scn.brief[G.side].tip}`;
  $('#coachNext').textContent = G.tuto === TUTO.length - 1 ? 'Ouvrir l\'écritoire' : 'Suivant';
  const W = innerWidth, H = innerHeight;
  let r;
  if (!step.sel) r = null;
  else if (step.area === 'center') r = { left: W * 0.2, top: H * 0.25, width: W * 0.6, height: H * 0.45 };
  else { const e = $(step.sel); r = e && e.offsetParent ? e.getBoundingClientRect() : null; }
  const bw = bub.offsetWidth || 360, bh = bub.offsetHeight || 180;
  if (!r) {
    hole.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`;
    bub.style.left = (W - bw) / 2 + 'px'; bub.style.top = Math.max(10, (H - bh) / 2) + 'px';
    return;
  }
  const pad = 6;
  hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + 2 * pad}px;height:${r.height + 2 * pad}px`;
  let x = r.left + r.width / 2 - bw / 2;
  x = Math.max(10, Math.min(W - bw - 10, x));
  let y = r.top > H / 2 ? r.top - bh - 18 : r.top + r.height + 18;
  if (step.area === 'center') y = Math.max(10, r.top + r.height - bh / 2);
  y = Math.max(8, Math.min(H - bh - 8, y));
  bub.style.left = x + 'px'; bub.style.top = y + 'px';
}

function initCoach() {
  $('#coachNext').onclick = () => {
    if (G.tuto === TUTO.length - 1) { endTutorial(); if (G.phase === 'orders') togglePanel('desk'); return; }
    G.tuto++; showCoach();
  };
  $('#coachSkip').onclick = endTutorial;
  window.addEventListener('resize', () => { if (!$('#coach').hidden) showCoach(); });
}

/* ---- journal ---- */
function renderJournal() {
  const st = G.st;
  const J = st.journal[G.side];
  const box = $('#journalList');
  box.innerHTML = '';
  const F = G.jFilter || 'all';
  const keep = (k) => F === 'all' || (F === 'order' ? k === 'order' : F === 'report' ? k === 'report' || k === 'intel' : F === 'letter' ? k === 'letter' : k === 'alarm');
  const sent = st.sides[G.side].sent;
  let n = 0;
  for (let i = J.length - 1; i >= 0; i--) {
    const e = J[i];
    if (!keep(e.kind)) continue;
    n++;
    const p = document.createElement('p');
    p.className = e.kind;
    p.textContent = e.text;
    if (i >= (G.seen[G.side] || 0)) p.style.fontWeight = 'bold';
    if (e.kind === 'letter' && e.letter) {
      const q = document.createElement('blockquote');
      q.textContent = e.letter;
      p.appendChild(q);
    } else if (e.kind === 'order' && e.letter) {
      const s = sent.find((x) => x.courierId === e.courierId);
      const back = s && s.state === 'back';
      const late = s && s.warned && !back;
      const tag = document.createElement('span');
      tag.className = 'ostate' + (back ? ' ok' : late ? ' late' : '');
      tag.textContent = back ? `remis à ${fmtTime(s.deliveredT)} ✓` : late ? 'sans nouvelles…' : 'en route';
      p.appendChild(tag);
      const q = document.createElement('blockquote');
      q.textContent = e.letter;
      p.appendChild(q);
    }
    box.appendChild(p);
  }
  if (!n) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = "Rien à consigner pour l'instant.";
    box.appendChild(p);
  }
  G.seen[G.side] = J.length;
  updateJournalBadge();
}

/* ------------------------------ libellés ------------------------------ */
function buildLabels() {
  const box = $('#labels');
  box.innerHTML = '';
  G.labelEls = [];
  G.unitTags = new Map();
  for (const l of G.scn.landmarks) {
    const el = document.createElement('div');
    el.className = 'lbl' + (l.vp ? ' vp' : '');
    el.textContent = l.name;
    el.onclick = (e) => {
      e.stopPropagation();
      if (G.phase === 'orders' && !$('#desk').hidden) { G.form.target = l.id; renderLetter(); }
      else if (G.phase === 'orders' && G.form.unitId) { G.form.target = l.id; togglePanel('desk'); }
      else { G.dio.lookAtPoint(G.st, l); toast(l.name + (l.vp ? ` — objectif (${l.vp} pts)` : '')); }
    };
    box.appendChild(el);
    G.labelEls.push({ id: l.id, el });
  }
  G.unitTag = document.createElement('div');
  G.unitTag.className = 'utag';
  G.unitTag.hidden = true;
  box.appendChild(G.unitTag);
}

function updateLabels() {
  const pos = G.dio.labelPositions();
  const spy = G.dio.spyglassAmount();
  const map = new Map(pos.map((p) => [p.id, p]));
  for (const { id, el } of G.labelEls) {
    const p = map.get(id);
    const R = Math.min(innerWidth, innerHeight) * 0.44;
    const outsideGlass = spy > 0.5 && p && Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) > R - 20;
    if (!p || !p.visible || outsideGlass || p.x < -100 || p.x > innerWidth + 100 || p.y < 40 || p.y > innerHeight) { el.style.display = 'none'; continue; }
    el.style.display = '';
    const sc = Math.max(0.6, Math.min(1.15, (spy > 0.5 ? 2400 : 900) / p.d));
    el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%) scale(${sc})`;
    el.style.zIndex = String(10000 - Math.round(p.d / 10));
  }
  // fanions portant le nom des troupes visibles (amies et ennemies)
  const tags = G.unitTags || (G.unitTags = new Map());
  const shown = new Set();
  const placed = [];
  const R = Math.min(innerWidth, innerHeight) * 0.44;
  const list = G.dio.unitScreenPositions().sort((a, b) => a.d - b.d);
  for (const sp of list) {
    const u = unitById(G.st, sp.id);
    if (!u || u.status === 'destroyed' || u.status === 'captured') continue;
    if (sp.x < 0 || sp.x > innerWidth || sp.y < 50 || sp.y > innerHeight - 40) continue;
    if (spy > 0.5 && Math.hypot(sp.x - innerWidth / 2, sp.y - innerHeight / 2) > R - 10) continue;
    let el = tags.get(u.id);
    if (!el) {
      el = document.createElement('div');
      el.onclick = (e) => { e.stopPropagation(); clickUnit(u.id, e.clientX, e.clientY); };
      $('#labels').appendChild(el);
      tags.set(u.id, el);
    }
    const own = u.side === G.side;
    const text = u.name + (u.status === 'routed' ? ' — en déroute !' : '');
    if (el.textContent !== text) el.textContent = text;
    el.className = 'utag' + (own ? '' : ' enemy') + (u.status === 'routed' ? ' routed' : '') + (G.form.unitId === u.id ? ' sel' : '');
    const sc = Math.max(0.7, Math.min(1.1, (spy > 0.5 ? 3000 : 1000) / sp.d));
    const w = (el.offsetWidth || text.length * 7) * sc, h = 18 * sc;
    const y = sp.y - 8;
    const r = [sp.x - w / 2, y - h, sp.x + w / 2, y];
    if (placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    placed.push(r);
    el.style.display = '';
    el.style.transform = `translate(${sp.x}px, ${y}px) translate(-50%, -100%) scale(${sc})`;
    el.style.zIndex = String(20000 - Math.round(sp.d / 10));
    shown.add(u.id);
  }
  for (const [id, el] of tags) if (!shown.has(id)) el.style.display = 'none';
  G.unitTag.hidden = true;
}

/* ------------------------------ vue ------------------------------ */
function initViewControls() {
  const cv = $('#view');
  const ptrs = new Map();
  let drag = null, pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: G.dio.fovTarget };
      drag = null;
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      stopFollow();
      G.dio.setFov(pinch.fov * (pinch.d / Math.max(10, d)));
      G.dio.fov = G.dio.fovTarget;
      return;
    }
    if (drag && ptrs.size === 1) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.moved > 6) stopFollow();
      const k = ((G.dio.fov * Math.PI) / 180) / cv.clientHeight;
      G.dio.addLook(dx * k, dy * k);
      return;
    }
    if (e.pointerType === 'mouse') {
      const r = cv.getBoundingClientRect();
      const id = G.dio.pick(e.clientX - r.left, e.clientY - r.top);
      G.hoverUnit = id;
      showTip(id, e.clientX, e.clientY);
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (drag && drag.moved < 6 && ptrs.size === 0) {
      const r = cv.getBoundingClientRect();
      const id = G.dio.pick(e.clientX - r.left, e.clientY - r.top);
      if (id) clickUnit(id, e.clientX, e.clientY);
      else { $('#tip').hidden = true; G.hoverUnit = null; }
    }
    if (ptrs.size === 0) drag = null;
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    stopFollow();
    G.dio.setFov(G.dio.fovTarget * Math.exp(e.deltaY * 0.0012));
  }, { passive: false });
}

function showTip(id, x, y) {
  const tip = $('#tip');
  if (!id) { tip.hidden = true; return; }
  const st = G.st;
  const u = unitById(st, id);
  const own = u.side === G.side;
  tip.className = own ? '' : 'enemy';
  if (own) {
    const r = st.knowledge[G.side].own[u.id] || {};
    tip.innerHTML = `<b>${u.name}</b><br>Gén. ${u.gen.name}<br><i>${u.status === 'routed' ? 'en déroute !' : u.formation === 'square' ? 'formée en carré' : u.moving ? 'en marche' : 'à l\'arrêt'}</i>${r.men ? `<br>Dernier rapport : ~${r.men.toLocaleString('fr-FR')} h` : ''}<br><small class="muted">toucher pour lui écrire</small>`;
  } else {
    const e = st.knowledge[G.side].enemy[u.id];
    tip.innerHTML = `<b>Troupe ennemie</b><br>${NATIONS[u.nation].name} — ${TYPES[u.type].label.toLowerCase()}${e ? `<br>~${e.men.toLocaleString('fr-FR')} h (estimation)` : ''}${u.status === 'routed' ? '<br><i>elle fuit !</i>' : ''}`;
  }
  tip.hidden = false;
  tip.style.left = Math.min(innerWidth - 310, x + 14) + 'px';
  tip.style.top = Math.max(60, y - 20) + 'px';
}

function clickUnit(id, x, y) {
  const u = unitById(G.st, id);
  G.hoverUnit = id;
  showTip(id, x, y);
  if (u.side === G.side && G.phase === 'orders') {
    selectRecipient(id);
    if ($('#desk').hidden) togglePanel('desk');
  }
}

/* ------------------------------ météo à l'écran ------------------------------ */
const drops = [];
function sizeWeather() {
  const c = $('#weatherFx');
  c.width = c.clientWidth; c.height = c.clientHeight;
}
function drawWeather(dt) {
  const c = $('#weatherFx');
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  if (!G.st) return;
  const w = weatherAt(G.scn, G.st.time);
  const kind = w.kind === 'rain' ? 'rain' : w.kind === 'overcast' && G.scn.id === 'austerlitz' ? 'snow' : null;
  if (!kind) return;
  const n = kind === 'rain' ? 220 : 120;
  while (drops.length < n) drops.push({ x: Math.random() * c.width, y: Math.random() * c.height, v: 0.6 + Math.random() * 0.6 });
  g.strokeStyle = kind === 'rain' ? 'rgba(200,210,220,.35)' : 'rgba(255,255,255,.8)';
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 1;
  for (const d of drops) {
    if (kind === 'rain') {
      d.y += 900 * d.v * dt; d.x += 120 * dt;
      g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y - 14 * d.v); g.stroke();
    } else {
      d.y += 40 * d.v * dt; d.x += Math.sin(d.y * 0.02) * 20 * dt;
      g.beginPath(); g.arc(d.x, d.y, 1.6 * d.v, 0, 7); g.fill();
    }
    if (d.y > c.height) { d.y = -10; d.x = Math.random() * c.width; }
  }
}

/* ------------------------------ boucle ------------------------------ */
let last = performance.now();
let hudT = 0, mapT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (G.screen !== 'game' || !G.st || !G.dio.scene) return;
  const st = G.st;
  if (G.phase === 'playing') {
    G.acc += dt * G.speed;
    let n = 0;
    while (G.acc >= DT && n < 200) {
      G.acc -= DT; n++;
      const fx = step(st);
      for (const e of fx) {
        G.fx.push(e);
        if (e.type === 'mail' && e.side === G.side) toast(`Un courrier arrive pour l'Empereur : voyez le journal, à « Correspondance ».`);
      }
      if (st.time >= st.turnEnd - 1e-6 || st.result) { G.acc = 0; break; }
    }
    if (st.time >= st.turnEnd - 1e-6 || st.result) finishTurn();
  }
  if (G.follow) {
    const c = st.couriers.find((x) => x.id === G.follow.id);
    const p = G.dio.courierPos(G.follow.id);
    if (!c || c.phase !== 'out') {
      const u = unitById(st, G.follow.unitId);
      if (c && c.phase === 'back') toast(G.follow.kind === 'visit' ? `« Vive l'Empereur ! » — « ${u.name} » acclame son chef, qui tourne bride vers sa tente.` : `L'estafette a remis la dépêche à « ${u.name} » et tourne bride.`);
      else if (!c) toast(`On a perdu de vue l'estafette envoyée à « ${u.name} »…`);
      stopFollow();
    } else if (p) G.dio.track(p, dt);
  }
  const fx = G.fx; G.fx = [];
  Sound.update(dt, fx, hqPos(st, G.side));
  G.dio.sync(st, G.side, dt, fx);
  G.dio.render();
  updateLabels();
  updateRose();
  const spy = G.dio.spyglassAmount();
  $('#spy').style.opacity = spy;
  $('#tent').style.opacity = 1 - spy;
  $('#tSpy').classList.toggle('on', G.dio.fovTarget < 30);
  drawWeather(dt);
  // nouvelles importantes pendant que le temps s'écoule
  if (G.phase === 'playing') {
    const J = st.journal[G.side];
    G.toasted = Math.max(G.toasted || 0, G.toastFrom || 0);
    for (; G.toasted < J.length; G.toasted++) {
      const e = J[G.toasted];
      if (e.kind === 'report' || e.kind === 'alarm' || e.kind === 'intel' || e.kind === 'weather') toast(e.text.length > 160 ? e.text.slice(0, 157) + '…' : e.text);
    }
  } else if (G.st) G.toasted = st.journal[G.side].length;
  hudT += dt; mapT += dt;
  if (hudT > 0.25) { hudT = 0; updateHud(); updateJournalBadge(); if (!$('#journal').hidden && G.phase === 'playing') renderJournal(); }
  if (mapT > 0.5 && !$('#invPanel').hidden && G.phase !== 'orders') renderInventory();
  if (mapT > 0.5 && !$('#mapPanel').hidden) { mapT = 0; renderMap(); }
  if (mapT > 0.5) mapT = 0;
}

/* ------------------------------ démarrage ------------------------------ */
initMenu();
initPanels();
initCoach();
show('menu');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__abeilles = G; // pour le débogage
