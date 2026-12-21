import React, { useState, useEffect, useRef, useMemo, useCallback, useContext } from "react";
import * as THREE from "three";

/* =====================================================================
   TOUCHLINE — football manager
   Part 1: engine (players, clubs, match simulation, season logic)
   ===================================================================== */

const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const rf = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const chance = (p) => Math.random() < p;
let _id = 1;
const uid = (p = "x") => p + (_id++).toString(36) + Math.floor(Math.random() * 46656).toString(36);
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wpick = (items, wfn) => {
  if (!items.length) return undefined;
  let tot = 0; const ws = items.map((i) => { const w = Math.max(0.0001, wfn(i)); tot += w; return w; });
  let r = Math.random() * tot;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
};
const money = (n) => {
  const a = Math.abs(n); const s = n < 0 ? "-" : "";
  if (a >= 1e6) return `${s}£${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, "")}M`;
  if (a >= 1e3) return `${s}£${Math.round(a / 1e3)}K`;
  return `${s}£${Math.round(a)}`;
};
const fillT = (t, c) => t.replace(/\{(\w+)\}/g, (_, k) => (c[k] != null ? c[k] : ""));
const sur = (n) => { const w = n.split(" "); if (w.length > 1 && /^(Jr\.?|Junior|Júnior)$/.test(w[w.length - 1])) return n; return w.slice(1).join(" ") || n; };
const initial = (n) => { const p = n.split(" "); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : n; };

/* ------------------------------ data ------------------------------ */
const COUNTRIES = {
  England: { flag: "🏴", f: "Jack,Harry,Oliver,Callum,Ben,Tom,Reece,Jude,Mason,Kyle", l: "Hartley,Whitmore,Bennett,Cross,Ashford,Pryce,Holloway,Draper,Wilcox,Garrow" },
  Spain: { flag: "🇪🇸", f: "Pablo,Diego,Marcos,Iker,Alvaro,Sergio,Hugo,Raul,Adrian,Dani", l: "Navarro,Castillo,Ortega,Vidal,Romero,Ibarra,Lozano,Mendez,Salcedo,Quiroga" },
  Brazil: { flag: "🇧🇷", f: "Matheus,Caio,Thiago,Rafael,Davi,Lucas,Bruno,Vitor,Gabriel,Enzo", l: "Almeida,Barbosa,Tavares,Moreira,Cardoso,Pereira,Nogueira,Duarte,Teixeira,Fontes" },
  Argentina: { flag: "🇦🇷", f: "Nicolas,Facundo,Tomas,Lautaro,Franco,Santi,Matias,Agustin,Emi,Julian", l: "Acosta,Benitez,Correa,Dominguez,Fernandez,Ledesma,Maldonado,Paz,Sosa,Villalba" },
  France: { flag: "🇫🇷", f: "Theo,Lucas,Hugo,Antoine,Yanis,Mathis,Remi,Baptiste,Jules,Ilan", l: "Moreau,Lefevre,Dubois,Marchand,Giraud,Fontaine,Perrin,Roche,Bellamy,Duret" },
  Germany: { flag: "🇩🇪", f: "Jonas,Lukas,Felix,Moritz,Tim,Leon,Niklas,Fabian,Max,Emil", l: "Brandt,Keller,Vogel,Lindner,Hartmann,Roth,Steiner,Kruger,Baumann,Falk" },
  Nigeria: { flag: "🇳🇬", f: "Emeka,Chidi,Tunde,Ikenna,Femi,Segun,Obi,Kelechi,Daniel,Ayo", l: "Okafor,Adeyemi,Balogun,Eze,Nwosu,Okonkwo,Bello,Oyelaran,Ugwu,Abiola" },
  Japan: { flag: "🇯🇵", f: "Haruto,Ren,Sota,Kaito,Yuto,Daiki,Riku,Takumi,Shun,Kenji", l: "Tanabe,Hayashi,Morita,Kuroda,Ishikawa,Matsuda,Sugiyama,Fujita,Okada,Nakagawa" },
};
const COUNTRY_LIST = Object.keys(COUNTRIES);
const mkName = (nat) => { const c = COUNTRIES[nat]; return pick(c.f.split(",")) + " " + pick(c.l.split(",")); };

const POS = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
const ATTRS = ["pace", "shooting", "passing", "dribbling", "defending", "physical"];
const ATTR_LABEL = { pace: "Pace", shooting: "Shooting", passing: "Passing", dribbling: "Dribbling", defending: "Defending", physical: "Physicality" };
const POSW = {
  GK: { defending: 0.7, physical: 0.15, passing: 0.1, pace: 0.05 },
  CB: { defending: 0.5, physical: 0.3, pace: 0.1, passing: 0.1 },
  FB: { pace: 0.25, defending: 0.3, passing: 0.2, dribbling: 0.1, physical: 0.15 },
  DM: { defending: 0.4, passing: 0.3, physical: 0.2, dribbling: 0.05, pace: 0.05 },
  CM: { passing: 0.35, dribbling: 0.15, defending: 0.15, shooting: 0.1, physical: 0.15, pace: 0.1 },
  AM: { passing: 0.3, dribbling: 0.3, shooting: 0.25, pace: 0.1, physical: 0.05 },
  W: { pace: 0.3, dribbling: 0.3, shooting: 0.15, passing: 0.2, physical: 0.05 },
  ST: { shooting: 0.4, pace: 0.2, dribbling: 0.15, physical: 0.15, passing: 0.1 },
};
const BIAS = {
  GK: { pace: -12, shooting: -30, passing: -8, dribbling: -22, defending: 6, physical: -2 },
  CB: { pace: -6, shooting: -18, passing: -6, dribbling: -14, defending: 8, physical: 8 },
  FB: { pace: 6, shooting: -10, passing: 0, dribbling: 0, defending: 2, physical: -2 },
  DM: { pace: -6, shooting: -8, passing: 4, dribbling: -4, defending: 8, physical: 6 },
  CM: { pace: -2, shooting: -2, passing: 8, dribbling: 2, defending: -2, physical: 0 },
  AM: { pace: 0, shooting: 4, passing: 8, dribbling: 8, defending: -20, physical: -8 },
  W: { pace: 10, shooting: 0, passing: 0, dribbling: 10, defending: -22, physical: -10 },
  ST: { pace: 4, shooting: 12, passing: -6, dribbling: 2, defending: -26, physical: 4 },
};
const NEIGH = { GK: [], CB: ["FB", "DM"], FB: ["CB", "W", "DM"], DM: ["CB", "CM"], CM: ["DM", "AM"], AM: ["CM", "W", "ST"], W: ["FB", "AM", "ST"], ST: ["W", "AM"] };
const POS_LABEL = { GK: "Goalkeeper", CB: "Centre-back", FB: "Full-back", DM: "Def. midfielder", CM: "Midfielder", AM: "Att. midfielder", W: "Winger", ST: "Striker" };

const rawOvr = (a, pos) => { const w = POSW[pos]; let s = 0; for (const k in w) s += a[k] * w[k]; return s; };
const fitF = (p, pos) => (p.pos === pos ? 1 : NEIGH[pos].includes(p.pos) ? 0.93 : pos === "GK" || p.pos === "GK" ? 0.35 : 0.82);
const roleOvr = (p, pos) => rawOvr(p.a, pos) * fitF(p, pos);
const ovr = (p) => Math.round(rawOvr(p.a, p.pos));
const effOvr = (p) => { const o = ovr(p); const w = p.age <= 19 ? 0.6 : p.age <= 21 ? 0.5 : p.age <= 23 ? 0.3 : p.age <= 25 ? 0.15 : 0; return o + Math.max(0, p.pot - o) * w; };
const valueOf = (p) => {
  const e = effOvr(p); let v = 150e6 * Math.pow(e / 100, 8);
  v *= p.age >= 33 ? 0.3 : p.age >= 31 ? 0.55 : p.age >= 29 ? 0.85 : 1;
  return Math.max(20e3, Math.round(v / 1e4) * 1e4);
};
const wageOf = (p) => Math.max(500, Math.round((valueOf(p) * 0.0038 + 1500) / 100) * 100);
const stars = (pot) => Math.round(clamp((pot - 40) / 11, 0.5, 5) * 2) / 2;

const FORMS = {
  "4-3-3": [{ r: "GK", u: 0.05, v: 0 }, { r: "LB", u: 0.25, v: -0.8 }, { r: "CB", u: 0.2, v: -0.28 }, { r: "CB", u: 0.2, v: 0.28 }, { r: "RB", u: 0.25, v: 0.8 }, { r: "CM", u: 0.46, v: -0.42 }, { r: "CDM", u: 0.4, v: 0 }, { r: "CM", u: 0.46, v: 0.42 }, { r: "LW", u: 0.74, v: -0.75 }, { r: "ST", u: 0.82, v: 0 }, { r: "RW", u: 0.74, v: 0.75 }],
  "4-4-2": [{ r: "GK", u: 0.05, v: 0 }, { r: "LB", u: 0.25, v: -0.8 }, { r: "CB", u: 0.2, v: -0.28 }, { r: "CB", u: 0.2, v: 0.28 }, { r: "RB", u: 0.25, v: 0.8 }, { r: "LM", u: 0.5, v: -0.8 }, { r: "CM", u: 0.45, v: -0.27 }, { r: "CM", u: 0.45, v: 0.27 }, { r: "RM", u: 0.5, v: 0.8 }, { r: "ST", u: 0.8, v: -0.25 }, { r: "ST", u: 0.8, v: 0.25 }],
  "4-2-3-1": [{ r: "GK", u: 0.05, v: 0 }, { r: "LB", u: 0.25, v: -0.8 }, { r: "CB", u: 0.2, v: -0.28 }, { r: "CB", u: 0.2, v: 0.28 }, { r: "RB", u: 0.25, v: 0.8 }, { r: "CDM", u: 0.4, v: -0.3 }, { r: "CDM", u: 0.4, v: 0.3 }, { r: "LW", u: 0.65, v: -0.72 }, { r: "CAM", u: 0.65, v: 0 }, { r: "RW", u: 0.65, v: 0.72 }, { r: "ST", u: 0.85, v: 0 }],
  "3-5-2": [{ r: "GK", u: 0.05, v: 0 }, { r: "CB", u: 0.2, v: -0.5 }, { r: "CB", u: 0.18, v: 0 }, { r: "CB", u: 0.2, v: 0.5 }, { r: "LWB", u: 0.48, v: -0.9 }, { r: "CM", u: 0.46, v: -0.35 }, { r: "CDM", u: 0.38, v: 0 }, { r: "CM", u: 0.46, v: 0.35 }, { r: "RWB", u: 0.48, v: 0.9 }, { r: "ST", u: 0.8, v: -0.25 }, { r: "ST", u: 0.8, v: 0.25 }],
  "5-3-2": [{ r: "GK", u: 0.05, v: 0 }, { r: "LWB", u: 0.3, v: -0.9 }, { r: "CB", u: 0.2, v: -0.45 }, { r: "CB", u: 0.18, v: 0 }, { r: "CB", u: 0.2, v: 0.45 }, { r: "RWB", u: 0.3, v: 0.9 }, { r: "CM", u: 0.46, v: -0.4 }, { r: "CM", u: 0.42, v: 0 }, { r: "CM", u: 0.46, v: 0.4 }, { r: "ST", u: 0.8, v: -0.25 }, { r: "ST", u: 0.8, v: 0.25 }],
  "4-1-4-1": [{ r: "GK", u: 0.05, v: 0 }, { r: "LB", u: 0.25, v: -0.8 }, { r: "CB", u: 0.2, v: -0.28 }, { r: "CB", u: 0.2, v: 0.28 }, { r: "RB", u: 0.25, v: 0.8 }, { r: "CDM", u: 0.38, v: 0 }, { r: "LM", u: 0.58, v: -0.8 }, { r: "CM", u: 0.52, v: -0.27 }, { r: "CM", u: 0.52, v: 0.27 }, { r: "RM", u: 0.58, v: 0.8 }, { r: "ST", u: 0.84, v: 0 }],
  "3-4-3": [{ r: "GK", u: 0.05, v: 0 }, { r: "CB", u: 0.2, v: -0.5 }, { r: "CB", u: 0.18, v: 0 }, { r: "CB", u: 0.2, v: 0.5 }, { r: "LM", u: 0.46, v: -0.85 }, { r: "CM", u: 0.45, v: -0.27 }, { r: "CM", u: 0.45, v: 0.27 }, { r: "RM", u: 0.46, v: 0.85 }, { r: "LW", u: 0.75, v: -0.65 }, { r: "ST", u: 0.84, v: 0 }, { r: "RW", u: 0.75, v: 0.65 }],
};
const ROLEPOS = { GK: "GK", CB: "CB", LB: "FB", RB: "FB", LWB: "FB", RWB: "FB", CDM: "DM", CM: "CM", CAM: "AM", LM: "W", RM: "W", LW: "W", RW: "W", ST: "ST" };
const STYLES = ["Attacking", "Balanced", "Defensive", "Counter", "Possession"];
const PRESS = ["Low", "Medium", "High"];
const FOCUS = ["Balanced", "Attacking", "Defending", "Fitness"];

const SQUAD = ["GK", "GK", "GK", "CB", "CB", "CB", "CB", "FB", "FB", "FB", "FB", "DM", "DM", "CM", "CM", "CM", "AM", "AM", "W", "W", "W", "ST", "ST", "ST"];
const STARTER_IDX = [0, 3, 4, 7, 8, 11, 13, 14, 16, 18, 19, 21, 22];
const OVERSEAS = ["Santos Verde", "Nueva Costa", "Bavaria Rhein", "Lyon-Sud", "Kaiser FC", "Lagos Stars", "Osaka Blue", "Rosario Viejo", "Porto Alto", "Tokyo Dawn", "Enugu United", "Cadiz Marino"];

const capFor = (rep) => Math.round((12000 + (rep - 45) * 1100) / 500) * 500;
const balFor = (rep) => Math.round(3e6 + Math.pow(rep / 50, 3) * 6e6);

function makeClub(id, name, short, color, color2, rep, mgr, extra = {}) {
  return {
    id, name, short, color, color2, rep, mgr, foreign: false, nat: "England",
    stad: name.split(" ")[0] + " " + pick(["Park", "Arena", "Ground", "Stadium"]), pat: "solid",
    cap: capFor(rep), balance: balFor(rep), ticket: Math.round(22 + rep * 0.55),
    fac: { train: 1 + (rep > 70 ? 1 : 0), acad: 1 + (rep > 75 ? 1 : 0), fan: 1, med: 1 }, builds: [],
    tac: { form: pick(Object.keys(FORMS)), style: pick(["Balanced", "Balanced", "Attacking", "Counter", "Possession"]), press: pick(PRESS), xi: [], capt: null, pk: null, fk: null, ck: null },
    focus: "Balanced", scouts: [], repHist: [rep],
    ...extra,
  };
}

/* ----------------------------- players ----------------------------- */
function genPlayer(o) {
  const pos = o.pos, nat = o.nat || pick(COUNTRY_LIST), age = o.age;
  const bias = BIAS[pos]; const a = {};
  ATTRS.forEach((k) => (a[k] = clamp(Math.round(o.target + bias[k] + rf(-6, 6)), 15, 97)));
  const d = o.target - rawOvr(a, pos);
  ATTRS.forEach((k) => (a[k] = clamp(Math.round(a[k] + d), 15, 97)));
  const cur = Math.round(rawOvr(a, pos));
  let pot = o.pot;
  if (pot == null) { const gr = age <= 21 ? rnd(4, 16) : age <= 24 ? rnd(0, 8) : age <= 28 ? rnd(0, 3) : 0; pot = cur + gr; }
  pot = clamp(Math.max(pot, cur), cur, 97);
  const p = {
    id: uid("p"), name: o.name || mkName(nat), age, nat, pos, a, pot, pk: !!o.pk, morale: rnd(62, 85), fit: 100, inj: 0, susp: 0, yc: 0,
    contract: o.contract || rnd(1, 5), wage: 0, rc: null, clubId: o.clubId || "FA", st: { app: 0, g: 0, ast: 0, rt: 0, mom: 0 },
    youth: !!o.youth, found: o.found !== false, listed: false, loan: null, wantsOut: false, pl: false, shirt: rnd(2, 40), cn: o.cn || null,
  };
  p.wage = Math.round((wageOf(p) * rf(0.85, 1.15)) / 100) * 100;
  if (!o.noClause && !o.youth && chance(0.18)) p.rc = Math.round((valueOf(p) * rf(1.8, 3.2)) / 1e5) * 1e5;
  return p;
}
const randAge = () => clamp(Math.round(26 + (Math.random() + Math.random() + Math.random() - 1.5) * 7), 17, 37);

function genSquad(g, club) {
  const rx = club.custom ? null : REALX[club.id];
  if (rx) {
    const list = parseSq(rx.sq), cnt = {};
    const avg = list.map((x) => x.o).sort((a, b) => b - a).slice(0, 12).reduce((s, x) => s + x, 0) / 12;
    list.forEach((r) => { const p = genPlayer({ pos: r.pos, target: r.o, age: r.age, nat: r.nat, clubId: club.id, pot: r.pot, name: r.name }); p.real = true; g.players[p.id] = p; cnt[r.pos] = (cnt[r.pos] || 0) + 1; });
    const want = {}; SQUAD.forEach((pos) => (want[pos] = (want[pos] || 0) + 1));
    POS.forEach((pos) => { for (let k = cnt[pos] || 0; k < want[pos]; k++) { const p = genPlayer({ pos, target: avg - 9 + rf(-5, 3), age: randAge(), nat: club.foreign ? club.nat : chance(0.6) ? "England" : pick(COUNTRY_LIST), clubId: club.id }); g.players[p.id] = p; } });
    return;
  }
  const base = 38 + club.rep * 0.42;
  SQUAD.forEach((pos, i) => {
    const nat = club.foreign ? club.nat : chance(0.6) ? "England" : pick(COUNTRY_LIST);
    const target = base + rf(-6, 6) + (STARTER_IDX.includes(i) ? 3 : -4);
    const p = genPlayer({ pos, target, age: randAge(), nat, clubId: club.id });
    g.players[p.id] = p;
  });
}
function genYouth(g, club, n, lvl = 1) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const pos = pick(["GK", "CB", "FB", "CM", "AM", "W", "ST", "DM"]);
    const gem = chance(0.08 + lvl * 0.03);
    const pot = gem ? rnd(84, 95) : rnd(55 + lvl * 3, 78 + lvl * 2);
    const p = genPlayer({ pos, target: rnd(30, 44) + lvl * 2, age: rnd(15, 17), nat: chance(0.75) ? club.nat || "England" : pick(COUNTRY_LIST), clubId: club.id, pot, youth: true, pk: true, contract: 3, noClause: true });
    p.wage = 300; g.players[p.id] = p; out.push(p);
  }
  return out;
}
function genWorld(g) {
  COUNTRY_LIST.filter((c) => c !== "England").forEach((c) => {
    for (let i = 0; i < 12; i++) {
      const prospect = i < 3;
      const pos = pick(["GK", "CB", "CB", "FB", "DM", "CM", "CM", "AM", "W", "W", "ST", "ST"]);
      const p = genPlayer({ pos, target: prospect ? rnd(40, 58) : rnd(52, 74), age: prospect ? rnd(16, 19) : rnd(21, 31), nat: c, clubId: "WORLD", pot: prospect ? rnd(76, 95) : undefined, found: false, cn: pick(OVERSEAS) });
      g.players[p.id] = p;
    }
  });
}
function genFA(g, n) {
  for (let i = 0; i < n; i++) {
    const p = genPlayer({ pos: pick(SQUAD), target: rnd(44, 68), age: rnd(24, 34), clubId: "FA", contract: 0 });
    p.pk = chance(0.4); g.players[p.id] = p;
  }
}

/* --------------------------- squad helpers --------------------------- */
const squadOf = (g, cid) => Object.values(g.players).filter((p) => p.clubId === cid);
const firstTeam = (g, cid) => squadOf(g, cid).filter((p) => !p.youth);
const availableP = (p) => p.inj <= 0 && p.susp <= 0 && !p.youth;
const wageBill = (g, cid) => squadOf(g, cid).reduce((s, p) => s + p.wage, 0);

function playerEff(p, pos) {
  const base = roleOvr(p, pos);
  const fm = 0.88 + (0.12 * clamp(p.fit, 0, 100)) / 100;
  const mm = 0.95 + (0.1 * clamp(p.morale, 0, 100)) / 100;
  return base * fm * mm;
}

function autoXI(g, cid, formKey, avoid = new Set()) {
  const form = FORMS[formKey]; const squad = firstTeam(g, cid);
  let pool = squad.filter((p) => availableP(p) && !avoid.has(p.id));
  if (pool.length < 11) pool = pool.concat(squad.filter((p) => !pool.includes(p) && !p.susp).sort((a, b) => ovr(b) - ovr(a)));
  const order = form.map((s, i) => i).sort((a, b) => (a === 0 ? -1 : b === 0 ? 1 : form[a].u - form[b].u));
  const used = new Set(); const xi = new Array(form.length).fill(null);
  order.forEach((i) => {
    const pos = ROLEPOS[form[i].r]; let best = null, bs = -1;
    pool.forEach((p) => { if (used.has(p.id)) return; const e = playerEff(p, pos) - (p.inj > 0 ? 8 : 0); if (e > bs) { bs = e; best = p; } });
    if (best) { used.add(best.id); xi[i] = best.id; }
  });
  return xi;
}
function validateXI(g, club) {
  const form = FORMS[club.tac.form]; let xi = (club.tac.xi || []).slice(0, form.length);
  while (xi.length < form.length) xi.push(null);
  const seen = new Set();
  xi = xi.map((id) => { const p = g.players[id]; if (!p || p.clubId !== club.id || !availableP(p) || seen.has(id)) return null; seen.add(id); return id; });
  if (xi.some((x) => !x)) {
    const auto = autoXI(g, club.id, club.tac.form, seen);
    xi = xi.map((id, i) => id || auto[i]); xi.forEach((id) => id && seen.add(id));
    // ensure no duplicates after fill
    const s2 = new Set(); xi = xi.map((id, i) => { if (id && !s2.has(id)) { s2.add(id); return id; } return null; });
    if (xi.some((x) => !x)) { const a2 = autoXI(g, club.id, club.tac.form, s2); xi = xi.map((id, i) => id || a2[i]); }
  }
  return xi;
}
function benchOf(g, cid, used) {
  const pool = firstTeam(g, cid).filter((p) => availableP(p) && !used.has(p.id));
  const gk = pool.filter((p) => p.pos === "GK").sort((a, b) => ovr(b) - ovr(a))[0];
  const rest = pool.filter((p) => p !== gk).sort((a, b) => ovr(b) - ovr(a)).slice(0, gk ? 6 : 7);
  return gk ? [gk, ...rest] : rest;
}
function buildSide(g, cid, ro) {
  const c = g.clubs[cid], t = c.tac, form = FORMS[t.form];
  const xi = cid === g.userId ? validateXI(g, c) : autoXI(g, cid, t.form);
  if (cid === g.userId && !ro) c.tac.xi = xi;
  const slots = form.map((s, i) => ({ role: s.r, pos: ROLEPOS[s.r], u: s.u, v: s.v, p: g.players[xi[i]] || null, off: false }));
  const used = new Set(xi); const bench = benchOf(g, cid, used);
  const on = slots.map((s) => s.p).filter(Boolean);
  const byId = (id) => on.find((p) => p.id === id);
  const outf = on.filter((p) => p.pos !== "GK");
  const best = (arr, fn) => arr.slice().sort((a, b) => fn(b) - fn(a))[0];
  return {
    club: c, form: t.form, style: t.style, press: t.press, slots, bench,
    capt: byId(t.capt) || best(on, (p) => p.age * 0.5 + p.morale * 0.2 + ovr(p)),
    pkP: byId(t.pk) || best(outf, (p) => p.a.shooting), fkP: byId(t.fk) || best(outf, (p) => p.a.shooting + p.a.passing), ckP: byId(t.ck) || best(outf, (p) => p.a.passing),
  };
}
const teamRating = (g, cid) => {
  const xi = autoXI(g, cid, g.clubs[cid].tac.form); const form = FORMS[g.clubs[cid].tac.form];
  return Math.round(xi.reduce((s, id, i) => s + (id ? roleOvr(g.players[id], ROLEPOS[form[i].r]) : 40), 0) / xi.length);
};

/* ----------------------------- match sim ----------------------------- */
const ATKW = { GK: 0, CB: 0.05, FB: 0.3, DM: 0.15, CM: 0.45, AM: 0.8, W: 0.85, ST: 1 };
const DEFW = { GK: 0, CB: 1, FB: 0.75, DM: 0.8, CM: 0.45, AM: 0.12, W: 0.1, ST: 0.05 };
const MIDW = { GK: 0, CB: 0.1, FB: 0.3, DM: 0.85, CM: 1, AM: 0.9, W: 0.35, ST: 0.15 };
const SHOOTW = { GK: 0, CB: 0.1, FB: 0.16, DM: 0.18, CM: 0.55, AM: 1, W: 1, ST: 1.6 };
const CORNW = { GK: 0, CB: 1, FB: 0.2, DM: 0.5, CM: 0.5, AM: 0.4, W: 0.35, ST: 1.2 };
const ASTW = { GK: 0, CB: 0.1, FB: 0.8, DM: 0.5, CM: 1, AM: 1.4, W: 1.3, ST: 0.6 };
const FOULW = { GK: 0.1, CB: 1.2, FB: 1, DM: 1.4, CM: 1.1, AM: 0.5, W: 0.6, ST: 0.7 };
const STYLE_M = { Attacking: [1.06, 1, 0.95], Balanced: [1, 1, 1], Defensive: [0.94, 1, 1.06], Counter: [1.02, 0.97, 1.03], Possession: [0.98, 1.05, 1] };
const PRESS_M = { Low: [1, 0.97, 1.02], Medium: [1, 1, 1], High: [1, 1.04, 0.98] };

function calcStr(side, down = 0) {
  let A = 0, aw = 0, M = 0, mw = 0, D = 0, dw = 0, G = 55;
  for (const s of side.slots) {
    if (!s.p || s.off) continue; const e = playerEff(s.p, s.pos);
    if (s.pos === "GK") { G = e; continue; }
    A += e * ATKW[s.pos]; aw += ATKW[s.pos]; M += e * MIDW[s.pos]; mw += MIDW[s.pos]; D += e * DEFW[s.pos]; dw += DEFW[s.pos];
  }
  A /= aw || 1; M /= mw || 1; D /= dw || 1;
  const sm = STYLE_M[side.style] || STYLE_M.Balanced, pm = PRESS_M[side.press] || PRESS_M.Medium;
  const cb = side.capt ? 1 + 0.004 * (side.capt.age >= 26 ? 1 : 0.5) : 1; const rp = Math.pow(0.92, down);
  A *= sm[0] * pm[0] * cb * rp; M *= sm[1] * pm[1] * cb * rp; D = (D * 0.7 + G * 0.3) * sm[2] * pm[2] * cb * rp;
  return { A, M, D, G: G * rp };
}

const COMM = {
  KO: ["We're underway at {s}! {h} against {a}.", "The referee gets us started at {s}. {h} v {a}.", "Kick-off! {h} and {a} meet at {s} under a buzzing sky."],
  G_OPEN_A: ["GOAL! {a} threads it through and {p} makes no mistake!", "{a} with the pass, {p} with the finish. {t} are rampant!", "{a} picks him out and {p} sweeps it past {gk}!", "Slick move by {t}: {a} slides it across, {p} taps in!", "{a} cuts it back, and {p} drills it into the corner!"],
  G_OPEN: ["{p} cuts inside and scores!", "{p} finds the corner with a clinical finish!", "A moment of magic from {p}, who curls it into the top corner!", "{p} rifles it past {gk} from the edge of the box!", "{p} is through on goal... slots it calmly beyond {gk}!", "What a strike from {p}! {gk} never saw it.", "{p} tucks it in at the near post! Brilliant movement."],
  G_CORNER: ["{a} swings the corner in and {p} rises highest to nod it in!", "Corner from {a}, a flick on, and {p} bundles it over the line!", "{p} gets above the defence to power in {a}'s delivery!"],
  G_FK: ["{p} steps up to the free kick... and it's in! Over the wall and into the net!", "{p} bends the free kick around the wall and {gk} is beaten!", "A set-piece special! {p} whips it into the top corner."],
  G_PEN: ["{p} sends {gk} the wrong way from the spot!", "{p} steps up, stays cool, and buries the penalty!", "Penalty converted! {p} powers it down the middle."],
  PEN: ["Penalty! {p} is brought down in the box!", "The referee points to the spot! {t} have a penalty."],
  SAVE: ["{gk} gets down low to deny {p}!", "{p} tests {gk}, who tips it round the post.", "Great save! {gk} keeps it out.", "{gk} smothers {p}'s effort at the near post.", "{p} fires goalwards but {gk} is equal to it."],
  SAVE_PEN: ["{gk} guesses right and saves the penalty from {p}!", "Saved! {gk} denies {p} from the spot!"],
  MISS: ["{p} skies it over the bar.", "{p} drags it wide of the far post.", "A glorious chance goes begging as {p} fires wide.", "{p} snatches at it and the ball flies off target.", "Off target from {p}, who should have done better."],
  POST: ["{p} hits the post! So close!", "Off the crossbar from {p}! Unlucky!", "The woodwork saves {o}! {p} can't believe it."],
  BLOCK: ["{p}'s shot is charged down by a last-ditch block.", "A defender throws himself in front of {p}'s effort.", "Brave defending to deny {p}."],
  CORNER: ["{t} win a corner after a probing spell.", "Corner to {t}, but it's cleared to safety.", "A flick off a defender and it's another corner for {t}."],
  YELLOW: ["{p} goes into the book for a cynical tug.", "Yellow card for {p} after a late challenge.", "{p} is cautioned for dissent.", "The referee shows {p} a yellow after a clumsy foul."],
  RED2: ["A second yellow for {p}! He's off!", "{p} sees a second booking and has to go. {t} down to ten!"],
  RED: ["Straight red for {p}! A reckless lunge and he's gone!", "{p} is sent off! The referee had no hesitation."],
  INJ: ["{p} is down and needs treatment...", "{p} pulls up holding his hamstring.", "Concern for {t} as {p} limps off the pitch."],
  SUB: ["{o} makes way for {n}.", "Change for {t}: {n} replaces {o}.", "{n} is on for the tired {o}."],
  CHAT: ["{t} are knocking it around in midfield.", "A scrappy spell with both sides struggling to find rhythm.", "{p} drops deep to collect the ball.", "The crowd at {s} are getting restless.", "Neither side can string passes together right now.", "{p} wins a tackle and the tempo lifts.", "A patient build-up from {t}, probing for an opening."],
  HT: ["Half-time. {h} {hs}-{as} {a}.", "The whistle goes for the break: {h} {hs}-{as} {a}."],
  FT: ["Full-time! {h} {hs}-{as} {a}.", "That's it! The final whistle sounds: {h} {hs}-{as} {a}."],
};

function simulateMatch(H, A, opt = {}) {
  const sd = [H, A], S = ["h", "a"], quick = !!opt.quick, hv = opt.neutral ? 0 : 1.8;
  const events = [], score = [0, 0];
  const stats = [0, 1].map(() => ({ shots: 0, sot: 0, corners: 0, fouls: 0, yc: 0, rc: 0, att: 0 }));
  const rec = {}, owner = {}; const R = (p) => rec[p.id] || (rec[p.id] = { g: 0, a: 0, sh: 0, sot: 0, yc: 0, rc: 0, sv: 0, on: 0 });
  const down = [0, 0], used = [0, 0], injList = [], cardList = [], pt = [0, 0];
  const x1 = rnd(1, 3), x2 = rnd(2, 5), total = 90 + x1 + x2;
  const label = (t) => (t <= 45 ? `${t}` : t <= 45 + x1 ? `45+${t - 45}` : t <= 90 + x1 ? `${t - x1}` : `90+${t - 90 - x1}`);
  const lastUsed = {};
  const say = (pool, ctx) => { if (quick) return ""; const arr = COMM[pool]; let i = Math.floor(Math.random() * arr.length); if (i === lastUsed[pool]) i = (i + 1) % arr.length; lastUsed[pool] = i; return fillT(arr[i], ctx); };
  const snap = sd.map((s, si) => s.slots.map((x) => { if (x.p) { R(x.p).on = 1; owner[x.p.id] = si; } return { role: x.role, u: x.u, v: x.v, pid: x.p ? x.p.id : null, num: x.p ? (x.role === "GK" ? 1 : x.p.shirt) : 0, nm: x.p ? sur(x.p.name) : "" }; }));
  let strs = [calcStr(H, 0), calcStr(A, 0)];
  const ev = (t, si, type, x = {}) => events.push({ id: events.length, t, min: label(t), side: si == null ? null : S[si], type, sc: [score[0], score[1]], ...x });
  const onPitch = (si) => sd[si].slots.filter((s) => s.p && !s.off);
  const base = (si) => ({ t: sd[si].club.name, o: sd[1 - si].club.name, s: H.club.stad, h: H.club.name, a: A.club.name });
  ev(0, null, "ko", { text: say("KO", base(0)) });

  const subIn = (si, slot, t) => {
    const side = sd[si]; if (used[si] >= 3 || !side.bench.length) return false;
    let best = null, bs = -1; for (const b of side.bench) { const e = roleOvr(b, slot.pos); if (e > bs) { bs = e; best = b; } }
    if (!best) return false;
    side.bench = side.bench.filter((b) => b !== best); const out = slot.p; slot.p = best; R(best).on = 1; owner[best.id] = si; used[si]++;
    strs[si] = calcStr(side, down[si]);
    ev(t, si, "sub", { p: best.id, p2: out ? out.id : null, text: say("SUB", { n: sur(best.name), o: out ? sur(out.name) : "", t: side.club.name }) });
    return true;
  };

  const attack = (as, t) => {
    const ds = 1 - as, att = strs[as], def = strs[ds], side = sd[as]; stats[as].att++;
    const ratio = 1 + (att.A + (as === 0 ? hv : 0) - def.D) / 58;
    const r = Math.random(); const sp = r < 0.03 ? "pen" : r < 0.11 ? "fk" : r < 0.25 ? "corner" : "open";
    if (sp !== "pen") {
      const pc = clamp(0.52 * Math.pow(ratio, 1.15), 0.15, 0.85);
      if (Math.random() > pc) { if (Math.random() < 0.3) { stats[as].corners++; ev(t, as, "corner", { text: say("CORNER", base(as)) }); } return; }
    }
    const pl = onPitch(as), outf = pl.filter((s) => s.pos !== "GK"); let sh, ast = null;
    if (sp === "pen") sh = pl.find((s) => s.p === side.pkP) || wpick(outf, (s) => s.p.a.shooting);
    else if (sp === "fk") sh = pl.find((s) => s.p === side.fkP) || wpick(outf, (s) => s.p.a.shooting ** 2);
    else if (sp === "corner") { const ck = pl.find((s) => s.p === side.ckP) || wpick(outf, (s) => s.p.a.passing); ast = ck; sh = wpick(outf.filter((s) => s !== ck), (s) => s.p.a.physical * CORNW[s.pos]); stats[as].corners++; }
    else { sh = wpick(outf, (s) => Math.pow(s.p.a.shooting, 2.4) * SHOOTW[s.pos]); if (Math.random() < 0.68) ast = wpick(outf.filter((s) => s !== sh), (s) => Math.pow(s.p.a.passing, 3) * ASTW[s.pos]); }
    if (!sh) return;
    const gkS = sd[ds].slots.find((s) => s.pos === "GK" && s.p && !s.off); const gkp = gkS ? gkS.p : null;
    const q = 0.7 * sh.p.a.shooting + 0.3 * roleOvr(sh.p, sh.pos), gkE = def.G;
    const ctx = { p: sur(sh.p.name), a: ast ? sur(ast.p.name) : "", gk: gkp ? sur(gkp.name) : "the keeper", t: sd[as].club.name, o: sd[ds].club.name };
    if (sp === "pen") { stats[ds].fouls++; ev(t, as, "pen", { p: sh.p.id, text: say("PEN", ctx) }); }
    stats[as].shots++; R(sh.p).sh++;
    const pOn = sp === "pen" ? 1 : clamp(0.4 + (q - 74) / 200, 0.25, 0.64) * (sp === "fk" ? 0.8 : 1);
    if (Math.random() < pOn) {
      stats[as].sot++; R(sh.p).sot++;
      const pg = sp === "pen" ? clamp(0.76 + (q - gkE) / 300, 0.62, 0.9) : sp === "fk" ? clamp(0.1 + (q - gkE) / 250, 0.04, 0.3) : clamp(0.3 + (q - gkE) / 210, 0.14, 0.5);
      if (Math.random() < pg) {
        score[as]++; R(sh.p).g++; if (ast && sp !== "pen") R(ast.p).a++;
        const pool = sp === "pen" ? "G_PEN" : sp === "fk" ? "G_FK" : sp === "corner" ? "G_CORNER" : ast ? "G_OPEN_A" : "G_OPEN";
        ev(t, as, "goal", { p: sh.p.id, p2: ast && sp !== "pen" && sp !== "fk" ? ast.p.id : null, sp, text: say(pool, ctx) });
      } else {
        if (gkp) R(gkp).sv++;
        ev(t, as, "save", { p: sh.p.id, text: say(sp === "pen" ? "SAVE_PEN" : "SAVE", ctx), sp });
      }
    } else {
      const r2 = Math.random();
      if (r2 < 0.13) ev(t, as, "post", { p: sh.p.id, text: say("POST", ctx), sp });
      else if (r2 < 0.33) ev(t, as, "block", { p: sh.p.id, text: say("BLOCK", ctx), sp });
      else ev(t, as, "miss", { p: sh.p.id, text: say("MISS", ctx), sp });
    }
  };
  const card = (t) => {
    const si = Math.random() < 0.5 ? 0 : 1; const pl = onPitch(si); if (!pl.length) return;
    const s = wpick(pl, (x) => FOULW[x.pos] * (130 - x.p.a.defending * 0.3) * (sd[si].press === "High" ? 1.2 : 1)); const r = R(s.p); stats[si].fouls++;
    const ctx = { p: sur(s.p.name), t: sd[si].club.name };
    const straight = Math.random() < 0.025;
    if (straight || r.yc >= 1) {
      r.rc = 1; stats[si].rc++; s.off = true; down[si]++; strs[si] = calcStr(sd[si], down[si]);
      cardList.push({ pid: s.p.id, type: straight ? "red" : "yellow2" });
      ev(t, si, "red", { p: s.p.id, text: say(straight ? "RED" : "RED2", ctx) });
    } else { r.yc = 1; stats[si].yc++; cardList.push({ pid: s.p.id, type: "yellow" }); ev(t, si, "yellow", { p: s.p.id, text: say("YELLOW", ctx) }); }
  };
  const injure = (si, t) => {
    const pl = onPitch(si); if (!pl.length) return; const s = wpick(pl, (x) => 115 - x.p.a.physical);
    const ws = [1, 2, 3, 4, 6, 8, 12, 20], wt = [30, 25, 18, 12, 8, 4, 2, 1];
    const weeks = wpick(ws, (w) => wt[ws.indexOf(w)]);
    injList.push({ pid: s.p.id, weeks });
    ev(t, si, "injury", { p: s.p.id, w: weeks, text: say("INJ", { p: sur(s.p.name), t: sd[si].club.name }) });
    if (!subIn(si, s, t)) { s.off = true; down[si]++; strs[si] = calcStr(sd[si], down[si]); }
  };
  const fatSub = (si, t) => {
    const cand = onPitch(si).filter((s) => s.pos !== "GK"); if (!cand.length) return;
    const s = cand.reduce((a, b) => (a.p.fit <= b.p.fit ? a : b));
    if (s.p.fit > 85 && Math.random() < 0.6) return; subIn(si, s, t);
  };

  for (let t = 1; t <= total; t++) {
    const m0 = strs[0].M + hv, m1 = strs[1].M, pH = 1 / (1 + Math.exp((-1.6 * (m0 - m1)) / 58));
    pt[0] += pH; pt[1] += 1 - pH;
    if (Math.random() < 0.31) attack(Math.random() < pH ? 0 : 1, t);
    if (Math.random() < 0.034) card(t);
    for (let si = 0; si < 2; si++) if (Math.random() < 0.0011 * (opt.med ? opt.med[si] : 1)) injure(si, t);
    if (t >= 58 && t <= 72) for (let si = 0; si < 2; si++) if (used[si] < 3 && Math.random() < 0.1) fatSub(si, t);
    if (!quick && t % 9 === 4 && events[events.length - 1].t !== t) {
      const si = Math.random() < pH ? 0 : 1; const pl = onPitch(si);
      ev(t, si, "chat", { text: say("CHAT", { ...base(si), p: pl.length ? sur(pick(pl).p.name) : "" }) });
    }
    if (t === 45 + x1) ev(t, null, "ht", { text: say("HT", { ...base(0), hs: score[0], as: score[1] }) });
  }
  ev(total, null, "ft", { text: say("FT", { ...base(0), hs: score[0], as: score[1] }) });

  const ratings = {}; let motm = null, mb = -1;
  Object.keys(rec).forEach((id) => {
    const r = rec[id], si = owner[id], p = opt.players ? opt.players[id] : null; if (si == null || !r.on) return;
    const gs = score[si], gc = score[1 - si];
    const pos = p ? p.pos : "CM";
    let v = 6.2 + r.g * 1.1 + r.a * 0.65 + r.sot * 0.12 + r.sv * 0.35 - r.yc * 0.15 - (r.rc ? 1.6 : 0) + (gs > gc ? 0.4 : gs < gc ? -0.4 : 0);
    if (gc === 0 && ["GK", "CB", "FB", "DM"].includes(pos)) v += 0.45;
    if (gc >= 3 && ["GK", "CB", "FB"].includes(pos)) v -= 0.4;
    v = clamp(Math.round((v + rf(-0.45, 0.45)) * 10) / 10, 3, 10); ratings[id] = v;
    if (v + r.g * 0.3 > mb) { mb = v + r.g * 0.3; motm = id; }
  });
  return {
    events, score, stats, poss: [Math.round((pt[0] / (pt[0] + pt[1])) * 100), 100 - Math.round((pt[0] / (pt[0] + pt[1])) * 100)],
    rec, owner, ratings, motm, snap, x1, x2, inj: injList, cards: cardList, forms: [H.form, A.form], press: [H.press, A.press], total,
    names: [H.club.name, A.club.name], ids: [H.club.id, A.club.id],
  };
}

function shootout(H, A) {
  const q = (s) => { const a = s.slots.filter((x) => x.p && x.pos !== "GK" && !x.off).map((x) => x.p.a.shooting); return a.reduce((x, y) => x + y, 0) / (a.length || 1); };
  const qh = q(H), qa = q(A); let h = 0, a = 0;
  for (let i = 0; i < 5; i++) { if (chance(0.74 + (qh - qa) / 400)) h++; if (chance(0.74 + (qa - qh) / 400)) a++; }
  while (h === a) { if (chance(0.74)) h++; if (chance(0.74)) a++; }
  return [h, a];
}

/* ------------------------- league structures ------------------------- */
function roundRobin(ids) {
  const n = ids.length, arr = [...ids], rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; pairs.push(r % 2 === 0 ? [a, b] : [b, a]); }
    rounds.push(pairs); arr.splice(1, 0, arr.pop());
  }
  return rounds.concat(rounds.map((r) => r.map(([a, b]) => [b, a])));
}
const emptyRow = () => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, f: [] });
function addTable(tab, h, a, hs, as) {
  const H = tab[h] || (tab[h] = emptyRow()), A = tab[a] || (tab[a] = emptyRow());
  H.p++; A.p++; H.gf += hs; H.ga += as; A.gf += as; A.ga += hs;
  if (hs > as) { H.w++; A.l++; H.pts += 3; H.f.push("W"); A.f.push("L"); }
  else if (hs < as) { A.w++; H.l++; A.pts += 3; H.f.push("L"); A.f.push("W"); }
  else { H.d++; A.d++; H.pts++; A.pts++; H.f.push("D"); A.f.push("D"); }
  H.f = H.f.slice(-5); A.f = A.f.slice(-5);
}
const sortTab = (tab, ids) => [...ids].sort((x, y) => { const a = tab[x] || emptyRow(), b = tab[y] || emptyRow(); return b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf; });
const pairUp = (ids) => { const s = shuffle(ids), out = []; for (let i = 0; i + 1 < s.length; i += 2) out.push({ h: s[i], a: s[i + 1], res: null }); return out; };
const CUP_NAMES = ["First round", "Quarter-finals", "Semi-finals", "Final"];

function buildCalendar() {
  const after = { 3: ["EG", 1], 5: ["C", 1], 7: ["EG", 2], 9: ["C", 2], 11: ["EG", 3], 13: ["C", 3], 15: ["ES", 1], 18: ["C", 4], 20: ["EF", 1] };
  const cal = [];
  for (let n = 1; n <= 22; n++) { cal.push({ k: "L", n }); if (after[n]) cal.push({ k: after[n][0], n: after[n][1] }); }
  return cal;
}
const CAL_LABEL = { L: "League", C: "Cup", EG: "Continental Cup · Group", ES: "Continental Cup · Semi-final", EF: "Continental Cup · Final" };

function setupSeason(g, prevOrder) {
  g.cal = buildCalendar(); g.day = 0; g.phase = "play"; g.live = null; g.today = []; g.results = [];
  g.lg = { fx: roundRobin(shuffle(g.clubIds)), tab: {} };
  g.clubIds.forEach((id) => (g.lg.tab[id] = emptyRow()));
  g.cup = { rounds: [], won: null }; drawCup(g, 0);
  const dom = prevOrder ? prevOrder.slice(0, 4) : [...g.clubIds].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).slice(0, 4);
  const teams = dom.concat(g.foreignIds); const sh = shuffle(teams);
  const grp = [sh.slice(0, 4), sh.slice(4)];
  const gfx = [[], [], []];
  grp.forEach((q, gi) => {
    const [a, b, c, d] = q; gfx[0].push([a, b, gi], [c, d, gi]); gfx[1].push([a, c, gi], [d, b, gi]); gfx[2].push([a, d, gi], [b, c, gi]);
  });
  g.eu = { teams, groups: grp, gfx, tab: {}, ko: { sf: null, f: null }, won: null };
  teams.forEach((id) => (g.eu.tab[id] = emptyRow()));
  prepareDay(g);
}
function drawCup(g, n) {
  if (n === 0) {
    const ids = shuffle(g.clubIds); g.cup.rounds[0] = { name: CUP_NAMES[0], ties: pairUp(ids.slice(4)), byes: ids.slice(0, 4) };
  } else {
    const prev = g.cup.rounds[n - 1]; const win = prev.ties.map((t) => t.res.w).concat(prev.byes || []);
    g.cup.rounds[n] = { name: CUP_NAMES[n], ties: pairUp(win) };
  }
}
function prepareDay(g) {
  const e = g.cal[g.day]; g.today = []; if (!e) return;
  if (e.k === "L") g.lg.fx[e.n - 1].forEach(([h, a]) => g.today.push({ h, a, comp: "L", ko: false }));
  else if (e.k === "C") {
    if (!g.cup.rounds[e.n - 1]) drawCup(g, e.n - 1);
    g.cup.rounds[e.n - 1].ties.forEach((t, i) => g.today.push({ h: t.h, a: t.a, comp: "C", ko: true, ref: [e.n - 1, i] }));
  } else if (e.k === "EG") g.eu.gfx[e.n - 1].forEach(([h, a, gi]) => g.today.push({ h, a, comp: "EG", ko: false, gi }));
  else if (e.k === "ES") {
    if (!g.eu.ko.sf) {
      const top = g.eu.groups.map((q) => sortTab(g.eu.tab, q).slice(0, 2));
      g.eu.ko.sf = [{ h: top[0][0], a: top[1][1], res: null }, { h: top[1][0], a: top[0][1], res: null }];
    }
    g.eu.ko.sf.forEach((t, i) => g.today.push({ h: t.h, a: t.a, comp: "ES", ko: true, ref: i }));
  } else if (e.k === "EF") {
    if (!g.eu.ko.f) g.eu.ko.f = [{ h: g.eu.ko.sf[0].res.w, a: g.eu.ko.sf[1].res.w, res: null }];
    g.eu.ko.f.forEach((t, i) => g.today.push({ h: t.h, a: t.a, comp: "EF", ko: true, ref: i }));
  }
}
const userFixture = (g) => g.today.find((f) => f.h === g.userId || f.a === g.userId) || null;
const compLabel = (g) => { const e = g.cal[g.day]; if (!e) return ""; return e.k === "L" ? `League · Matchday ${e.n}` : e.k === "C" ? `Cup · ${CUP_NAMES[e.n - 1]}` : e.k === "EG" ? `Continental Cup · Group matchday ${e.n}` : CAL_LABEL[e.k]; };
const inEurope = (g) => g.eu.teams.includes(g.userId);
const windowOpen = (g) => g.day < 3 || (g.day >= 15 && g.day <= 18);

/* ------------------------------ news ------------------------------ */
function news(g, type, title, body = "") {
  g.news.unshift({ id: uid("n"), s: g.season, d: g.day, type, title, body });
  if (g.news.length > 70) g.news.length = 70;
}
const EMO = { match: "📰", rumour: "🗣️", fans: "📣", press: "🎤", transfer: "🔁", injury: "🩹", board: "🏛️", youth: "🌱", scout: "🔭", award: "🏆" };

/* -------------------------- play a fixture -------------------------- */
function runMatch(g, f, quick) {
  const H = buildSide(g, f.h), A = buildSide(g, f.a);
  const med = [g.clubs[f.h].fac.med, g.clubs[f.a].fac.med].map((m) => 1 - 0.07 * (m - 1));
  const res = simulateMatch(H, A, { quick, players: g.players, med });
  if (f.ko && res.score[0] === res.score[1]) res.pens = shootout(H, A);
  res.w = res.score[0] > res.score[1] ? f.h : res.score[0] < res.score[1] ? f.a : res.pens ? (res.pens[0] > res.pens[1] ? f.h : f.a) : null;
  if (res.pens && !quick) {
    res.events.push({ id: res.events.length, t: res.total, min: "Pens", side: null, type: "pens", sc: res.score, text: `Penalty shoot-out: ${res.names[0]} ${res.pens[0]}-${res.pens[1]} ${res.names[1]}. ${g.clubs[res.w].name} go through!` });
  }
  return res;
}

function commit(g, f, res) {
  const [hs, as] = res.score;
  const userIn = f.h === g.userId || f.a === g.userId;
  Object.keys(res.rec).forEach((pid) => {
    const r = res.rec[pid], p = g.players[pid]; if (!p || !r.on) return;
    const si = res.owner[pid], gs = res.score[si], gc = res.score[1 - si];
    const started = res.snap.some((sn) => sn.some((x) => x.pid === pid));
    p.st.app++; p.st.g += r.g; p.st.ast += r.a; p.st.rt += res.ratings[pid] || 6; p.pl = true;
    const pr = res.press[si];
    p.fit = clamp(p.fit - (started ? 20 + (pr === "High" ? 5 : pr === "Low" ? -4 : 0) + (p.age >= 31 ? 3 : 0) : 8), 0, 100);
    p.morale = clamp(p.morale + (gs > gc ? 4 : gs < gc ? -4 : 0) + (r.g ? 3 : 0) + ((res.ratings[pid] || 6) >= 8 ? 2 : 0) - (gc - gs >= 3 ? 2 : 0), 0, 100);
    if (res.motm === pid) p.st.mom++;
  });
  res.inj.forEach(({ pid, weeks }) => { const p = g.players[pid]; if (!p) return; p.inj = weeks + 1; if (p.clubId === g.userId) news(g, "injury", `${p.name} injured`, `Expected to miss around ${weeks} week${weeks > 1 ? "s" : ""}.`); });
  res.cards.forEach((c) => {
    const p = g.players[c.pid]; if (!p) return;
    if (c.type === "yellow") { p.yc++; if (p.yc >= 5) { p.yc = 0; p.susp = Math.max(p.susp, 2); if (p.clubId === g.userId) news(g, "board", `${p.name} suspended`, "Five yellow cards this season — one-match ban."); } }
    else if (c.type === "yellow2") { p.susp = Math.max(p.susp, 2); }
    else { p.susp = Math.max(p.susp, rnd(1, 3) + 1); if (p.clubId === g.userId) news(g, "board", `${p.name} sent off`, `Suspended for ${p.susp - 1} match${p.susp > 2 ? "es" : ""}.`); }
  });
  if (f.comp === "L") addTable(g.lg.tab, f.h, f.a, hs, as);
  else if (f.comp === "EG") addTable(g.eu.tab, f.h, f.a, hs, as);
  else if (f.comp === "C") g.cup.rounds[f.ref[0]].ties[f.ref[1]].res = { hs, as, pens: res.pens || null, w: res.w };
  else if (f.comp === "ES") g.eu.ko.sf[f.ref].res = { hs, as, pens: res.pens || null, w: res.w };
  else if (f.comp === "EF") { g.eu.ko.f[f.ref].res = { hs, as, pens: res.pens || null, w: res.w }; g.eu.won = res.w; }
  if (f.comp === "C" && f.ref[0] === 3) g.cup.won = res.w;
  const names = (si) => res.events.filter((e) => e.type === "goal" && e.side === (si === 0 ? "h" : "a")).map((e) => `${sur(g.players[e.p].name)} ${e.min}'`);
  g.results.push({ s: g.season, d: g.day, comp: f.comp, h: f.h, a: f.a, hs, as, pens: res.pens || null, sc: [names(0), names(1)] });
  if (g.results.length > 260) g.results.shift();
  const hc = g.clubs[f.h];
  if (f.h === g.userId) {
    const fill = clamp(0.62 + hc.rep / 250 + (g.fans - 50) / 300 + rf(-0.04, 0.04), 0.55, 1);
    const att = Math.round(hc.cap * fill); const rev = att * hc.ticket * (1 + 0.06 * (hc.fac.fan - 1));
    hc.balance += rev; g.fin.matchday += rev; g.fin.att = att;
  }
  if (userIn) userAfterMatch(g, f, res);
}

function userAfterMatch(g, f, res) {
  const home = f.h === g.userId, si = home ? 0 : 1, gs = res.score[si], gc = res.score[1 - si];
  const won = res.w ? res.w === g.userId : gs > gc, draw = gs === gc && !f.ko;
  const opp = g.clubs[home ? f.a : f.h], me = g.clubs[g.userId];
  const diff = opp.rep - me.rep;
  g.last = { h: f.h, a: f.a, hs: res.score[0], as: res.score[1], pens: res.pens || null, comp: f.comp, d: g.day, s: g.season, won, draw };
  if (f.comp === "L" || f.comp === "EG") {
    if (won && gs > gc) { g.board = clamp(g.board + (diff > 8 ? 3 : 2), 0, 100); g.fans = clamp(g.fans + 2, 0, 100); g.mgr.xp += 30; }
    else if (draw) { g.board = clamp(g.board + (diff > 8 ? 1 : -0.5), 0, 100); g.mgr.xp += 10; }
    else { g.board = clamp(g.board - (diff > 8 ? 1 : 2.5), 0, 100); g.fans = clamp(g.fans - 2, 0, 100); g.mgr.xp += 3; }
  } else { if (won) { g.mgr.xp += 45; g.board = clamp(g.board + 2, 0, 100); g.fans = clamp(g.fans + 2, 0, 100); } else { g.board = clamp(g.board - 2, 0, 100); g.fans = clamp(g.fans - 3, 0, 100); } }
  const sc = g.clubs[res.ids[0]], oc = g.clubs[res.ids[1]];
  const best = res.motm ? g.players[res.motm] : null;
  const scorers = res.events.filter((e) => e.type === "goal").map((e) => sur(g.players[e.p].name));
  const hd = gs > gc ? pick([`${me.name} ${gs > gc + 2 ? "demolish" : "see off"} ${opp.name}`, `${me.name} too strong for ${opp.name}`, `Three points for ${me.name} against ${opp.name}`]) : gs < gc ? pick([`${opp.name} edge past ${me.name}`, `${me.name} beaten at ${home ? "home" : "away"} by ${opp.name}`, `Defeat for ${me.name} as ${opp.name} take it`]) : `${me.name} and ${opp.name} share the spoils`;
  const body = `${sc.short} ${res.score[0]}-${res.score[1]} ${oc.short}${res.pens ? ` (pens ${res.pens[0]}-${res.pens[1]})` : ""}. ${scorers.length ? "Goals: " + scorers.join(", ") + "." : "No goals."} ${best ? `Man of the match: ${best.name} (${res.ratings[best.id]}).` : ""} Possession ${res.poss[0]}%-${res.poss[1]}%, shots ${res.stats[0].shots}-${res.stats[1].shots}.`;
  news(g, "match", hd, body);
  const fan = gs > gc ? pick(["Supporters are singing in the stands — the mood is electric.", "Fans hail the performance as the best of the season.", "Social media is buzzing after a convincing display."]) : gs < gc ? pick(["Fans booed at full time and want answers.", "Supporters left unhappy, with calls for changes in the lineup.", "Frustration on the terraces after a flat performance."]) : "Fans leave split — a point that feels either fair or frustrating.";
  news(g, "fans", "Fan reaction", fan);
}

/* ------------------------------ weekly tick ------------------------------ */
const AREAS = { Balanced: { pace: 1, shooting: 1, passing: 1, dribbling: 1, defending: 1, physical: 1 }, Attacking: { pace: 1.2, shooting: 2, passing: 1, dribbling: 1.6, defending: 0.3, physical: 0.6 }, Defending: { pace: 0.8, shooting: 0.3, passing: 1, dribbling: 0.4, defending: 2, physical: 1.4 }, Fitness: { pace: 1.6, shooting: 0.5, passing: 0.5, dribbling: 0.6, defending: 0.8, physical: 2 } };
function grow(p, n, focus = "Balanced") {
  const w = POSW[p.pos], f = AREAS[focus] || AREAS.Balanced;
  for (let i = 0; i < n; i++) { const k = wpick(ATTRS, (a) => (w[a] || 0.04) * f[a]); p.a[k] = clamp(p.a[k] + 1, 15, 97); }
}
function decline(p, n) { for (let i = 0; i < n; i++) { const k = wpick(["pace", "physical", "dribbling", "shooting", "defending", "passing"], (a) => ({ pace: 3, physical: 2, dribbling: 1.5, shooting: 0.7, defending: 0.6, passing: 0.4 }[a])); p.a[k] = clamp(p.a[k] - 1, 15, 97); } }
const BADGES = [
  { n: "No badge", xp: 0, perk: "Learning the ropes." },
  { n: "D licence", xp: 100, perk: "A second scout slot." },
  { n: "C licence", xp: 300, perk: "Agent fees cut by 15%." },
  { n: "B licence", xp: 700, perk: "Players develop 10% faster. A third scout slot." },
  { n: "A licence", xp: 1400, perk: "Players ask for 5% less in wages." },
  { n: "Pro licence", xp: 2500, perk: "A fourth scout slot. Top clubs take notice." },
];
const badgeLvl = (xp) => BADGES.reduce((l, b, i) => (xp >= b.xp ? i : l), 0);
const scoutSlots = (g) => { const l = badgeLvl(g.mgr.xp); return 1 + (l >= 1) + (l >= 3) + (l >= 5); };
const agentRate = (g) => (badgeLvl(g.mgr.xp) >= 2 ? 0.051 : 0.06);

function tick(g, played) {
  const me = g.clubs[g.userId];
  const avgTop = {};
  g.clubIds.concat(g.foreignIds).forEach((cid) => { const ov = firstTeam(g, cid).map(ovr).sort((a, b) => b - a); avgTop[cid] = ov[10] || 0; });
  Object.values(g.players).forEach((p) => {
    const c = g.clubs[p.clubId];
    if (!c) return;
    const med = c.fac.med;
    if (p.inj > 0) { p.inj--; if (chance(0.08 * (med - 1)) && p.inj > 0) p.inj--; }
    if (played.has(p.clubId) && p.susp > 0) p.susp--;
    p.fit = clamp(p.fit + (p.pl ? 14 : 32) + (med - 1), 0, 100);
    if (played.has(p.clubId) && !p.pl && !p.youth && p.inj <= 0 && ovr(p) > avgTop[p.clubId] + 1) p.morale = clamp(p.morale - 2, 0, 100);
    p.morale = clamp(p.morale + (p.morale > 70 ? -1 : p.morale < 55 ? 1 : 0), 0, 100);
    p.pl = false;
    const tr = c.fac.train + (badgeLvl(g.mgr.xp) >= 3 && p.clubId === g.userId ? 0.5 : 0);
    const o = ovr(p);
    if (p.age <= 29 && o < p.pot) {
      const pr = (p.age <= 20 ? 0.09 : p.age <= 23 ? 0.06 : p.age <= 27 ? 0.025 : 0.01) * (0.8 + 0.1 * tr) * (p.youth ? 1.3 : 1);
      if (chance(pr)) grow(p, 1, c.id === g.userId ? c.focus : "Balanced");
    } else if (p.age >= 31 && chance(0.03 * (p.age - 29) * 0.5)) decline(p, 1);
    if (p.clubId === g.userId && !p.youth) {
      if (p.morale < 18 && !p.wantsOut && chance(0.25)) { p.wantsOut = true; news(g, "transfer", `${p.name} wants to leave`, "Unhappy with his situation and asking for a move."); }
      if (p.morale > 40 && p.wantsOut) p.wantsOut = false;
    }
  });
  // user finances
  const wages = wageBill(g, g.userId), staff = 25e3 + 12e3 * (me.fac.train + me.fac.acad + me.fac.fan + me.fac.med - 4) + g.scouts.reduce((s, x) => s + x.wage, 0);
  const sponsor = 210e3 * Math.pow(me.rep / 50, 3), tv = 250e3 + (12 - sortTab(g.lg.tab, g.clubIds).indexOf(g.userId)) * 40e3, merch = 20e3 * Math.pow(me.rep / 50, 2.5) * (0.8 + g.fans / 250);
  const inc = sponsor + tv + merch;
  me.balance += inc - wages - staff;
  g.fin.last = { sponsor, tv, merch, matchday: g.fin.matchday, wages, staff };
  g.fin.matchday = 0;
  g.ledger.push({ s: g.season, d: g.day, b: me.balance }); if (g.ledger.length > 80) g.ledger.shift();
  // builds
  me.builds = me.builds.filter((b) => {
    if (b.done > g.day) return true;
    if (b.k === "cap") { me.cap += 5000; news(g, "board", "Stadium expansion complete", `Capacity is now ${me.cap.toLocaleString()}.`); }
    else { me.fac[b.k]++; news(g, "board", `${FAC_NAME[b.k]} upgraded`, `Now level ${me.fac[b.k]}.`); }
    return false;
  });
  scoutTick(g); genOffers(g); aiMoves(g); rumours(g);
  if (g.day === 1 || g.day === 16) {
    const ys = genYouth(g, me, rnd(2, 3), me.fac.acad);
    news(g, "youth", "Academy intake", `${ys.length} new youngsters have joined the academy. Check their potential.`);
  }
  if (me.fac) g.offers = g.offers.filter((o) => o.exp >= g.day);
}
const FAC_NAME = { train: "Training ground", acad: "Youth academy", fan: "Fan zone", med: "Medical centre", cap: "Stadium" };

/* ------------------------------ scouting ------------------------------ */
const SCOUT_FIRST = ["Alan", "Bruno", "Carla", "Dev", "Elena", "Frank", "Gustavo", "Hana", "Ivor", "Jana"];
const SCOUT_LAST = ["Meadows", "Okoro", "Ribeiro", "Sato", "Keane", "Lund", "Ferrer", "Haas", "Quill", "Ramos"];
function genScout() { const skill = rnd(1, 5); return { id: uid("s"), name: `${pick(SCOUT_FIRST)} ${pick(SCOUT_LAST)}`, skill, wage: 2000 * skill + 1000, country: null }; }
function reportText(p) {
  const o = ovr(p); const top = ATTRS.slice().sort((a, b) => p.a[b] - p.a[a]); const low = top[top.length - 1];
  const verdict = p.pot >= 88 ? "Generational talent. Sign him before others notice." : p.pot >= 80 ? "A future star with a high ceiling." : p.pot >= 70 ? "Will be a solid first-team player." : "Useful squad depth, limited upside.";
  return `${p.name}, ${p.age}, ${POS_LABEL[p.pos]}. Currently ${o}, projected peak ${p.pot}. Best trait: ${ATTR_LABEL[top[0]].toLowerCase()} (${p.a[top[0]]}); weakest: ${ATTR_LABEL[low].toLowerCase()} (${p.a[low]}). ${verdict}`;
}
function scoutTick(g) {
  g.scouts.forEach((sc) => {
    if (!sc.country) return;
    if (sc.country === "England") {
      const pool = Object.values(g.players).filter((p) => g.clubs[p.clubId] && p.clubId !== g.userId && !g.clubs[p.clubId].foreign && !p.pk && !p.youth);
      for (let i = 0; i < 1 + (sc.skill >= 4 ? 1 : 0); i++) { const p = pick(pool); if (!p) break; p.pk = true; addReport(g, p, sc); }
    } else if (chance(0.55 + sc.skill * 0.08)) {
      const pool = Object.values(g.players).filter((p) => p.clubId === "WORLD" && !p.found && p.nat === sc.country);
      if (!pool.length) return;
      const gemmy = chance(0.1 + sc.skill * 0.05) ? pool.filter((p) => p.pot >= 80) : [];
      const p = gemmy.length ? pick(gemmy) : pick(pool); p.found = true; p.pk = true; addReport(g, p, sc);
    }
  });
}
function addReport(g, p, sc) {
  g.reports.unshift({ id: uid("r"), pid: p.id, d: g.day, s: g.season, scout: sc.name, text: reportText(p) });
  if (g.reports.length > 40) g.reports.length = 40;
  if (p.pot >= 85 && p.age <= 20) news(g, "scout", `💎 Wonderkid found: ${p.name}`, `${sc.name} reports a ${p.age}-year-old ${POS_LABEL[p.pos].toLowerCase()} in ${p.nat} with huge potential.`);
}

/* ------------------------------ transfers ------------------------------ */
function askPrice(g, p) {
  const club = g.clubs[p.clubId]; let m = 1;
  if (p.clubId === "WORLD") m = 1.05;
  else if (club) {
    const n = squadOf(g, club.id).filter((x) => !x.youth).length;
    if (n <= 20) m += 0.2; if (p.listed) m -= 0.1; if (p.wantsOut) m -= 0.15; if (p.contract <= 1) m -= 0.2; if (club.rep > 70) m += 0.1;
  }
  if (p.age <= 21 && p.pot >= ovr(p) + 8) m += 0.1;
  return Math.max(20e3, Math.round((valueOf(p) * m) / 1e4) * 1e4);
}
function minRepFor(p) { return Math.max(0, (ovr(p) - 44) / 0.5 - 2); }
function wageDemand(g, p) { return Math.round((wageOf(p) * (1.08 + (p.morale < 40 ? 0.1 : 0)) * (p.age <= 20 ? 0.8 : 1) * (badgeLvl(g.mgr.xp) >= 4 ? 0.95 : 1)) / 100) * 100; }
function evalBid(g, p, fee) {
  const ask = askPrice(g, p);
  if (p.clubId === "FA") return { ok: true, ask: 0 };
  if (p.rc && fee >= p.rc) return { ok: true, clause: true, ask };
  if (fee >= ask) return { ok: true, ask };
  if (fee >= ask * 0.85) return { ok: false, counter: Math.round((ask * 0.5 + fee * 0.5) / 1e4) * 1e4 || ask, ask };
  return { ok: false, reject: true, ask };
}
function signPlayer(g, p, { fee, wage, years, loan, clause }) {
  const me = g.clubs[g.userId]; const from = p.clubId; const fromC = g.clubs[from];
  const agent = loan ? 0 : Math.max(20e3, Math.round((p.clubId === "FA" ? wage * 10 : fee) * agentRate(g)));
  me.balance -= fee + agent;
  if (fromC && !fromC.foreign) fromC.balance += fee;
  p.clubId = g.userId; p.listed = false; p.wantsOut = false; p.youth = false;
  p.wage = wage; p.contract = years; p.morale = clamp(Math.max(p.morale, 75), 0, 100);
  if (clause) p.rc = clause;
  if (from === "WORLD") p.cn = null;
  if (loan) p.loan = { from: from === "FA" ? "FA" : from, out: false };
  news(g, "transfer", loan ? `${p.name} joins on loan` : `${p.name} signs for ${me.name}`, `${loan ? "Loan" : "Fee"} ${money(fee)}${agent ? `, agent fee ${money(agent)}` : ""}. Wage ${money(wage)}/wk.`);
  return agent;
}
function genOffers(g) {
  const sq = firstTeam(g, g.userId).filter((p) => !p.loan);
  const cands = sq.filter((p) => p.listed || (ovr(p) >= 62 && chance(0.012)) || p.wantsOut);
  cands.forEach((p) => {
    if (g.offers.some((o) => o.pid === p.id)) return;
    if (!p.listed && !p.wantsOut && !windowOpen(g)) return;
    if (!chance(p.listed ? 0.5 : 0.3)) return;
    const clubs = g.clubIds.filter((c) => c !== g.userId && g.clubs[c].rep >= minRepFor(p) - 6);
    if (!clubs.length) return;
    const from = wpick(clubs, (c) => g.clubs[c].rep);
    let fee = Math.round((valueOf(p) * rf(0.8, 1.25)) / 1e4) * 1e4;
    if (p.rc && chance(0.3)) fee = p.rc;
    g.offers.push({ id: uid("o"), pid: p.id, from, fee, exp: g.day + 2, clause: p.rc && fee === p.rc });
    news(g, "transfer", `${g.clubs[from].name} bid for ${p.name}`, `Offer of ${money(fee)} received.`);
  });
}
function aiMoves(g) {
  if (!windowOpen(g) || !chance(0.35)) return;
  const buyer = pick(g.clubIds.filter((c) => c !== g.userId)), sellerId = pick(g.clubIds.filter((c) => c !== g.userId && c !== buyer));
  const sq = firstTeam(g, sellerId); if (sq.length < 22) return;
  const p = pick(sq.filter((x) => ovr(x) < g.clubs[buyer].rep * 0.42 + 40 + 6)); if (!p) return;
  p.clubId = buyer; p.listed = false;
  news(g, "transfer", `${g.clubs[buyer].short} sign ${p.name}`, `${g.clubs[sellerId].name} agree a fee of ${money(askPrice(g, p))}.`);
  const bsq = firstTeam(g, buyer); if (bsq.length > 27) { const w = bsq.sort((a, b) => ovr(a) - ovr(b))[0]; w.clubId = "FA"; w.contract = 0; }
}
function rumours(g) {
  if (!chance(0.22)) return;
  const pool = Object.values(g.players).filter((p) => g.clubs[p.clubId] && !g.clubs[p.clubId].foreign && ovr(p) >= 65);
  const p = pick(pool); if (!p) return;
  const to = pick(g.clubIds.filter((c) => c !== p.clubId));
  const mine = p.clubId === g.userId;
  news(g, "rumour", mine ? `Rumour: ${g.clubs[to].name} keen on ${p.name}` : `Rumour: ${g.clubs[to].name} linked with ${p.name}`, mine ? "Sources say a bid could arrive soon." : `The ${p.age}-year-old ${POS_LABEL[p.pos].toLowerCase()} is valued at around ${money(valueOf(p))}.`);
}

/* ------------------------------ run a day ------------------------------ */
function advanceDay(g, userRes) {
  const played = new Set();
  g.today.forEach((f) => {
    const isUser = f.h === g.userId || f.a === g.userId;
    const res = isUser && userRes ? userRes : runMatch(g, f, !isUser);
    commit(g, f, res); played.add(f.h); played.add(f.a);
  });
  const user = g.today.find((f) => f.h === g.userId || f.a === g.userId);
  if (!user) {
    // rest week: slight recovery + morale drift
    squadOf(g, g.userId).forEach((p) => (p.fit = clamp(p.fit + 8, 0, 100)));
  }
  tick(g, played);
  g.day++;
  g.sacked = null;
  if (g.board < 10 && g.day > 6) { g.sacked = true; }
  if (g.day >= g.cal.length) endSeason(g); else prepareDay(g);
}

/* ------------------------------ season end ------------------------------ */
function endSeason(g) {
  g.phase = "seasonEnd";
  const order = sortTab(g.lg.tab, g.clubIds); const pos = order.indexOf(g.userId) + 1;
  const me = g.clubs[g.userId];
  const byRep = [...g.clubIds].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep); const exp = byRep.indexOf(g.userId) + 1;
  const row = g.lg.tab[g.userId];
  const prize = (13 - pos) * 1.1e6 + (g.cup.won === g.userId ? 3e6 : 0) + (g.eu.won === g.userId ? 10e6 : 0);
  me.balance += prize;
  const trophies = [];
  if (order[0] === g.userId) trophies.push("League"); if (g.cup.won === g.userId) trophies.push("Cup"); if (g.eu.won === g.userId) trophies.push("Continental Cup");
  // awards
  const all = Object.values(g.players).filter((p) => g.clubIds.includes(p.clubId) && p.st.app >= 8);
  const avg = (p) => p.st.rt / Math.max(1, p.st.app);
  const pots = all.slice().sort((a, b) => avg(b) + b.st.g * 0.05 + b.st.mom * 0.03 - (avg(a) + a.st.g * 0.05 + a.st.mom * 0.03))[0];
  const boot = Object.values(g.players).filter((p) => g.clubIds.includes(p.clubId)).sort((a, b) => b.st.g - a.st.g)[0];
  const assist = Object.values(g.players).filter((p) => g.clubIds.includes(p.clubId)).sort((a, b) => b.st.ast - a.st.ast)[0];
  const young = all.filter((p) => p.age <= 21).sort((a, b) => avg(b) - avg(a))[0];
  const mgrScore = (cid) => { const r = g.lg.tab[cid]; return r.pts - (13 - (byRep.indexOf(cid) + 1)) * 5.2; };
  const mgrBest = [...g.clubIds].sort((a, b) => mgrScore(b) - mgrScore(a))[0];
  const A = (p) => (p ? { pid: p.id, name: p.name, club: g.clubs[p.clubId] ? g.clubs[p.clubId].short : "", v: p.id === (boot && boot.id) ? p.st.g : null } : null);
  const awards = {
    pots: pots && { n: pots.name, c: g.clubs[pots.clubId].name, v: avg(pots).toFixed(2) + " avg" },
    boot: boot && { n: boot.name, c: g.clubs[boot.clubId].name, v: boot.st.g + " goals" },
    assist: assist && { n: assist.name, c: g.clubs[assist.clubId].name, v: assist.st.ast + " assists" },
    young: young && { n: young.name, c: g.clubs[young.clubId].name, v: avg(young).toFixed(2) + " avg" },
    mgr: { n: mgrBest === g.userId ? g.mgr.name : g.clubs[mgrBest].mgr, c: g.clubs[mgrBest].name, v: g.lg.tab[mgrBest].pts + " pts" },
  };
  const userWon = { pots: pots && pots.clubId === g.userId, boot: boot && boot.clubId === g.userId, mgr: mgrBest === g.userId };
  if (userWon.mgr) { g.mgr.xp += 150; g.mgr.awards = (g.mgr.awards || 0) + 1; }
  if (userWon.pots || userWon.boot) g.mgr.xp += 40;
  // manager progression
  const dxp = 80 + (exp - pos) * 25 + trophies.length * 250; g.mgr.xp += Math.max(0, dxp);
  const dr = (exp - pos) * 1.6 + trophies.length * 5 + 1; g.mgr.rep = clamp(g.mgr.rep + dr, 5, 100);
  g.mgr.trophies += trophies.length; g.mgr.seasons++;
  const verdict = pos <= exp - 1 ? "Exceeded expectations" : pos <= exp + 1 ? "Met expectations" : "Fell short of expectations";
  g.board = clamp(g.board + (exp - pos) * 4 + trophies.length * 8, 0, 100);
  // reputation drift
  g.clubIds.forEach((cid) => { const c = g.clubs[cid], p = order.indexOf(cid) + 1, e = byRep.indexOf(cid) + 1; c.rep = clamp(c.rep + (e - p) * 0.5 + (cid === g.userId ? trophies.length * 2 : 0) + (g.cup.won === cid ? 1 : 0) + (g.eu.won === cid ? 2 : 0), 25, 95); c.repHist.push(Math.round(c.rep * 10) / 10); });
  // job offers
  const jobs = g.clubIds.filter((c) => c !== g.userId && g.clubs[c].rep > me.rep + 3 && g.mgr.rep >= g.clubs[c].rep - 6).slice(0, 2);
  g.summary = { s: g.season, pos, exp, row: { ...row }, order, trophies, prize, awards, verdict, jobs, userWon, cup: g.cup.won, eu: g.eu.won, euPlayed: g.eu.teams.includes(g.userId) };
  g.history.unshift({ s: g.season, club: me.name, pos, pts: row.pts, trophies, champ: order[0], cup: g.cup.won, eu: g.eu.won });
  news(g, "award", `Season ${g.season} complete`, `${g.clubs[order[0]].name} win the league. You finished ${pos}${["st", "nd", "rd"][pos - 1] || "th"}.`);
}

function nextSeason(g) {
  const order = g.summary.order;
  Object.values(g.players).forEach((p) => {
    if (p.loan) { if (p.loan.from === "FA") { p.clubId = "FA"; p.contract = 0; } else p.clubId = p.loan.from; p.loan = null; }
    p.age++; p.contract--; p.st = { app: 0, g: 0, ast: 0, rt: 0, mom: 0 }; p.yc = 0; p.fit = 100; p.inj = Math.max(0, p.inj - 6); p.susp = 0; p.listed = false;
    const c = g.clubs[p.clubId];
    if (p.age <= 25 && ovr(p) < p.pot && p.clubId !== "FA") grow(p, Math.round((p.pot - ovr(p)) * rf(0.08, 0.28)), c && c.id === g.userId ? c.focus : "Balanced");
    else if (p.age >= 30) decline(p, rnd(0, 2) + (p.age >= 33 ? 1 : 0));
    p.pot = Math.max(p.pot, ovr(p));
    if (p.clubId === "WORLD" && p.age <= 33) { p.wage = Math.round(wageOf(p) / 100) * 100; }
  });
  Object.values(g.players).forEach((p) => {
    if (p.age >= 37 && p.clubId !== g.userId) { delete g.players[p.id]; return; }
    if (p.clubId === "FA" && (p.age >= 36 || chance(0.35))) { delete g.players[p.id]; return; }
    if (p.contract <= 0 && g.clubs[p.clubId]) {
      if (p.clubId === g.userId && !p.youth) { p.clubId = "FA"; news(g, "transfer", `${p.name} leaves`, "His contract expired and he departs as a free agent."); }
      else if (p.clubId !== g.userId) { p.contract = rnd(2, 4); }
    }
  });
  // AI clubs: refill squads
  g.clubIds.concat(g.foreignIds).forEach((cid) => {
    if (cid === g.userId) return;
    const c = g.clubs[cid];
    const sq = firstTeam(g, cid);
    const need = SQUAD.filter((pos, i) => i < 24); const cnt = {}; sq.forEach((p) => (cnt[p.pos] = (cnt[p.pos] || 0) + 1));
    const want = {}; need.forEach((pos) => (want[pos] = (want[pos] || 0) + 1));
    POS.forEach((pos) => { for (let k = (cnt[pos] || 0); k < want[pos]; k++) { const p = genPlayer({ pos, target: 38 + c.rep * 0.42 + rf(-6, 4), age: rnd(18, 28), nat: c.foreign ? c.nat : chance(0.6) ? "England" : pick(COUNTRY_LIST), clubId: cid, pot: undefined }); g.players[p.id] = p; } });
    firstTeam(g, cid).sort((a, b) => ovr(b) - ovr(a)).slice(28).forEach((p) => delete g.players[p.id]);
  });
  genFA(g, 14);
  // world refresh: new prospects replace some old
  COUNTRY_LIST.filter((c) => c !== "England").forEach((c) => {
    for (let i = 0; i < 3; i++) { const pos = pick(POS); const p = genPlayer({ pos, target: rnd(40, 58), age: rnd(16, 19), nat: c, clubId: "WORLD", pot: rnd(76, 95), found: false, cn: pick(OVERSEAS) }); g.players[p.id] = p; }
  });
  // youth intake + finances
  const me = g.clubs[g.userId];
  genYouth(g, me, rnd(3, 5), me.fac.acad);
  g.season++; g.offers = []; g.fin = { matchday: 0, att: 0, last: g.fin.last };
  Object.values(g.clubs).forEach((c) => { c.ticket = Math.round(22 + c.rep * 0.55); });
  me.tac.xi = []; me.tac.capt = me.tac.pk = me.tac.fk = me.tac.ck = null;
  setupSeason(g, order);
  news(g, "board", `Season ${g.season} begins`, `The transfer window is open. Expectation: ${expectLabel(g)}.`);
}
function expectLabel(g) {
  const byRep = [...g.clubIds].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep); const e = byRep.indexOf(g.userId) + 1;
  return e <= 1 ? "win the league" : e <= 4 ? "finish in the top four" : e <= 8 ? "finish in the top half" : "avoid the bottom three";
}

function newGame({ clubId, custom, manager }) {
  const g = { v: 1, season: 1, day: 0, phase: "play", mgr: { name: manager || "The Gaffer", xp: 0, rep: 35, trophies: 0, seasons: 0, awards: 0 }, userId: clubId, clubs: {}, clubIds: [], foreignIds: [], players: {}, news: [], offers: [], scouts: [], reports: [], ledger: [], board: 60, fans: 60, history: [], fin: { matchday: 0, att: 0, last: null }, results: [], last: null, live: null, sacked: null };
  CLUB_DEFS.forEach(([id, n, s, c1, c2, rep, mg], idx) => {
    let def = { id, n, s, c1, c2, rep }; const rx = REALX[id];
    let ex = { stad: rx.stad, cap: rx.cap, pat: rx.pat };
    if (custom && id === "ev") { def = { id: "ev", n: custom.name, s: custom.short, c1: custom.color, c2: "#ffffff", rep: 45 }; ex = { cap: 12000, pat: "solid", custom: true, stad: custom.name.split(" ")[0] + " Park" }; }
    const c = makeClub(def.id, def.n, def.s, def.c1, def.c2, def.rep, mg, ex);
    if (custom && id === "ev") { c.balance = 12e6; }
    g.clubs[id] = c; g.clubIds.push(id);
  });
  FOREIGN_DEFS.forEach(([id, n, s, c1, c2, rep, nat]) => { g.clubs[id] = makeClub(id, n, s, c1, c2, rep, "—", { foreign: true, nat, stad: REALX[id].stad, cap: REALX[id].cap, pat: REALX[id].pat }); g.foreignIds.push(id); });
  g.clubIds.concat(g.foreignIds).forEach((id) => genSquad(g, g.clubs[id]));
  if (custom) g.userId = "ev";
  const me = g.clubs[g.userId]; me.mgrIsUser = true;
  genYouth(g, me, 4, me.fac.acad); genWorld(g); genFA(g, 24);
  const sc = genScout(); sc.skill = 2; sc.wage = 5000; sc.country = "England"; g.scouts.push(sc);
  setupSeason(g, null);
  news(g, "board", `Welcome to ${me.name}`, `The board expects you to ${expectLabel(g)}. The summer transfer window is open.`);
  g.ledger.push({ s: 1, d: 0, b: me.balance });
  return g;
}

/* =====================================================================
   Real clubs and players (approximate 2025/26 snapshot).
   Ratings are the author's own estimates, not official data.
   Crests are stylised shields in club colours, not official badges.
   Format: Name,POS,age,overall,NAT[,potential]
   ===================================================================== */
const NATS = {
  ENG: ["England", "🏴"], SCO: ["Scotland", "🏴"], WAL: ["Wales", "🏴"], NIR: ["Northern Ireland", "🇬🇧"], IRL: ["Ireland", "🇮🇪"],
  ESP: ["Spain", "🇪🇸"], GER: ["Germany", "🇩🇪"], FRA: ["France", "🇫🇷"], ITA: ["Italy", "🇮🇹"], POR: ["Portugal", "🇵🇹"], NED: ["Netherlands", "🇳🇱"],
  BEL: ["Belgium", "🇧🇪"], CRO: ["Croatia", "🇭🇷"], SUI: ["Switzerland", "🇨🇭"], NOR: ["Norway", "🇳🇴"], SWE: ["Sweden", "🇸🇪"], DEN: ["Denmark", "🇩🇰"],
  HUN: ["Hungary", "🇭🇺"], POL: ["Poland", "🇵🇱"], CZE: ["Czechia", "🇨🇿"], AUT: ["Austria", "🇦🇹"], SVN: ["Slovenia", "🇸🇮"], ROU: ["Romania", "🇷🇴"],
  GRE: ["Greece", "🇬🇷"], TUR: ["Türkiye", "🇹🇷"], UKR: ["Ukraine", "🇺🇦"], GEO: ["Georgia", "🇬🇪"], RUS: ["Russia", "🇷🇺"],
  BRA: ["Brazil", "🇧🇷"], ARG: ["Argentina", "🇦🇷"], URU: ["Uruguay", "🇺🇾"], COL: ["Colombia", "🇨🇴"], ECU: ["Ecuador", "🇪🇨"], PAR: ["Paraguay", "🇵🇾"],
  USA: ["USA", "🇺🇸"], CAN: ["Canada", "🇨🇦"], MEX: ["Mexico", "🇲🇽"], JAM: ["Jamaica", "🇯🇲"],
  MAR: ["Morocco", "🇲🇦"], ALG: ["Algeria", "🇩🇿"], EGY: ["Egypt", "🇪🇬"], SEN: ["Senegal", "🇸🇳"], CMR: ["Cameroon", "🇨🇲"], CIV: ["Ivory Coast", "🇨🇮"],
  GHA: ["Ghana", "🇬🇭"], GAM: ["Gambia", "🇬🇲"], COD: ["DR Congo", "🇨🇩"], GNB: ["Guinea-Bissau", "🇬🇼"], NGA: ["Nigeria", "🇳🇬"],
  JPN: ["Japan", "🇯🇵"], KOR: ["South Korea", "🇰🇷"], UZB: ["Uzbekistan", "🇺🇿"],
};
const FLAGS = {}; Object.values(NATS).forEach(([n, f]) => (FLAGS[n] = f));

const REAL = [
  { id: "mc", name: "Manchester City", short: "MCI", c1: "#6cabdd", c2: "#1c2c5b", rep: 92, stad: "Etihad Stadium", cap: 53500, pat: "solid", nat: "England",
    sq: "Gianluigi Donnarumma,GK,26,88,ITA;Joško Gvardiol,CB,24,86,CRO;Rúben Dias,CB,28,87,POR;Manuel Akanji,CB,30,83,SUI;John Stones,CB,31,84,ENG;Rayan Aït-Nouri,FB,24,82,ALG;Matheus Nunes,FB,27,82,POR;Rodri,DM,29,91,ESP;Mateo Kovačić,CM,31,82,CRO;Tijjani Reijnders,CM,27,84,NED;Bernardo Silva,CM,31,87,POR;Phil Foden,AM,25,86,ENG;Rayan Cherki,AM,22,82,FRA,88;Jérémy Doku,W,23,83,BEL,88;Savinho,W,21,82,BRA,89;Erling Haaland,ST,25,91,NOR;Omar Marmoush,ST,26,84,EGY;Abdukodir Khusanov,CB,21,78,UZB,86" },
  { id: "ar", name: "Arsenal", short: "ARS", c1: "#ef0107", c2: "#ffffff", rep: 91, stad: "Emirates Stadium", cap: 60700, pat: "solid", nat: "England",
    sq: "David Raya,GK,30,86,ESP;William Saliba,CB,24,88,FRA;Gabriel Magalhães,CB,28,87,BRA;Piero Hincapié,CB,23,81,ECU;Ben White,FB,28,82,ENG;Riccardo Calafiori,FB,23,82,ITA;Jurriën Timber,FB,24,83,NED;Martín Zubimendi,DM,26,84,ESP;Declan Rice,CM,26,88,ENG;Mikel Merino,CM,29,82,ESP;Martin Ødegaard,AM,27,87,NOR;Eberechi Eze,AM,27,82,ENG;Bukayo Saka,W,24,89,ENG;Gabriel Martinelli,W,24,83,BRA;Leandro Trossard,W,31,81,BEL;Noni Madueke,W,23,80,ENG;Viktor Gyökeres,ST,27,85,SWE;Kai Havertz,ST,26,82,GER;Gabriel Jesus,ST,28,81,BRA" },
  { id: "lv", name: "Liverpool", short: "LIV", c1: "#c8102e", c2: "#ffffff", rep: 90, stad: "Anfield", cap: 61000, pat: "solid", nat: "England",
    sq: "Alisson,GK,33,88,BRA;Virgil van Dijk,CB,34,87,NED;Ibrahima Konaté,CB,26,84,FRA;Milos Kerkez,FB,22,80,HUN,86;Andy Robertson,FB,31,82,SCO;Jeremie Frimpong,FB,24,82,NED;Conor Bradley,FB,22,80,NIR,86;Wataru Endo,DM,32,77,JPN;Ryan Gravenberch,CM,23,86,NED;Alexis Mac Allister,CM,26,86,ARG;Curtis Jones,CM,24,80,ENG;Dominik Szoboszlai,AM,24,85,HUN;Florian Wirtz,AM,22,86,GER,92;Mohamed Salah,W,33,89,EGY;Cody Gakpo,W,26,83,NED;Federico Chiesa,W,28,77,ITA;Hugo Ekitike,ST,23,83,FRA,89;Alexander Isak,ST,26,87,SWE" },
  { id: "ch", name: "Chelsea", short: "CHE", c1: "#034694", c2: "#ffffff", rep: 85, stad: "Stamford Bridge", cap: 40000, pat: "solid", nat: "England",
    sq: "Robert Sánchez,GK,27,79,ESP;Levi Colwill,CB,22,82,ENG,87;Wesley Fofana,CB,24,80,FRA;Trevoh Chalobah,CB,26,79,ENG;Reece James,FB,25,84,ENG;Marc Cucurella,FB,27,82,ESP;Malo Gusto,FB,22,79,FRA;Moisés Caicedo,DM,24,86,ECU;Roméo Lavia,DM,21,77,BEL,85;Enzo Fernández,CM,24,85,ARG;Andrey Santos,CM,21,77,BRA,85;Cole Palmer,AM,23,87,ENG,91;Pedro Neto,W,25,81,POR;Jamie Gittens,W,21,79,ENG,86;Estêvão,W,18,80,BRA,91;Nicolas Jackson,ST,24,80,SEN;João Pedro,ST,24,82,BRA;Liam Delap,ST,22,78,ENG,86" },
  { id: "mu", name: "Manchester United", short: "MUN", c1: "#da291c", c2: "#fbe122", rep: 85, stad: "Old Trafford", cap: 74000, pat: "solid", nat: "England",
    sq: "André Onana,GK,29,80,CMR;Lisandro Martínez,CB,27,83,ARG;Matthijs de Ligt,CB,26,82,NED;Harry Maguire,CB,32,80,ENG;Leny Yoro,CB,19,78,FRA,88;Diogo Dalot,FB,26,81,POR;Luke Shaw,FB,30,81,ENG;Noussair Mazraoui,FB,27,80,MAR;Patrick Dorgu,FB,21,76,DEN,84;Casemiro,DM,33,82,BRA;Manuel Ugarte,DM,24,79,URU;Kobbie Mainoo,CM,20,79,ENG,89;Mason Mount,CM,26,78,ENG;Bruno Fernandes,AM,31,87,POR;Matheus Cunha,AM,26,83,BRA;Bryan Mbeumo,W,26,83,CMR;Amad Diallo,W,23,81,CIV;Benjamin Šeško,ST,22,81,SVN,89;Rasmus Højlund,ST,22,77,DEN,85" },
  { id: "tt", name: "Tottenham Hotspur", short: "TOT", c1: "#ffffff", c2: "#132257", rep: 82, stad: "Tottenham Hotspur Stadium", cap: 62000, pat: "solid", nat: "England",
    sq: "Guglielmo Vicario,GK,29,83,ITA;Cristian Romero,CB,27,85,ARG;Micky van de Ven,CB,24,84,NED;Radu Drăgușin,CB,23,76,ROU;Pedro Porro,FB,26,82,ESP;Destiny Udogie,FB,22,80,ITA;Djed Spence,FB,25,77,ENG;João Palhinha,DM,30,81,POR;Rodrigo Bentancur,CM,28,80,URU;Pape Matar Sarr,CM,23,79,SEN;Lucas Bergvall,CM,19,77,SWE,88;James Maddison,AM,29,83,ENG;Xavi Simons,AM,22,82,NED,89;Mohammed Kudus,W,25,82,GHA;Dejan Kulusevski,W,25,82,SWE;Mathys Tel,W,20,77,FRA,87;Brennan Johnson,W,24,79,WAL;Dominic Solanke,ST,28,80,ENG;Richarlison,ST,28,79,BRA" },
  { id: "nu", name: "Newcastle United", short: "NEW", c1: "#1b1b1b", c2: "#ffffff", rep: 80, stad: "St James' Park", cap: 52300, pat: "stripes", nat: "England",
    sq: "Nick Pope,GK,33,79,ENG;Sven Botman,CB,25,83,NED;Fabian Schär,CB,34,80,SUI;Dan Burn,CB,33,79,ENG;Malick Thiaw,CB,24,80,GER;Tino Livramento,FB,22,82,ENG;Lewis Hall,FB,21,79,ENG,86;Kieran Trippier,FB,35,79,ENG;Bruno Guimarães,CM,27,87,BRA;Sandro Tonali,CM,25,85,ITA;Joelinton,CM,29,82,BRA;Joe Willock,CM,26,77,ENG;Anthony Gordon,W,25,83,ENG;Harvey Barnes,W,27,80,ENG;Anthony Elanga,W,23,78,SWE;Jacob Murphy,W,30,77,ENG;Nick Woltemade,ST,23,81,GER,88;Yoane Wissa,ST,28,79,COD" },
  { id: "av", name: "Aston Villa", short: "AVL", c1: "#670e36", c2: "#95bfe5", rep: 78, stad: "Villa Park", cap: 42700, pat: "solid", nat: "England",
    sq: "Emiliano Martínez,GK,33,85,ARG;Ezri Konsa,CB,28,82,ENG;Pau Torres,CB,28,82,ESP;Tyrone Mings,CB,32,77,ENG;Matty Cash,FB,28,80,POL;Lucas Digne,FB,32,78,FRA;Ian Maatsen,FB,23,78,NED;Boubacar Kamara,DM,26,83,FRA;Amadou Onana,DM,24,82,BEL;Youri Tielemans,CM,28,82,BEL;John McGinn,CM,31,80,SCO;Morgan Rogers,AM,23,83,ENG,88;Emiliano Buendía,AM,29,79,ARG;Leon Bailey,W,28,78,JAM;Donyell Malen,W,26,80,NED;Ollie Watkins,ST,29,82,ENG;Evann Guessand,ST,24,76,CIV" },
  { id: "bh", name: "Brighton & Hove Albion", short: "BHA", c1: "#0057b8", c2: "#ffffff", rep: 72, stad: "Amex Stadium", cap: 31800, pat: "stripes", nat: "England",
    sq: "Bart Verbruggen,GK,23,79,NED,85;Lewis Dunk,CB,34,79,ENG;Jan Paul van Hecke,CB,25,79,NED;Adam Webster,CB,31,76,ENG;Pervis Estupiñán,FB,27,78,ECU;Ferdi Kadıoğlu,FB,26,79,TUR;Joël Veltman,FB,33,75,NED;Carlos Baleba,DM,21,79,CMR,87;Diego Gómez,CM,22,75,PAR;Jack Hinshelwood,CM,20,76,ENG,85;Yasin Ayari,CM,22,77,SWE;Pascal Groß,CM,34,78,GER;Georginio Rutter,AM,23,78,FRA;Brajan Gruda,AM,21,76,GER,84;Kaoru Mitoma,W,28,80,JPN;Yankuba Minteh,W,21,78,GAM,86;Danny Welbeck,ST,34,76,ENG" },
  { id: "wh", name: "West Ham United", short: "WHU", c1: "#7a263a", c2: "#1bb1e7", rep: 70, stad: "London Stadium", cap: 62000, pat: "solid", nat: "England",
    sq: "Alphonse Areola,GK,32,79,FRA;Max Kilman,CB,28,80,ENG;Jean-Clair Todibo,CB,25,80,FRA;Konstantinos Mavropanos,CB,28,78,GRE;Aaron Wan-Bissaka,FB,27,79,ENG;El Hadji Malick Diouf,FB,20,74,SEN,83;Tomáš Souček,DM,30,78,CZE;Guido Rodríguez,DM,31,77,ARG;Edson Álvarez,DM,27,78,MEX;Mateus Fernandes,CM,21,76,POR,84;Soungoutou Magassa,CM,21,73,FRA,82;Lucas Paquetá,AM,28,82,BRA;Jarrod Bowen,W,28,82,ENG;Crysencio Summerville,W,24,79,NED;Luis Guilherme,W,19,72,BRA,82;Niclas Füllkrug,ST,32,77,GER;Callum Wilson,ST,33,75,ENG" },
  { id: "cp", name: "Crystal Palace", short: "CRY", c1: "#1b458f", c2: "#c4122e", rep: 68, stad: "Selhurst Park", cap: 25500, pat: "stripes", nat: "England",
    sq: "Dean Henderson,GK,28,81,ENG;Maxence Lacroix,CB,25,80,FRA;Marc Guéhi,CB,25,84,ENG;Chris Richards,CB,25,78,USA;Daniel Muñoz,FB,29,80,COL;Tyrick Mitchell,FB,26,79,ENG;Jefferson Lerma,DM,31,77,COL;Adam Wharton,CM,21,80,ENG,88;Daichi Kamada,CM,29,78,JPN;Will Hughes,CM,30,76,ENG;Justin Devenny,CM,22,74,NIR,82;Ismaïla Sarr,W,27,80,SEN;Yeremy Pino,W,23,78,ESP,84;Jean-Philippe Mateta,ST,28,81,FRA;Eddie Nketiah,ST,26,76,ENG" },
  { id: "ev", name: "Everton", short: "EVE", c1: "#003399", c2: "#ffffff", rep: 64, stad: "Hill Dickinson Stadium", cap: 52800, pat: "solid", nat: "England",
    sq: "Jordan Pickford,GK,31,83,ENG;James Tarkowski,CB,33,80,ENG;Jarrad Branthwaite,CB,23,82,ENG,87;Michael Keane,CB,32,76,ENG;Jake O'Brien,CB,24,77,IRL;Vitaliy Mykolenko,FB,26,77,UKR;Nathan Patterson,FB,24,76,SCO;Idrissa Gueye,DM,36,76,SEN;James Garner,CM,24,79,ENG;Carlos Alcaraz,CM,22,76,ARG;Kiernan Dewsbury-Hall,CM,27,79,ENG;Tim Iroegbunam,CM,22,74,ENG;Tyler Dibling,AM,19,73,ENG,84;Jack Grealish,W,30,80,ENG;Iliman Ndiaye,W,25,80,SEN;Dwight McNeil,W,25,78,ENG;Beto,ST,27,77,GNB;Thierno Barry,ST,22,75,FRA,83" },
  { id: "fm", name: "Real Madrid", short: "RMA", c1: "#f4f4f4", c2: "#1b2a5c", rep: 94, stad: "Santiago Bernabéu", cap: 78000, pat: "solid", nat: "Spain",
    sq: "Thibaut Courtois,GK,33,89,BEL;Dani Carvajal,FB,34,83,ESP;Trent Alexander-Arnold,FB,27,85,ENG;Álvaro Carreras,FB,22,79,ESP,85;Dean Huijsen,CB,20,82,ESP,90;Éder Militão,CB,27,84,BRA;Antonio Rüdiger,CB,32,85,GER;David Alaba,CB,33,80,AUT;Aurélien Tchouaméni,DM,25,84,FRA;Eduardo Camavinga,CM,23,84,FRA;Federico Valverde,CM,27,89,URU;Jude Bellingham,AM,22,91,ENG,94;Arda Güler,AM,20,82,TUR,90;Brahim Díaz,AM,26,82,MAR;Franco Mastantuono,W,18,80,ARG,91;Vinícius Júnior,W,25,91,BRA;Rodrygo,W,24,85,BRA;Kylian Mbappé,ST,26,92,FRA;Endrick,ST,19,78,BRA,90" },
  { id: "fb", name: "FC Barcelona", short: "FCB", c1: "#a50044", c2: "#004d98", rep: 92, stad: "Camp Nou", cap: 70000, pat: "stripes", nat: "Spain",
    sq: "Marc-André ter Stegen,GK,33,86,GER;Joan García,GK,24,80,ESP,86;Jules Koundé,FB,27,86,FRA;Alejandro Balde,FB,21,82,ESP,88;Gerard Martín,FB,23,76,ESP;Pau Cubarsí,CB,18,84,ESP,92;Ronald Araújo,CB,26,84,URU;Iñigo Martínez,CB,34,80,ESP;Marc Casadó,DM,22,80,ESP,86;Frenkie de Jong,CM,28,86,NED;Pedri,CM,22,88,ESP,92;Gavi,CM,21,82,ESP,89;Fermín López,CM,22,82,ESP;Dani Olmo,AM,27,85,ESP;Lamine Yamal,W,18,90,ESP,96;Raphinha,W,29,88,BRA;Marcus Rashford,W,27,82,ENG;Robert Lewandowski,ST,37,85,POL;Ferran Torres,ST,25,81,ESP" },
  { id: "fy", name: "Bayern Munich", short: "BAY", c1: "#dc052d", c2: "#ffffff", rep: 91, stad: "Allianz Arena", cap: 75000, pat: "solid", nat: "Germany",
    sq: "Manuel Neuer,GK,39,83,GER;Dayot Upamecano,CB,26,84,FRA;Jonathan Tah,CB,29,85,GER;Kim Min-jae,CB,29,83,KOR;Alphonso Davies,FB,24,83,CAN;Konrad Laimer,FB,28,82,AUT;Raphaël Guerreiro,FB,31,82,POR;Sacha Boey,FB,25,78,FRA;Joshua Kimmich,DM,30,88,GER;Leon Goretzka,CM,30,83,GER;Aleksandar Pavlović,CM,21,82,GER,89;Jamal Musiala,AM,22,89,GER,94;Michael Olise,W,23,86,FRA;Luis Díaz,W,28,85,COL;Serge Gnabry,W,30,82,GER;Kingsley Coman,W,29,82,FRA;Lennart Karl,W,17,74,GER,88;Harry Kane,ST,32,91,ENG" },
  { id: "fx", name: "Paris Saint-Germain", short: "PSG", c1: "#004170", c2: "#da291c", rep: 89, stad: "Parc des Princes", cap: 48000, pat: "sash", nat: "France",
    sq: "Lucas Chevalier,GK,23,82,FRA;Matvey Safonov,GK,26,80,RUS;Achraf Hakimi,FB,27,87,MAR;Nuno Mendes,FB,23,86,POR;Marquinhos,CB,31,86,BRA;Willian Pacho,CB,24,85,ECU;Lucas Beraldo,CB,22,78,BRA;Vitinha,CM,25,87,POR;João Neves,CM,21,85,POR,90;Fabián Ruiz,CM,29,84,ESP;Warren Zaïre-Emery,CM,19,82,FRA,90;Senny Mayulu,CM,19,76,FRA,86;Lee Kang-in,AM,24,80,KOR;Désiré Doué,W,20,85,FRA,91;Ousmane Dembélé,W,28,89,FRA;Bradley Barcola,W,23,84,FRA;Khvicha Kvaratskhelia,W,24,87,GEO;Gonçalo Ramos,ST,24,80,POR" },
];
const parseSq = (s) => s.split(";").map((x) => { const [name, pos, age, o, nat, pot] = x.trim().split(","); return { name, pos, age: +age, o: +o, nat: NATS[nat] ? NATS[nat][0] : nat, pot: pot ? +pot : undefined }; });
const CLUB_DEFS = REAL.slice(0, 12).map((c) => [c.id, c.name, c.short, c.c1, c.c2, c.rep, "Head coach"]);
const FOREIGN_DEFS = REAL.slice(12).map((c) => [c.id, c.name, c.short, c.c1, c.c2, c.rep, c.nat]);
const REALX = Object.fromEntries(REAL.map((c) => [c.id, c]));
const realAvg = (id) => { const o = parseSq(REALX[id].sq).map((x) => x.o).sort((a, b) => b - a).slice(0, 14); return Math.round(o.reduce((s, x) => s + x, 0) / o.length); };

/* =====================================================================
   Part 2: 3D match view (Three.js)
   ===================================================================== */
const PW = 105, PH = 68;
const slotXZ = (u, v, si) => { const x = -PW / 2 + 4 + u * (PW - 14), z = v * (PH / 2 - 6); return si === 0 ? [x, z] : [-x, -z]; };

function pitchTexture() {
  const c = document.createElement("canvas"); c.width = 1050; c.height = 680; const x = c.getContext("2d");
  for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? "#2f8f4e" : "#287f45"; x.fillRect(i * 75, 0, 75, 680); }
  x.strokeStyle = "rgba(255,255,255,.92)"; x.lineWidth = 4; x.fillStyle = "rgba(255,255,255,.92)";
  x.strokeRect(3, 3, 1044, 674); x.beginPath(); x.moveTo(525, 3); x.lineTo(525, 677); x.stroke();
  x.beginPath(); x.arc(525, 340, 91.5, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(525, 340, 4, 0, Math.PI * 2); x.fill();
  [[0, 1], [1050, -1]].forEach(([ox, d]) => {
    x.strokeRect(d > 0 ? 3 : 1050 - 165, 138, 162, 404); x.strokeRect(d > 0 ? 3 : 1050 - 55, 248, 52, 184);
    x.beginPath(); x.arc(ox + d * 110, 340, 4, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(ox + d * 110, 340, 91.5, d > 0 ? -0.93 : Math.PI - 0.93 + 0.0, d > 0 ? 0.93 : Math.PI + 0.93); x.stroke();
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
function crowdTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#1b2433"; x.fillRect(0, 0, 256, 64);
  const cols = ["#d9534f", "#f0ad4e", "#5bc0de", "#e8e8e8", "#7d8da6", "#9c6ade"];
  for (let i = 0; i < 900; i++) { x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.55; x.fillRect(Math.random() * 256, Math.random() * 64, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function makeGoal(dir) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  [-3.66, 3.66].forEach((z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.44, 8), mat); m.position.set(0, 1.22, z); g.add(m); });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.32, 8), mat); bar.rotation.x = Math.PI / 2; bar.position.set(0, 2.44, 0); g.add(bar);
  const net = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.44, 7.32), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.28 }));
  net.position.set(dir * 1.1, 1.22, 0); g.add(net); g.position.x = dir * (PW / 2); return g;
}
const SKINS = [0xf1c9a5, 0xe0ac81, 0xc68642, 0x8d5524, 0x5c3a21];
const HAIRS = [0x15110f, 0x3b2314, 0x6b4423, 0xc9a24b, 0x8a8a8a];
const MAT = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
const hexc = (n) => "#" + n.toString(16).padStart(6, "0");
const lumi = (n) => ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
const kitTexCache = new WeakMap();
function kitTexture(kit) {
  if (kitTexCache.has(kit)) return kitTexCache.get(kit);
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d");
  x.fillStyle = hexc(kit.c1); x.fillRect(0, 0, 256, 128); x.fillStyle = hexc(kit.c2);
  if (kit.pat === "stripes") { for (let i = 0; i < 9; i++) if (i % 2 === 0) x.fillRect(i * 28 - 14 + 14, 0, 28, 128); }
  else if (kit.pat === "hoops") { for (let i = 0; i < 8; i++) if (i % 2) x.fillRect(0, i * 16, 256, 16); }
  else if (kit.pat === "sash") { x.beginPath(); x.moveTo(70, 0); x.lineTo(118, 0); x.lineTo(190, 128); x.lineTo(142, 128); x.fill(); }
  else if (kit.pat === "half") x.fillRect(128, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); kitTexCache.set(kit, t); return t;
}
function numberTexture(num, name, kit, gk) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 128; const x = c.getContext("2d");
  const base = gk ? kit.c1 : kit.pat === "solid" ? kit.c1 : kit.c1; x.fillStyle = lumi(base) > 150 ? "#14202e" : "#ffffff"; x.textAlign = "center";
  if (kit.pat !== "solid" && !gk) { x.fillStyle = "#ffffff"; x.strokeStyle = "rgba(0,0,0,.7)"; x.lineWidth = 6; x.font = "800 70px sans-serif"; x.strokeText(String(num), 64, 106); x.font = "700 21px sans-serif"; x.strokeText((name || "").toUpperCase().slice(0, 11), 64, 36); }
  x.font = "800 70px sans-serif"; x.fillText(String(num), 64, 106); x.font = "700 21px sans-serif"; x.fillText((name || "").toUpperCase().slice(0, 11), 64, 36);
  return new THREE.CanvasTexture(c);
}
function makePlayerMesh(kit0, gk, num, name) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  let kit = kit0;
  if (gk) { const opts = [0xffd54a, 0x39c46a, 0xff7a29, 0x20242c]; const c1 = opts.reduce((b, o) => (Math.abs(lumi(o) - lumi(kit0.c1)) > Math.abs(lumi(b) - lumi(kit0.c1)) ? o : b), opts[0]); kit = { c1, c2: 0xffffff, pat: "solid" }; }
  const shorts = gk ? 0x20242c : kit.pat !== "solid" || lumi(kit.c1) < 150 ? (lumi(kit.c2) > 150 && kit.pat === "solid" ? kit.c2 : 0xf4f4f4) : 0x1c2230;
  const sockC = gk ? 0x20242c : kit.pat === "stripes" || kit.pat === "hoops" ? kit.c1 : kit.c1;
  const skin = pick(SKINS), hair = pick(HAIRS);
  const tg = new THREE.CylinderGeometry(0.5, 0.42, 1.05, 18); tg.rotateY(Math.PI);
  const torso = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: kitTexture(kit), roughness: 0.8 })); torso.scale.z = 0.56; torso.position.y = 1.62; g.add(torso);
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), new THREE.MeshBasicMaterial({ map: numberTexture(num || 9, name, kit, gk), transparent: true })); decal.position.set(0, 1.64, -0.275); decal.rotation.y = Math.PI; g.add(decal);
  [-1, 1].forEach((d) => { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), MAT(kit.c1)); sp.position.set(d * 0.53, 2.06, 0); g.add(sp); });
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.46, 0.42, 14), MAT(shorts)); sh.scale.z = 0.62; sh.position.y = 1.0; g.add(sh);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 8), MAT(skin)); neck.position.y = 2.2; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 14), MAT(skin)); head.scale.set(0.95, 1.08, 1); head.position.y = 2.5; g.add(head);
  [-1, 1].forEach((d) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), MAT(0x111111)); e.position.set(d * 0.1, 2.54, 0.265); g.add(e); });
  const hs = Math.random(); const hm = MAT(hair);
  if (hs < 0.45) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hm); cap.position.y = 2.54; cap.rotation.x = -0.3; g.add(cap); }
  else if (hs < 0.62) { /* shaved */ }
  else if (hs < 0.82) { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const cl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), hm); cl.position.set(Math.cos(a) * 0.19, 2.72 + (i % 2) * 0.03, Math.sin(a) * 0.19); g.add(cl); } const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), hm); top.position.y = 2.74; g.add(top); }
  else { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hm); cap.position.y = 2.54; cap.rotation.x = -0.3; g.add(cap); const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.14), hm); back.position.set(0, 2.42, -0.27); g.add(back); }
  if (Math.random() < 0.22) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), hm); b.scale.set(1, 0.8, 0.9); b.position.set(0, 2.46, 0.1); g.add(b); }
  const mkLeg = (x) => {
    const hip = new THREE.Group(); hip.position.set(x, 0.92, 0);
    const th = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.34, 8), MAT(skin)); th.position.y = -0.3; hip.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.4, 8), MAT(sockC)); sock.position.y = -0.2; knee.add(sock);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.4), MAT(0x0f0f12)); boot.position.set(0, -0.44, 0.07); knee.add(boot);
    g.add(hip); return { hip, knee };
  };
  const mkArm = (x) => {
    const sh = new THREE.Group(); sh.position.set(x, 2.04, 0);
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.26, 8), MAT(kit.c1)); sl.position.y = -0.14; sh.add(sl);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.2, 8), MAT(skin)); up.position.y = -0.34; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.46; sh.add(el);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.34, 8), MAT(skin)); fa.position.y = -0.17; el.add(fa);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(gk ? 0.12 : 0.085, 8, 8), MAT(gk ? 0xffffff : skin)); hd.position.y = -0.37; el.add(hd);
    g.add(sh); return { sh, el };
  };
  const L = mkLeg(-0.21), R = mkLeg(0.21), AL = mkArm(-0.6), AR = mkArm(0.6);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.8, 14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.04; root.add(blob);
  root.userData = { g, legL: L.hip, legR: R.hip, kneeL: L.knee, kneeR: R.knee, armL: AL.sh, armR: AR.sh, elL: AL.el, elR: AR.el };
  root.scale.setScalar(1.35); return root;
}

function createStage(el, P, snap, colors) {
  const W = el.clientWidth || 320, H = el.clientHeight || 240;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(W, H);
  renderer.domElement.style.display = "block"; el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e2418); scene.fog = new THREE.Fog(0x0e2418, 130, 280);
  const cam = new THREE.PerspectiveCamera(42, W / H, 0.5, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2d4a35, 0.95));
  const dl = new THREE.DirectionalLight(0xffffff, 0.7); dl.position.set(30, 60, 20); scene.add(dl);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: pitchTexture() })); pitch.rotation.x = -Math.PI / 2; scene.add(pitch);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PW + 30, PH + 30), new THREE.MeshStandardMaterial({ color: 0x1d5a35 })); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.05; scene.add(apron);
  const ct = crowdTexture(); const standMat = new THREE.MeshStandardMaterial({ map: ct });
  [[0, -(PH / 2 + 10), PW + 30, 0.0], [0, PH / 2 + 10, PW + 30, 0.0]].forEach(([x, z, w]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 9, 7), standMat); m.position.set(x, 4.5, z); scene.add(m); });
  [-1, 1].forEach((d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(7, 9, PH + 20), standMat); m.position.set(d * (PW / 2 + 12), 4.5, 0); scene.add(m); });
  scene.add(makeGoal(1)); scene.add(makeGoal(-1));

  const teams = [0, 1].map((si) => snap[si].map((s, i) => {
    const [bx, bz] = slotXZ(s.u, s.v, si); const mesh = makePlayerMesh(colors[si], s.role === "GK", s.num, s.nm); mesh.position.set(bx, 0, bz); scene.add(mesh);
    return { mesh, pid: s.pid, role: s.role, u: s.u, bx, bz, x: bx, z: bz, ph: Math.random() * 6.28, jump: 0 };
  }));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), new THREE.MeshStandardMaterial({ color: 0xffffff })); scene.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; scene.add(shadow);
  const bs = { x: 0, y: 0.55, z: 0 };
  let poss = 0, possT = 2, carrier = null, carrierT = 0, act = null, cel = null, hold = 0, replayUntil = 0, time = 0;
  const camPos = new THREE.Vector3(0, 30, 58), camLook = new THREE.Vector3(0, 0, 0);

  const startAction = (ev, slow) => {
    const si = ev.side === "h" ? 0 : 1, dir = si === 0 ? 1 : -1, team = teams[si];
    const sh = team.find((p) => p.pid === ev.p) || team[team.length - 1 - rnd(0, 2)];
    const asst = ev.p2 ? team.find((p) => p.pid === ev.p2) : null;
    const sgn = Math.random() < 0.5 ? -1 : 1;
    let pts, sx, sz;
    if (ev.sp === "pen") { sx = dir * 41.5; sz = 0; pts = [[sx, sz]]; }
    else if (ev.sp === "corner") { sx = dir * rf(44, 48); sz = rf(-5, 5); pts = [[dir * 51.5, sgn * 33], [sx, sz]]; }
    else if (ev.sp === "fk") { sx = dir * rf(30, 34); sz = rf(-9, 9); pts = [[sx, sz]]; }
    else { sx = dir * rf(35, 44); sz = rf(-9, 9); pts = [[dir * rf(2, 14), rf(-14, 14)], [dir * rf(26, 34), sgn * rf(14, 24)], [sx, sz]]; }
    const gz = rf(-3.2, 3.2); let end;
    if (ev.type === "goal") end = [dir * (PW / 2 + 1.6), 1.1, gz];
    else if (ev.type === "save") end = [dir * (PW / 2 - 2), 1.1, gz * 0.5];
    else if (ev.type === "post") end = [dir * (PW / 2), 1.3, sgn * 3.66];
    else if (ev.type === "block") end = [sx + dir * 2.5, 0.5, sz + rf(-3, 3)];
    else end = [dir * (PW / 2 + 5), rf(2.5, 5), sgn * rf(5, 11)];
    const segs = []; let prev = [pts[0][0], 0.55, pts[0][1]];
    for (let i = 1; i < pts.length; i++) { const to = [pts[i][0], 0.55, pts[i][1]]; segs.push({ from: prev, to, dur: 0.7, h: 1.6 }); prev = to; }
    segs.push({ from: prev, to: end, dur: ev.type === "block" ? 0.25 : 0.45, h: ev.type === "goal" ? 0.8 : 1.5 });
    act = { segs, t: 0, ev, si, dir, sh, asst, sx, sz, slow, mid: pts.length > 1 ? pts[pts.length - 2] : null, done: false };
    cel = null; hold = 0;
    if (slow) { replayUntil = time + 8; }
  };

  const camFor = (mode, dt) => {
    const dir = poss === 0 ? 1 : -1; let d, l;
    if (time < replayUntil && act) { const dd = act.dir; d = new THREE.Vector3(dd * 30, 6, 26); l = new THREE.Vector3(dd * 41, 1.5, 0); }
    else if (mode === "tactical") { d = new THREE.Vector3(bs.x * 0.4, 92, 8); l = new THREE.Vector3(bs.x * 0.4, 0, 0); }
    else if (mode === "behind") { d = new THREE.Vector3(dir * 70, 22, bs.z * 0.4); l = new THREE.Vector3(bs.x * 0.85, 0, bs.z * 0.5); }
    else if (mode === "chase") { d = new THREE.Vector3(bs.x - dir * 20, 11, bs.z + 16); l = new THREE.Vector3(bs.x + dir * 8, 0, bs.z); }
    else { d = new THREE.Vector3(bs.x * 0.5, 30, 58); l = new THREE.Vector3(bs.x * 0.7, 0, 0); }
    const k = 1 - Math.exp(-dt * 2.6); camPos.lerp(d, k); camLook.lerp(l, k); cam.position.copy(camPos); cam.lookAt(camLook);
  };

  let raf = 0, last = performance.now();
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    const pr = P.current;
    possT -= dt; if (possT <= 0 && !act && !cel) { poss = Math.random() < pr.possH ? 0 : 1; possT = rf(2.5, 5); carrier = null; }
    // ball logic
    if (act) {
      act.t += dt * (act.slow ? 0.45 : 1); let acc = act.t, seg = null;
      for (const s of act.segs) { if (acc <= s.dur) { seg = s; break; } acc -= s.dur; }
      if (!seg) {
        const e = act.segs[act.segs.length - 1]; bs.x = e.to[0]; bs.y = e.to[1]; bs.z = e.to[2];
        if (!act.done) { act.done = true; hold = 0; if (act.ev.type === "goal") cel = { si: act.si, dir: act.dir, sh: act.sh, t: 0, cz: (Math.random() < 0.5 ? -1 : 1) * 31 }; }
        hold += dt;
        const wait = act.ev.type === "goal" ? 3.2 : 1.1;
        if (hold > wait) { poss = 1 - act.si; act = null; cel = null; possT = rf(2.5, 5); carrier = null; }
      } else {
        const u = clamp(acc / seg.dur, 0, 1); bs.x = seg.from[0] + (seg.to[0] - seg.from[0]) * u; bs.z = seg.from[2] + (seg.to[2] - seg.from[2]) * u;
        bs.y = seg.from[1] + (seg.to[1] - seg.from[1]) * u + Math.sin(Math.PI * u) * seg.h;
      }
    }
    if (!act) {
      carrierT -= dt;
      const team = teams[poss];
      if (!carrier || carrierT <= 0) { const cand = team.filter((p) => p.role !== "GK"); carrier = pick(cand); carrierT = rf(0.9, 1.6); }
      const tx = carrier.x + (poss === 0 ? 0.8 : -0.8), tz = carrier.z; const dx = tx - bs.x, dz = tz - bs.z, d = Math.hypot(dx, dz) || 1;
      const sp = Math.min(d, 24 * dt); bs.x += (dx / d) * sp; bs.z += (dz / d) * sp; bs.y = 0.55 + (d > 3 ? Math.sin(time * 12) * 0.25 + 0.3 : 0);
    }
    ball.position.set(bs.x, bs.y, bs.z); shadow.position.set(bs.x, 0.03, bs.z); shadow.scale.setScalar(1 + bs.y * 0.15);
    ball.rotation.x += dt * 8;
    // players
    if (cel) cel.t += dt;
    teams.forEach((team, si) => {
      const dir = si === 0 ? 1 : -1;
      team.forEach((p) => {
        let tx = p.bx * 0.78 + bs.x * 0.26 + dir * (poss === si ? 3 : -2), tz = p.bz * 0.85 + bs.z * 0.18;
        if (p.role === "GK") { tx = p.bx; tz = clamp(bs.z * 0.12, -4, 4); if (act && act.si !== si) tz = clamp(act.segs[act.segs.length - 1].to[2] * 0.9, -3.4, 3.4); }
        tx += Math.sin(time * 0.8 + p.ph) * 1.3; tz += Math.cos(time * 0.7 + p.ph) * 1.3;
        let speed = 6.5;
        if (act && act.si === si) {
          if (p === act.sh) { tx = act.sx - dir * 0.6; tz = act.sz; speed = 9; }
          else if (p === act.asst && act.mid) { tx = act.mid[0]; tz = act.mid[1]; speed = 9; }
          else if (p.u > 0.6) { tx = clamp(p.bx + dir * 8, -44, 44); tz = p.bz * 0.7; }
        }
        if (cel) {
          if (cel.si === si) {
            if (p === cel.sh) { tx = cel.dir * 45; tz = cel.cz; speed = 8.5; }
            else { const dxx = cel.sh.x - p.x, dzz = cel.sh.z - p.z; if (Math.hypot(dxx, dzz) < 38 && p.role !== "GK") { tx = cel.sh.x + (p.ph - 3) * 0.6; tz = cel.sh.z + Math.sin(p.ph * 3) * 3; speed = 7.5; } }
          } else { tx = p.x; tz = p.z; speed = 0.5; }
        }
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d > 0.05) { const sp = Math.min(d, speed * dt); p.x += (dx / d) * sp; p.z += (dz / d) * sp; }
        let y = Math.abs(Math.sin(time * 9 + p.ph)) * 0.14 * Math.min(1, d);
        if (cel && cel.si === si && (p === cel.sh) && Math.hypot(cel.dir * 45 - p.x, cel.cz - p.z) < 2) y += Math.abs(Math.sin(time * 6)) * 1.1;
        if (cel && cel.si === si && p !== cel.sh && cel.t > 1.2) y += Math.abs(Math.sin(time * 7 + p.ph)) * 0.5;
        p.mesh.userData.g.position.y = y; p.mesh.position.set(p.x, 0, p.z);
        if (d > 0.3) { let da = Math.atan2(dx, dz) - p.mesh.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); p.mesh.rotation.y += da * Math.min(1, dt * 9); }
        const U = p.mesh.userData; p.run = (p.run || 0) + ((d > 0.3 ? 1 : 0) - (p.run || 0)) * Math.min(1, dt * 8);
        const sw = Math.sin(time * 11 + p.ph) * 0.85 * p.run;
        U.legL.rotation.x = sw; U.legR.rotation.x = -sw;
        U.kneeL.rotation.x = Math.max(0, sw) * 1.2 * p.run; U.kneeR.rotation.x = Math.max(0, -sw) * 1.2 * p.run;
        const up = cel && cel.si === si && (p === cel.sh || cel.t > 1.2);
        if (up) { U.armL.rotation.z = -2.7; U.armR.rotation.z = 2.7; U.armL.rotation.x = 0; U.armR.rotation.x = 0; U.elL.rotation.x = 0; U.elR.rotation.x = 0; }
        else { U.armL.rotation.z = -0.08; U.armR.rotation.z = 0.08; U.armL.rotation.x = -sw * 0.8; U.armR.rotation.x = sw * 0.8; U.elL.rotation.x = -0.5 * p.run - 0.1; U.elR.rotation.x = -0.5 * p.run - 0.1; }
        U.g.rotation.x = 0.1 * p.run;
      });
    });
    camFor(pr.cam, dt);
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
  }) : null;
  if (ro) ro.observe(el);
  return {
    event(ev) { if (["goal", "save", "miss", "post", "block"].includes(ev.type)) startAction(ev, false); },
    replay(ev) { startAction(ev, true); },
    dispose() {
      cancelAnimationFrame(raf); if (ro) ro.disconnect(); renderer.dispose();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
}

function Match3D({ snap, colors, cam, possH, last, replay }) {
  const el = useRef(null), stage = useRef(null), P = useRef({}); const [err, setErr] = useState(false);
  P.current = { cam, possH };
  useEffect(() => {
    try { stage.current = createStage(el.current, P, snap, colors); } catch (e) { setErr(true); }
    return () => { if (stage.current) stage.current.dispose(); stage.current = null; };
  }, []);
  useEffect(() => { if (last && stage.current) stage.current.event(last); }, [last && last.id]);
  useEffect(() => { if (replay && stage.current) stage.current.replay(replay.ev); }, [replay && replay.k]);
  if (err) return <div className="m3d-err">3D view needs WebGL, which this browser has turned off. Commentary and stats still work.</div>;
  return <div ref={el} style={{ width: "100%", height: "100%" }} />;
}

/* =====================================================================
   Part 3: UI — styles, primitives, start screen, shell, home
   ===================================================================== */
const Ctx = React.createContext(null);
const useG = () => useContext(Ctx);

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600;700&display=swap');
.tl{--ink:#14202e;--mut:#5f6f7f;--bg:#e6ecef;--card:#fff;--line:#d3dce2;--turf:#1b7f4b;--turf2:#12603a;--lamp:#f6c342;--red:#d64045;--blue:#2f6fd6;font-family:'Instrument Sans',system-ui,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;font-size:14px;line-height:1.35;-webkit-tap-highlight-color:transparent;font-variant-numeric:tabular-nums}
.tl *{box-sizing:border-box}
.tl h1,.tl h2,.tl h3,.tl .disp{font-family:'Bricolage Grotesque','Instrument Sans',system-ui,sans-serif;letter-spacing:-.015em;margin:0}
.tl button{font:inherit;cursor:pointer;border:0;color:inherit;background:none;padding:0}
.tl button:focus-visible,.tl select:focus-visible,.tl input:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.tl select,.tl input{font:inherit;color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px 10px;max-width:100%}
.tl .mut{color:var(--mut)} .tl .sm{font-size:12px} .tl .xs{font-size:11px} .tl .b{font-weight:700}
.row{display:flex;align-items:center;gap:8px} .col{display:flex;flex-direction:column;gap:6px} .between{justify-content:space-between} .grow{flex:1;min-width:0} .wrap{flex-wrap:wrap}
.card{background:var(--card);border-radius:14px;padding:12px;margin-bottom:10px;border:1px solid var(--line)}
.card h3{font-size:16px;margin-bottom:8px}
.hero{border-radius:18px;padding:14px;color:#fff;margin-bottom:10px;background:repeating-linear-gradient(90deg,#1b7f4b 0 36px,#177340 36px 72px);position:relative;overflow:hidden}
.hero h2{font-size:24px;line-height:1.1;font-weight:800}
.hero .mut{color:rgba(255,255,255,.78)}
.pitchline{position:absolute;right:-40px;top:-40px;width:140px;height:140px;border:3px solid rgba(255,255,255,.28);border-radius:50%;pointer-events:none}
.crest{display:inline-grid;place-items:center;border-radius:50%;font-weight:800;flex:none;border:2px solid rgba(255,255,255,.7);font-family:'Bricolage Grotesque',system-ui,sans-serif}
.btn{padding:10px 14px;border-radius:10px;font-weight:700;background:var(--turf);color:#fff;text-align:center}
.btn.sec{background:#e9eff2;color:var(--ink);border:1px solid var(--line)} .btn.lamp{background:var(--lamp);color:#241c00} .btn.red{background:var(--red);color:#fff}
.btn.sm{padding:6px 10px;font-size:12px;border-radius:8px} .btn[disabled]{opacity:.45;cursor:not-allowed}
.btn.full{width:100%}
.seg{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:8px;scrollbar-width:none}
.seg button{padding:7px 12px;border-radius:999px;background:#fff;border:1px solid var(--line);white-space:nowrap;font-weight:600;font-size:13px}
.seg button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.bar{height:7px;border-radius:99px;background:#e3e9ed;overflow:hidden} .bar i{display:block;height:100%;border-radius:99px}
.ovr{display:inline-grid;place-items:center;min-width:30px;height:24px;border-radius:7px;color:#fff;font-weight:800;font-size:13px;padding:0 4px}
.pos{display:inline-block;min-width:30px;text-align:center;border-radius:6px;font-size:11px;font-weight:700;padding:2px 4px;background:#e9eff2;color:var(--mut)}
.plist .pr{display:flex;align-items:center;gap:8px;padding:9px 4px;border-bottom:1px solid #edf1f4;width:100%;text-align:left}
.plist .pr:last-child{border-bottom:0}
.pill{display:inline-block;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;background:#e9eff2}
.pill.g{background:#d9f0e2;color:#0f5d34}.pill.r{background:#fadcdd;color:#8f1d22}.pill.y{background:#fcefc2;color:#6d5300}.pill.b{background:#dbe7fb;color:#1c448f}
.nav{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--line);display:grid;grid-template-columns:repeat(6,1fr);z-index:20;padding-bottom:env(safe-area-inset-bottom)}
.nav button{padding:7px 0 6px;font-size:10.5px;font-weight:600;color:var(--mut);display:flex;flex-direction:column;align-items:center;gap:1px}
.nav button span{font-size:19px;line-height:1.1} .nav button.on{color:var(--turf2)} .nav button.on span{transform:translateY(-1px)}
.top{position:sticky;top:0;z-index:15;background:var(--ink);color:#fff;padding:8px 12px;display:flex;align-items:center;gap:10px}
.top .mut{color:#9fb0c0}
.main{padding:12px 12px 90px;max-width:720px;margin:0 auto}
.sheet-bg{position:fixed;inset:0;background:rgba(10,18,28,.55);z-index:40;display:flex;align-items:flex-end;justify-content:center}
.sheet{background:var(--bg);width:100%;max-width:720px;max-height:92vh;border-radius:18px 18px 0 0;display:flex;flex-direction:column;animation:up .18s ease-out}
@keyframes up{from{transform:translateY(24px);opacity:.4}to{transform:none;opacity:1}}
.sheet-h{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 6px;font-size:17px}
.sheet-h .x{width:30px;height:30px;border-radius:50%;background:#fff;border:1px solid var(--line)}
.sheet-b{padding:6px 12px 18px;overflow:auto}
.full-ov{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto}
.stepper{display:flex;align-items:center;gap:6px}.stepper button{width:34px;height:34px;border-radius:9px;background:#fff;border:1px solid var(--line);font-weight:800;font-size:16px}
.stepper b{min-width:76px;text-align:center}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:3px}
.tbl{width:100%;border-collapse:collapse;font-size:13px}.tbl th{font-size:11px;color:var(--mut);font-weight:600;text-align:right;padding:4px}.tbl td{padding:7px 4px;text-align:right;border-top:1px solid #edf1f4}
.tbl th:nth-child(2),.tbl td:nth-child(2){text-align:left}.tbl th:first-child,.tbl td:first-child{text-align:center;width:22px}
.tbl tr.me td{background:#fff6d6}
.comm{display:flex;gap:8px;padding:7px 0;border-bottom:1px solid #edf1f4}.comm .mn{min-width:38px;font-weight:700;color:var(--mut);font-size:12px}
.comm.goal{background:#d9f0e2;margin:0 -8px;padding:8px;border-radius:8px;font-weight:700}.comm.red-c{color:var(--red);font-weight:600}
.m3d{height:240px;border-radius:14px;overflow:hidden;background:#0e2418;position:relative}
.m3d-err{color:#cfe;padding:20px;font-size:13px}
.score{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--ink);color:#fff;border-radius:14px;padding:10px 12px;margin-bottom:8px}
.score .big{font-family:'Bricolage Grotesque',system-ui,sans-serif;font-size:30px;font-weight:800;letter-spacing:.02em}
.statrow{display:grid;grid-template-columns:34px 1fr 34px;gap:8px;align-items:center;font-size:12px;margin:6px 0}
.split{display:flex;height:7px;border-radius:99px;overflow:hidden;background:#e3e9ed}.split i{display:block;height:100%}
.tabnum{font-variant-numeric:tabular-nums}
.toast{position:fixed;left:50%;bottom:78px;transform:translateX(-50%);background:var(--ink);color:#fff;padding:10px 14px;border-radius:10px;z-index:80;max-width:90vw;font-weight:600;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.warn{background:#fff3cd;border:1px solid #f1d98a;border-radius:10px;padding:8px 10px;font-size:13px}
.err{background:#fbe0e1;border:1px solid #efb2b4;border-radius:10px;padding:8px 10px;font-size:13px}
.ok{background:#d9f0e2;border:1px solid #a8d9bb;border-radius:10px;padding:8px 10px;font-size:13px}
.slotc{cursor:pointer}
.start{max-width:560px;margin:0 auto;padding:14px}
.clubopt{display:flex;gap:10px;align-items:center;width:100%;text-align:left;background:#fff;border:2px solid var(--line);border-radius:14px;padding:10px;margin-bottom:8px}
.clubopt.on{border-color:var(--turf);background:#eef8f2}
.swatch{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px var(--line)}.swatch.on{box-shadow:0 0 0 3px var(--ink)}
@media (prefers-reduced-motion:reduce){.sheet{animation:none}}
`;

const ovrColor = (v) => (v >= 80 ? "#0f6b3d" : v >= 70 ? "#2e9b5f" : v >= 60 ? "#b8921c" : v >= 50 ? "#c9772e" : "#a8504e");
const moraleInfo = (m) => (m >= 80 ? ["Superb", "😄"] : m >= 60 ? ["Good", "🙂"] : m >= 40 ? ["Okay", "😐"] : m >= 20 ? ["Poor", "😟"] : ["Unhappy", "😡"]);
const OvrChip = ({ v }) => <span className="ovr" style={{ background: ovrColor(v) }}>{v}</span>;
let _crestN = 0;
const Crest = ({ c, size = 28 }) => {
  const id = useMemo(() => "cr" + ++_crestN, []); const p = c.pat || "solid"; const c1 = c.color, c2 = c.color2 || "#fff";
  const txt = p === "solid" ? c2 : "#ffffff";
  return (
    <svg width={size} height={Math.round(size * 1.12)} viewBox="0 0 40 45" style={{ flex: "none", display: "inline-block", verticalAlign: "middle" }} role="img" aria-label={c.name ? c.name + " crest" : "crest"}>
      <defs><clipPath id={id}><path d="M3 3 H37 V23 C37 33 29 40 20 43 C11 40 3 33 3 23 Z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="45" fill={c1} />
        {p === "stripes" && [0, 1, 2, 3, 4].map((i) => <rect key={i} x={3 + i * 7 + 3.5} y="0" width="3.5" height="45" fill={c2} />)}
        {p === "hoops" && [0, 1, 2, 3].map((i) => <rect key={i} x="0" y={6 + i * 10} width="40" height="5" fill={c2} />)}
        {p === "sash" && <polygon points="3,8 11,3 37,36 29,42" fill={c2} />}
        {p === "half" && <rect x="20" y="0" width="20" height="45" fill={c2} />}
        <rect x="3" y="3" width="34" height="6" fill="rgba(255,255,255,.18)" />
      </g>
      <path d="M3 3 H37 V23 C37 33 29 40 20 43 C11 40 3 33 3 23 Z" fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="1.6" />
      <text x="20" y="27" textAnchor="middle" fontSize={c.short.length > 3 ? 8 : 10.5} fontWeight="800" fill={txt} stroke={p === "solid" ? "none" : "rgba(0,0,0,.65)"} strokeWidth="1.6" paintOrder="stroke" style={{ fontFamily: "'Bricolage Grotesque',system-ui,sans-serif" }}>{c.short}</text>
    </svg>
  );
};
const Card = ({ children, style, className = "" }) => <div className={"card " + className} style={style}>{children}</div>;
const Btn = ({ children, onClick, kind = "", disabled, sm, full, style }) => <button className={`btn ${kind} ${sm ? "sm" : ""} ${full ? "full" : ""}`} onClick={onClick} disabled={disabled} style={style}>{children}</button>;
const Seg = ({ opts, val, set }) => <div className="seg" role="tablist">{opts.map(([v, l]) => <button key={v} role="tab" aria-selected={val === v} className={val === v ? "on" : ""} onClick={() => set(v)}>{l}</button>)}</div>;
const Bar = ({ v, max = 100, color = "var(--turf)" }) => <div className="bar"><i style={{ width: `${clamp((v / max) * 100, 0, 100)}%`, background: color }} /></div>;
const Sheet = ({ title, onClose, children }) => <div className="sheet-bg" onClick={onClose}><div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}><div className="sheet-h"><b className="disp">{title}</b><button className="x" aria-label="Close" onClick={onClose}>✕</button></div><div className="sheet-b">{children}</div></div></div>;
const Stepper = ({ value, onChange, step, min = 0, max = 1e9, fmt = money }) => <div className="stepper"><button aria-label="Decrease" onClick={() => onChange(clamp(value - step, min, max))}>−</button><b>{fmt(value)}</b><button aria-label="Increase" onClick={() => onChange(clamp(value + step, min, max))}>+</button></div>;
const Stars = ({ pot, known = true }) => known ? <span title={`Potential ${pot}`} style={{ color: "#c9a227", letterSpacing: 1 }}>{"★".repeat(Math.floor(stars(pot)))}{stars(pot) % 1 ? "½" : ""}<span style={{ color: "#cfd8de" }}>{"★".repeat(5 - Math.ceil(stars(pot)))}</span></span> : <span className="mut" title="Potential unknown. Assign a scout.">★ ?</span>;
const FormDots = ({ f = [] }) => <span>{f.map((x, i) => <span key={i} className="dot" style={{ background: x === "W" ? "var(--turf)" : x === "D" ? "#b8921c" : "var(--red)" }} />)}</span>;
const flag = (n) => (COUNTRIES[n] ? COUNTRIES[n].flag : FLAGS[n] || "");
const ord = (n) => n + (["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]);
const posOrder = { GK: 0, CB: 1, FB: 2, DM: 3, CM: 4, AM: 5, W: 6, ST: 7 };
const light = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11); };
const kitColors = (g, ids) => {
  const A = g.clubs[ids[0]], B = g.clubs[ids[1]]; const ci = (h) => parseInt(h.slice(1), 16), hx = (n) => "#" + n.toString(16).padStart(6, "0");
  const home = { c1: ci(A.color), c2: ci(A.color2 || "#ffffff"), pat: A.pat || "solid" };
  let away = { c1: ci(B.color), c2: ci(B.color2 || "#ffffff"), pat: B.pat || "solid" };
  if (Math.abs(light(A.color) - light(B.color)) < 50) away = { c1: ci(B.color2 || "#ffffff"), c2: ci(B.color), pat: "solid" };
  if (Math.abs(light(A.color) - light(hx(away.c1))) < 50) away = { c1: light(A.color) > 128 ? 0x20242c : 0xf2f2f2, c2: ci(B.color), pat: "solid" };
  return [home, away];
};

async function saveGame(g) {
  try { const s = { ...g, live: null }; await window.storage.set("tl-save", JSON.stringify(s)); return true; } catch (e) { return false; }
}
async function loadGame() {
  try { const r = await window.storage.get("tl-save"); return r && r.value ? JSON.parse(r.value) : null; } catch (e) { return null; }
}
const weekKey = () => { const d = new Date(); const y = d.getUTCFullYear(); const w = Math.ceil(((d - new Date(Date.UTC(y, 0, 1))) / 864e5 + new Date(Date.UTC(y, 0, 1)).getUTCDay() + 1) / 7); return `${y}-w${w}`; };

/* ------------------------------ start screen ------------------------------ */
const CREATE_COLORS = ["#2f6fd6", "#c8102e", "#1f9d55", "#f28c28", "#7b2cbf", "#0aa5a5", "#e6c200", "#2b2f3a"];
function StartScreen({ onStart, hasSave, onLoad }) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState("pick");
  const [pickId, setPickId] = useState(null);
  const [cn, setCn] = useState("Riverside Town"), [cs, setCs] = useState("RVT"), [cc, setCc] = useState(CREATE_COLORS[0]);
  const expText = (i) => (i < 1 ? "Win the league" : i < 4 ? "Finish in the top four" : i < 8 ? "Finish in the top half" : "Avoid the bottom three");
  const ready = mode === "pick" ? !!pickId : cn.trim().length > 2 && cs.trim().length >= 2;
  return (
    <div className="start">
      <div className="hero" style={{ padding: 18 }}>
        <div className="pitchline" />
        <h1 className="disp" style={{ fontSize: 34, fontWeight: 800 }}>Touchline</h1>
        <p style={{ margin: "6px 0 0", maxWidth: 380 }} className="mut">Pick a club, shape the squad, and chase the league, the cup and the Continental Cup.</p>
      </div>
      {hasSave && <Card><div className="row between"><div><b>Saved career found</b><div className="sm mut">Pick up where you left off.</div></div><Btn onClick={onLoad}>Continue</Btn></div></Card>}
      <Card>
        <label className="sm b" htmlFor="mgr">Your name</label>
        <input id="mgr" style={{ width: "100%", marginTop: 4 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam Rivera" maxLength={24} />
      </Card>
      <Seg opts={[["pick", "Choose a club"], ["create", "Create your own"]]} val={mode} set={setMode} />
      {mode === "pick" ? (
        <div>
          {CLUB_DEFS.map(([id, n, s, c1, c2, rep], i) => (
            <button key={id} className={"clubopt" + (pickId === id ? " on" : "")} onClick={() => setPickId(id)}>
              <Crest c={{ color: c1, color2: c2, short: s, pat: REALX[id].pat }} size={42} />
              <div className="grow">
                <div className="b">{n}</div>
                <div className="sm mut">Squad ≈ {realAvg(id)} · {REALX[id].cap.toLocaleString()} seats · {money(balFor(rep))}</div>
                <div className="xs" style={{ color: "var(--turf2)", fontWeight: 600 }}>Board expects: {expText(i)}</div>
              </div>
              <div style={{ width: 54 }}><div className="xs mut">Rep {rep}</div><Bar v={rep} /></div>
            </button>
          ))}
        </div>
      ) : (
        <Card>
          <div className="col" style={{ gap: 10 }}>
            <div><label className="sm b" htmlFor="cn">Club name</label><input id="cn" style={{ width: "100%", marginTop: 4 }} value={cn} onChange={(e) => setCn(e.target.value)} maxLength={26} /></div>
            <div><label className="sm b" htmlFor="cs">Short name (2–3 letters)</label><input id="cs" style={{ width: 90, marginTop: 4, textTransform: "uppercase" }} value={cs} onChange={(e) => setCs(e.target.value.toUpperCase().slice(0, 3))} /></div>
            <div><div className="sm b">Club colour</div><div className="row wrap" style={{ marginTop: 6 }}>{CREATE_COLORS.map((c) => <button key={c} aria-label={"Colour " + c} className={"swatch" + (cc === c ? " on" : "")} style={{ background: c }} onClick={() => setCc(c)} />)}</div></div>
            <div className="row"><Crest c={{ color: cc, color2: "#fff", short: cs || "NEW" }} size={46} /><div className="sm mut">A newly formed club takes Everton's place in the league: small stadium, modest budget, and the squad of a lower-table side.</div></div>
          </div>
        </Card>
      )}
      <Btn full disabled={!ready} onClick={() => onStart({ manager: name.trim() || "The Gaffer", clubId: pickId, custom: mode === "create" ? { name: cn.trim(), short: (cs || "NEW").trim(), color: cc } : null })}>Start career</Btn>
    </div>
  );
}

/* ------------------------------ schedule ------------------------------ */
function userSchedule(g) {
  const out = [];
  g.cal.forEach((e, d) => {
    let opp = null, home = true, label = "", future = null;
    if (e.k === "L") { const f = g.lg.fx[e.n - 1].find(([h, a]) => h === g.userId || a === g.userId); home = f[0] === g.userId; opp = home ? f[1] : f[0]; label = `League MD${e.n}`; }
    else if (e.k === "C") { label = `Cup · ${CUP_NAMES[e.n - 1]}`; const r = g.cup.rounds[e.n - 1]; if (r) { const t = r.ties.find((t) => t.h === g.userId || t.a === g.userId); if (t) { home = t.h === g.userId; opp = home ? t.a : t.h; } else if (!(r.byes || []).includes(g.userId)) return; else future = "Bye"; } else future = "TBD"; }
    else if (e.k === "EG") { if (!inEurope(g)) return; label = `Continental · Group MD${e.n}`; const f = g.eu.gfx[e.n - 1].find(([h, a]) => h === g.userId || a === g.userId); home = f[0] === g.userId; opp = home ? f[1] : f[0]; }
    else { if (!inEurope(g)) return; label = e.k === "ES" ? "Continental · Semi-final" : "Continental · Final"; future = "TBD"; if (g.day > d) { const arr = e.k === "ES" ? g.eu.ko.sf : g.eu.ko.f; const t = arr && arr.find((t) => t.h === g.userId || t.a === g.userId); if (t) { home = t.h === g.userId; opp = home ? t.a : t.h; future = null; } else return; } else if (g.day === d) { const t = g.today.find((f) => f.h === g.userId || f.a === g.userId); if (t) { home = t.h === g.userId; opp = home ? t.a : t.h; future = null; } else return; } }
    const res = g.results.find((r) => r.d === d && r.s === g.season && (r.h === g.userId || r.a === g.userId));
    if (!opp && !future && !res) return;
    out.push({ d, label, opp, home, res, future, now: d === g.day });
  });
  return out;
}

/* ------------------------------ HOME ------------------------------ */
function Home() {
  const { g, go, setOv, mut } = useG();
  const me = g.clubs[g.userId]; const order = sortTab(g.lg.tab, g.clubIds); const pos = order.indexOf(g.userId) + 1; const row = g.lg.tab[g.userId];
  const uf = userFixture(g); const home = uf && uf.h === g.userId; const opp = uf ? g.clubs[home ? uf.a : uf.h] : null;
  const sq = firstTeam(g, g.userId); const hurt = sq.filter((p) => p.inj > 0), banned = sq.filter((p) => p.susp > 0);
  const avgMorale = Math.round(sq.reduce((s, p) => s + p.morale, 0) / Math.max(1, sq.length));
  const expiring = sq.filter((p) => p.contract <= 1 && !p.loan);
  const sched = userSchedule(g).filter((s) => s.d >= g.day).slice(0, 4);
  const xi = validateXI(g, me); const xiBad = (me.tac.xi || []).some((id, i) => id !== xi[i]);
  return (
    <>
      <div className="hero">
        <div className="pitchline" />
        <div className="row" style={{ marginBottom: 10 }}>
          <Crest c={me} size={40} />
          <div className="grow"><div className="sm mut">{compLabel(g)} · Season {g.season}</div><div className="b">{me.name}</div></div>
          <div style={{ textAlign: "right" }}><div className="disp" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{ord(pos)}</div><div className="xs mut">{row.pts} pts</div></div>
        </div>
        {uf ? <h2>{home ? "Home to " : "Away at "}{opp.name}</h2> : <h2>No match this week</h2>}
        <div className="sm mut" style={{ margin: "4px 0 10px" }}>{uf ? `Their squad ≈ ${teamRating(g, opp.id)} · yours ≈ ${teamRating(g, g.userId)}` : "Rest the squad, scout, and plan ahead."}</div>
        <div className="row"><Btn kind="lamp" onClick={() => (uf ? setOv("matchday") : mut((n) => advanceDay(n, null)))}>{uf ? "Go to matchday" : "Advance a week"}</Btn><span className="sm">Form <FormDots f={row.f} /></span></div>
      </div>
      {(xiBad || hurt.length > 0 || g.offers.length > 0 || expiring.length > 0) && (
        <Card>
          <h3>Needs attention</h3>
          <div className="col">
            {xiBad && <div className="warn row between"><span>Your lineup has unavailable players.</span><Btn sm kind="sec" onClick={() => go("tactics")}>Fix</Btn></div>}
            {g.offers.length > 0 && <div className="warn row between"><span>{g.offers.length} offer{g.offers.length > 1 ? "s" : ""} for your players.</span><Btn sm kind="sec" onClick={() => go("transfers")}>View</Btn></div>}
            {hurt.length > 0 && <div className="sm">🩹 Injured: {hurt.map((p) => `${sur(p.name)} (${p.inj - 0}w)`).join(", ")}</div>}
            {banned.length > 0 && <div className="sm">🟥 Suspended: {banned.map((p) => `${sur(p.name)} (${Math.max(1, p.susp - 1)})`).join(", ")}</div>}
            {expiring.length > 0 && <div className="sm">📝 Contracts ending: {expiring.slice(0, 4).map((p) => sur(p.name)).join(", ")}{expiring.length > 4 ? ` +${expiring.length - 4}` : ""}</div>}
          </div>
        </Card>
      )}
      <Card>
        <h3>Club mood</h3>
        <div className="col" style={{ gap: 9 }}>
          <div><div className="row between sm"><span>Board confidence</span><b>{Math.round(g.board)}</b></div><Bar v={g.board} color={g.board < 30 ? "var(--red)" : "var(--turf)"} /></div>
          <div><div className="row between sm"><span>Fan mood</span><b>{Math.round(g.fans)}</b></div><Bar v={g.fans} color="var(--blue)" /></div>
          <div><div className="row between sm"><span>Squad morale</span><b>{moraleInfo(avgMorale)[1]} {moraleInfo(avgMorale)[0]}</b></div><Bar v={avgMorale} color="#b8921c" /></div>
          <div className="sm mut">Board expects you to {expectLabel(g)}.</div>
        </div>
      </Card>
      <Card>
        <h3>Coming up</h3>
        {sched.length === 0 && <div className="sm mut">Nothing scheduled.</div>}
        {sched.map((s) => (
          <div key={s.d} className="row between" style={{ padding: "6px 0", borderTop: "1px solid #edf1f4" }}>
            <div className="grow"><div className="sm b">{s.opp ? `${s.home ? "vs" : "at"} ${g.clubs[s.opp].name}` : s.future}</div><div className="xs mut">{s.label}</div></div>
            {s.now && <span className="pill y">Next</span>}
          </div>
        ))}
      </Card>
      <Card>
        <h3>News</h3>
        {g.news.slice(0, 10).map((n) => (
          <div key={n.id} style={{ padding: "8px 0", borderTop: "1px solid #edf1f4" }}>
            <div className="row" style={{ alignItems: "flex-start" }}><span>{EMO[n.type] || "📰"}</span><div className="grow"><div className="b sm">{n.title}</div>{n.body && <div className="sm mut">{n.body}</div>}</div></div>
          </div>
        ))}
      </Card>
    </>
  );
}

/* ------------------------------ SQUAD ------------------------------ */
function PlayerRow({ p, onClick, right, sub }) {
  const mi = moraleInfo(p.morale);
  return (
    <button className="pr" onClick={onClick}>
      <span className="pos">{p.pos}</span>
      <div className="grow">
        <div className="b" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{flag(p.nat)} {p.name} {p.rc && p.clubId !== "FA" ? "" : ""}</div>
        <div className="xs mut">{sub || `${p.age} yrs · ${p.contract}y · ${money(p.wage)}/wk`}{p.inj > 0 && <span className="pill r" style={{ marginLeft: 6 }}>🩹 {p.inj}w</span>}{p.susp > 0 && <span className="pill r" style={{ marginLeft: 6 }}>Banned</span>}{p.loan && <span className="pill b" style={{ marginLeft: 6 }}>Loan</span>}{p.listed && <span className="pill y" style={{ marginLeft: 6 }}>For sale</span>}{p.wantsOut && <span className="pill y" style={{ marginLeft: 6 }}>Wants out</span>}</div>
      </div>
      {right !== undefined ? right : <span title={mi[0]}>{mi[1]}</span>}
      <OvrChip v={ovr(p)} />
    </button>
  );
}
function Squad() {
  const { g, openPlayer } = useG();
  const [view, setView] = useState("all");
  const all = firstTeam(g, g.userId);
  let list = all.slice().sort((a, b) => posOrder[a.pos] - posOrder[b.pos] || ovr(b) - ovr(a));
  if (view === "inj") list = list.filter((p) => p.inj > 0 || p.susp > 0);
  if (view === "exp") list = list.filter((p) => p.contract <= 1);
  if (view === "sale") list = list.filter((p) => p.listed);
  const loanedOut = Object.values(g.players).filter((p) => p.loan && p.loan.out && p.loan.from === g.userId);
  const bill = wageBill(g, g.userId);
  const avgAge = (all.reduce((s, p) => s + p.age, 0) / Math.max(1, all.length)).toFixed(1);
  return (
    <>
      <Card>
        <div className="row between"><div><div className="xs mut">Wage bill</div><b className="disp" style={{ fontSize: 20 }}>{money(bill)}<span className="sm mut">/wk</span></b></div><div><div className="xs mut">Players</div><b className="disp" style={{ fontSize: 20 }}>{all.length}</b></div><div><div className="xs mut">Avg age</div><b className="disp" style={{ fontSize: 20 }}>{avgAge}</b></div><div><div className="xs mut">Training</div><b className="disp" style={{ fontSize: 20 }}>{g.clubs[g.userId].focus}</b></div></div>
      </Card>
      <Seg opts={[["all", "Whole squad"], ["inj", "Unavailable"], ["exp", "Expiring"], ["sale", "For sale"]]} val={view} set={setView} />
      <Card><div className="plist">
        {list.length === 0 && <div className="sm mut" style={{ padding: 8 }}>No players match this filter.</div>}
        {list.map((p) => <PlayerRow key={p.id} p={p} onClick={() => openPlayer(p.id)} />)}
      </div></Card>
      {loanedOut.length > 0 && <Card><h3>Out on loan</h3><div className="plist">{loanedOut.map((p) => <PlayerRow key={p.id} p={p} onClick={() => openPlayer(p.id)} sub={`At ${g.clubs[p.clubId].name} · ${p.st.app} apps`} right={null} />)}</div></Card>}
    </>
  );
}

/* ------------------------------ PLAYER SHEET ------------------------------ */
function PlayerSheet({ id, close }) {
  const { g, mut, toast, setNeg } = useG();
  const p = g.players[id]; if (!p) return null;
  const own = p.clubId === g.userId; const club = g.clubs[p.clubId]; const me = g.clubs[g.userId];
  const mi = moraleInfo(p.morale); const known = own || p.pk; const o = ovr(p);
  const avg = p.st.app ? (p.st.rt / p.st.app).toFixed(1) : "–";
  const doList = () => { mut((n) => { const q = n.players[id]; q.listed = !q.listed; }); toast(p.listed ? "Removed from the transfer list" : "Listed for sale. Offers may arrive next week."); };
  const doLoanOut = () => {
    if (!windowOpen(g)) return toast("The transfer window is closed.");
    const targets = g.clubIds.filter((c) => c !== g.userId && squadOf(g, c).length < 27);
    if (!targets.length) return toast("No club has room for a loan.");
    mut((n) => { const q = n.players[id], to = pick(targets); q.clubId = to; q.loan = { from: n.userId, out: true }; n.clubs[n.userId].balance += Math.round(valueOf(q) * 0.05); n.clubs[n.userId].tac.xi = []; news(n, "transfer", `${q.name} sent on loan`, `Joins ${n.clubs[to].name} for the rest of the season.`); });
    toast("Loan agreed."); close();
  };
  const doRelease = () => {
    const cost = Math.round(p.wage * 8 * Math.max(1, p.contract));
    if (me.balance < cost) return toast(`You need ${money(cost)} to cancel this contract.`);
    mut((n) => { const q = n.players[id]; n.clubs[n.userId].balance -= cost; q.clubId = "FA"; q.contract = 0; q.listed = false; n.clubs[n.userId].tac.xi = []; news(n, "transfer", `${q.name} released`, `Contract cancelled for ${money(cost)}.`); });
    toast("Player released."); close();
  };
  const promote = () => { mut((n) => { const q = n.players[id]; q.youth = false; q.contract = 3; q.wage = Math.max(1000, Math.round(wageOf(q) / 100) * 100); news(n, "youth", `${q.name} promoted`, "Signs his first professional contract."); }); toast("Promoted to the first team."); close(); };
  return (
    <Sheet title={p.name} onClose={close}>
      <Card>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="grow">
            <div className="row wrap" style={{ gap: 6 }}><span className="pos">{p.pos}</span><span className="sm">{POS_LABEL[p.pos]}</span><span className="sm mut">· {flag(p.nat)} {p.nat} · {p.age} yrs</span></div>
            <div className="sm mut" style={{ marginTop: 4 }}>{club ? <><Crest c={club} size={16} /> {club.name}</> : p.clubId === "WORLD" ? `Overseas · ${p.cn || ""}` : "Free agent"}{p.loan && !own && p.loan.out ? "" : ""}</div>
            <div style={{ marginTop: 6 }}><Stars pot={p.pot} known={known} /> {known && <span className="sm mut">peak ~{p.pot}</span>}{known && p.pot >= 85 && p.age <= 20 && <span className="pill y" style={{ marginLeft: 6 }}>💎 Wonderkid</span>}</div>
          </div>
          <div style={{ textAlign: "center" }}><div className="ovr" style={{ background: ovrColor(o), width: 54, height: 44, fontSize: 24, borderRadius: 10 }}>{o}</div><div className="xs mut">Overall</div></div>
        </div>
        <div className="row wrap" style={{ marginTop: 8 }}>
          {p.inj > 0 && <span className="pill r">🩹 Injured {p.inj}w</span>}{p.susp > 0 && <span className="pill r">Suspended</span>}{p.listed && <span className="pill y">Listed</span>}{p.loan && <span className="pill b">On loan</span>}{p.wantsOut && <span className="pill y">Wants to leave</span>}
        </div>
      </Card>
      <Card>
        <h3>Attributes</h3>
        <div className="col" style={{ gap: 8 }}>
          {ATTRS.map((k) => (<div key={k} className="row"><span className="sm" style={{ width: 86 }}>{ATTR_LABEL[k]}</span><div className="grow"><Bar v={p.a[k]} color={ovrColor(p.a[k])} /></div><b className="sm" style={{ width: 24, textAlign: "right" }}>{p.a[k]}</b></div>))}
          <div className="row"><span className="sm" style={{ width: 86 }}>Potential</span><div className="grow"><Bar v={known ? p.pot : 0} color="#c9a227" /></div><b className="sm" style={{ width: 24, textAlign: "right" }}>{known ? p.pot : "?"}</b></div>
        </div>
      </Card>
      <Card>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div><div className="xs mut">Market value</div><b>{money(valueOf(p))}</b></div>
          <div><div className="xs mut">Wage</div><b>{money(p.wage)}/wk</b></div>
          <div><div className="xs mut">Contract</div><b>{p.clubId === "FA" ? "None" : `${p.contract} yr${p.contract === 1 ? "" : "s"}`}</b></div>
          <div><div className="xs mut">Release clause</div><b>{p.rc ? money(p.rc) : "None"}</b></div>
          <div><div className="xs mut">Morale</div><b>{mi[1]} {mi[0]}</b></div>
          <div><div className="xs mut">Fitness</div><b>{Math.round(p.fit)}%</b></div>
        </div>
        {(own || g.clubs[p.clubId]) && <div className="row between sm" style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid #edf1f4" }}><span>Apps {p.st.app}</span><span>Goals {p.st.g}</span><span>Assists {p.st.ast}</span><span>Avg {avg}</span><span>MOTM {p.st.mom}</span></div>}
      </Card>
      <div className="col">
        {own && !p.youth && <>
          <div className="row"><Btn kind="sec" full onClick={() => { setNeg({ pid: id, mode: "renew" }); close(); }}>Renew contract</Btn><Btn kind="sec" full onClick={doList}>{p.listed ? "Take off list" : "List for sale"}</Btn></div>
          <div className="row"><Btn kind="sec" full onClick={() => { mut((n) => { n.clubs[n.userId].tac.capt = id; }); toast(`${sur(p.name)} is the new captain.`); }}>Make captain</Btn><Btn kind="sec" full onClick={doLoanOut} disabled={!!p.loan}>Loan out</Btn></div>
          <Btn kind="red" full onClick={doRelease} disabled={!!p.loan}>Release (pay {money(Math.round(p.wage * 8 * Math.max(1, p.contract)))})</Btn>
        </>}
        {own && p.youth && <div className="row"><Btn full onClick={promote}>Promote to first team</Btn><Btn kind="red" full onClick={() => { mut((n) => { delete n.players[id]; }); toast("Youngster released."); close(); }}>Release</Btn></div>}
        {!own && club && !club.foreign && <div className="row"><Btn full onClick={() => { setNeg({ pid: id, mode: "buy" }); close(); }}>Make an offer</Btn><Btn kind="sec" full onClick={() => { setNeg({ pid: id, mode: "loan" }); close(); }}>Request loan</Btn></div>}
        {!own && p.clubId === "WORLD" && <Btn full onClick={() => { setNeg({ pid: id, mode: "buy" }); close(); }}>Make an offer · asking {money(askPrice(g, p))}</Btn>}
        {!own && p.clubId === "FA" && <Btn full onClick={() => { setNeg({ pid: id, mode: "buy" }); close(); }}>Offer contract</Btn>}
        {!own && !windowOpen(g) && p.clubId !== "FA" && <div className="warn">The transfer window is closed. Only free agents can be signed now.</div>}
      </div>
    </Sheet>
  );
}

/* ------------------------------ NEGOTIATION ------------------------------ */
function Negotiation({ neg, close }) {
  const { g, mut, toast } = useG();
  const p = g.players[neg.pid]; const mode = neg.mode; const me = g.clubs[g.userId];
  const demand = wageDemand(g, p) * (mode === "renew" && p.age >= 32 ? 0.9 : 1);
  const ask = mode === "buy" ? askPrice(g, p) : mode === "loan" ? Math.round((valueOf(p) * 0.08) / 1e4) * 1e4 : 0;
  const [fee, setFee] = useState(p.clubId === "FA" ? 0 : ask);
  const [wage, setWage] = useState(mode === "loan" ? Math.round((wageOf(p) * 0.9) / 100) * 100 : Math.round(demand / 100) * 100);
  const [years, setYears] = useState(mode === "loan" ? 1 : 3);
  const [clauseX, setClauseX] = useState(0);
  const [msg, setMsg] = useState(null);
  const fa = p.clubId === "FA";
  const agent = mode === "loan" ? 0 : Math.max(20e3, Math.round((fa ? wage * 10 : fee) * agentRate(g)));
  const fstep = Math.max(10e3, Math.round(ask / 20 / 1e4) * 1e4);
  const submit = () => {
    const sqN = firstTeam(g, g.userId).length;
    if (mode === "renew") {
      if (p.morale < 25) return setMsg({ k: "err", t: `${sur(p.name)} is too unhappy to talk about a new deal.` });
      if (wage < demand * 0.95) return setMsg({ k: "warn", t: `${sur(p.name)} wants about ${money(Math.round(demand))}/wk.`, wage: Math.round(demand / 100) * 100 });
      const ag = wage * 4; if (me.balance < ag) return setMsg({ k: "err", t: "You can't cover the agent fee." });
      mut((n) => { const q = n.players[neg.pid]; q.wage = wage; q.contract = years; q.morale = clamp(q.morale + 6, 0, 100); q.wantsOut = false; if (clauseX) q.rc = Math.round((valueOf(q) * clauseX) / 1e5) * 1e5; n.clubs[n.userId].balance -= ag; news(n, "transfer", `${q.name} signs new deal`, `${years} years at ${money(wage)}/wk.`); });
      toast("Contract renewed."); return close();
    }
    if (!fa && !windowOpen(g)) return setMsg({ k: "err", t: "The transfer window is closed. Only free agents can be signed now." });
    if (sqN >= 30) return setMsg({ k: "err", t: "Your squad is full (30 players). Sell or release someone first." });
    if (me.balance < fee + agent) return setMsg({ k: "err", t: `You can't afford ${money(fee + agent)} (fee + agent). Balance: ${money(me.balance)}.` });
    if (minRepFor(p) > me.rep && wage < demand * 1.3) return setMsg({ k: "err", t: `${sur(p.name)} doesn't think ${me.name} are ambitious enough. A wage near ${money(Math.round(demand * 1.3))}/wk could change his mind.`, wage: Math.round((demand * 1.3) / 100) * 100 });
    if (mode === "buy") {
      const ev = evalBid(g, p, fee);
      if (!ev.ok) return ev.counter ? setMsg({ k: "warn", t: `${p.clubId === "WORLD" ? "His club" : g.clubs[p.clubId].name} would accept ${money(ev.counter)}.`, fee: ev.counter }) : setMsg({ k: "err", t: `Rejected. The bid is far below what ${p.clubId === "WORLD" ? "his club" : g.clubs[p.clubId].name} want.` });
      if (wage < demand * 0.92) return setMsg({ k: "warn", t: `${sur(p.name)} wants about ${money(Math.round(demand))}/wk.`, wage: Math.round(demand / 100) * 100 });
      mut((n) => { signPlayer(n, n.players[neg.pid], { fee, wage, years, clause: clauseX ? Math.round((valueOf(p) * clauseX) / 1e5) * 1e5 : null }); });
      toast(`${sur(p.name)} signed!`); return close();
    }
    if (mode === "loan") {
      const club = g.clubs[p.clubId]; const rank = firstTeam(g, club.id).sort((a, b) => ovr(b) - ovr(a)).indexOf(p);
      if (rank < 8 && !chance(0.35)) return setMsg({ k: "err", t: `${club.name} won't loan out a key player.` });
      mut((n) => { signPlayer(n, n.players[neg.pid], { fee, wage, years: 1, loan: true }); });
      toast(`${sur(p.name)} joins on loan.`); return close();
    }
  };
  return (
    <Sheet title={mode === "renew" ? "Renew contract" : mode === "loan" ? "Loan request" : fa ? "Offer contract" : "Make an offer"} onClose={close}>
      <Card>
        <div className="row"><span className="pos">{p.pos}</span><div className="grow"><b>{p.name}</b><div className="xs mut">{p.age} yrs · OVR {ovr(p)} · value {money(valueOf(p))}</div></div></div>
        {mode !== "renew" && !fa && <div className="sm mut" style={{ marginTop: 6 }}>Asking price {money(ask)}{p.rc ? ` · release clause ${money(p.rc)}` : ""}</div>}
      </Card>
      <Card>
        <div className="col" style={{ gap: 12 }}>
          {mode !== "renew" && !fa && <div className="row between"><div><div className="b sm">{mode === "loan" ? "Loan fee" : "Transfer fee"}</div></div><Stepper value={fee} step={fstep} onChange={setFee} /></div>}
          <div className="row between"><div><div className="b sm">Wage per week</div><div className="xs mut">Wants ≈ {money(Math.round(demand))}</div></div><Stepper value={wage} step={Math.max(500, Math.round(demand / 20 / 100) * 100)} onChange={setWage} /></div>
          {mode !== "loan" && <div className="row between"><div className="b sm">Contract length</div><Stepper value={years} step={1} min={1} max={5} onChange={setYears} fmt={(v) => `${v} yr${v > 1 ? "s" : ""}`} /></div>}
          {mode !== "loan" && <div><div className="b sm">Release clause</div><div className="seg" style={{ marginTop: 4 }}>{[[0, "None"], [1.5, "1.5× value"], [2, "2× value"], [3, "3× value"]].map(([v, l]) => <button key={v} className={clauseX === v ? "on" : ""} onClick={() => setClauseX(v)}>{l}</button>)}</div></div>}
          <div className="sm mut">{mode === "loan" ? "Loans run to the end of the season. You pay his wages." : mode === "renew" ? `Agent fee ${money(wage * 4)}.` : `Agent fee ${money(agent)} · total ${money(fee + agent)} upfront.`}</div>
        </div>
      </Card>
      {msg && <div className={msg.k === "err" ? "err" : msg.k === "warn" ? "warn" : "ok"} style={{ marginBottom: 10 }}>
        {msg.t}
        {msg.fee && <div style={{ marginTop: 6 }}><Btn sm kind="sec" onClick={() => { setFee(msg.fee); setMsg(null); }}>Meet their price</Btn></div>}
        {msg.wage && <div style={{ marginTop: 6 }}><Btn sm kind="sec" onClick={() => { setWage(msg.wage); setMsg(null); }}>Meet his wage demand</Btn></div>}
      </div>}
      <Btn full onClick={submit}>{mode === "renew" ? "Offer new contract" : mode === "loan" ? "Request loan" : "Submit offer"}</Btn>
    </Sheet>
  );
}

/* ------------------------------ TACTICS ------------------------------ */
function Tactics() {
  const { g, mut, toast } = useG();
  const me = g.clubs[g.userId], t = me.tac, form = FORMS[t.form];
  const [slot, setSlot] = useState(null);
  const xi = validateXI(g, me); const side = buildSide(g, g.userId, true); const st = calcStr(side);
  const players = xi.map((id) => g.players[id]);
  const setT = (k, v) => mut((n) => { n.clubs[n.userId].tac[k] = v; });
  const setForm = (f) => mut((n) => { const c = n.clubs[n.userId]; c.tac.form = f; c.tac.xi = autoXI(n, n.userId, f); });
  const assign = (i, pid) => mut((n) => { const c = n.clubs[n.userId]; const x = validateXI(n, c).slice(); const j = x.indexOf(pid); if (j >= 0) x[j] = x[i]; x[i] = pid; c.tac.xi = x; });
  const cands = slot == null ? [] : firstTeam(g, g.userId).sort((a, b) => roleOvr(b, ROLEPOS[form[slot].r]) - roleOvr(a, ROLEPOS[form[slot].r]));
  const Sel = ({ k, label }) => (
    <div className="row between" style={{ padding: "5px 0" }}><span className="sm b">{label}</span>
      <select value={t[k] && xi.includes(t[k]) ? t[k] : ""} onChange={(e) => setT(k, e.target.value || null)} aria-label={label}>
        <option value="">Auto</option>{players.map((p) => p && <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></div>
  );
  return (
    <>
      <div className="seg">{Object.keys(FORMS).map((f) => <button key={f} className={t.form === f ? "on" : ""} onClick={() => setForm(f)}>{f}</button>)}</div>
      <Card style={{ padding: 8 }}>
        <svg viewBox="0 0 100 134" style={{ width: "100%", display: "block", borderRadius: 10 }} role="img" aria-label="Starting lineup on the pitch">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x="0" y={i * 16.75} width="100" height="16.75" fill={i % 2 ? "#1b7f4b" : "#177340"} />)}
          <g fill="none" stroke="rgba(255,255,255,.75)" strokeWidth=".6"><rect x="3" y="3" width="94" height="128" /><line x1="3" y1="67" x2="97" y2="67" /><circle cx="50" cy="67" r="10" /><rect x="22" y="3" width="56" height="20" /><rect x="36" y="3" width="28" height="7" /><rect x="22" y="111" width="56" height="20" /><rect x="36" y="124" width="28" height="7" /></g>
          {form.map((s, i) => {
            const p = players[i]; const cx = 50 + s.v * 40, cy = 124 - s.u * 112; const bad = p && !availableP(p);
            return (
              <g key={i} className="slotc" onClick={() => setSlot(i)} role="button" aria-label={`${s.r}: ${p ? p.name : "empty"}`}>
                <circle cx={cx} cy={cy} r="6" fill={me.color} stroke={bad ? "#ff4d4f" : "#fff"} strokeWidth={bad ? 1.2 : .8} />
                <text x={cx} y={cy + 1.6} textAnchor="middle" fontSize="5" fontWeight="800" fill={me.color2 || "#fff"}>{p ? Math.round(roleOvr(p, ROLEPOS[s.r])) : "?"}</text>
                <text x={cx} y={cy + 10} textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#fff">{p ? sur(p.name).slice(0, 10) : s.r}</text>
                {p && p.id === t.capt && <text x={cx + 6} y={cy - 3.5} fontSize="3.6" fontWeight="800" fill="#f6c342">C</text>}
              </g>
            );
          })}
        </svg>
        <div className="row between sm" style={{ padding: "8px 4px 2px" }}><span>Attack <b>{Math.round(st.A)}</b></span><span>Midfield <b>{Math.round(st.M)}</b></span><span>Defence <b>{Math.round(st.D)}</b></span><Btn sm kind="sec" onClick={() => { mut((n) => { n.clubs[n.userId].tac.xi = autoXI(n, n.userId, n.clubs[n.userId].tac.form); }); toast("Best available XI picked."); }}>Auto-pick</Btn></div>
      </Card>
      <Card>
        <h3>Style of play</h3>
        <div className="seg">{STYLES.map((s) => <button key={s} className={t.style === s ? "on" : ""} onClick={() => setT("style", s)}>{s}</button>)}</div>
        <div className="sm mut" style={{ marginBottom: 8 }}>{{ Attacking: "More chances, but you'll be exposed at the back.", Balanced: "No surprises either way.", Defensive: "Hard to break down, fewer goals scored.", Counter: "Sit deep, strike quickly. Strong against better sides.", Possession: "Control midfield and keep the ball." }[t.style]}</div>
        <h3>Pressing intensity</h3>
        <div className="seg">{PRESS.map((s) => <button key={s} className={t.press === s ? "on" : ""} onClick={() => setT("press", s)}>{s}</button>)}</div>
        <div className="sm mut">High pressing wins the midfield but drains fitness and invites cards.</div>
      </Card>
      <Card>
        <h3>Captain and set pieces</h3>
        <Sel k="capt" label="Captain" /><Sel k="pk" label="Penalties" /><Sel k="fk" label="Free kicks" /><Sel k="ck" label="Corners" />
      </Card>
      <Card>
        <h3>Training focus</h3>
        <div className="seg">{FOCUS.map((f) => <button key={f} className={me.focus === f ? "on" : ""} onClick={() => mut((n) => { n.clubs[n.userId].focus = f; })}>{f}</button>)}</div>
        <div className="sm mut">Changes which attributes your players improve most each week.</div>
      </Card>
      {slot != null && (
        <Sheet title={`${form[slot].r} · pick a player`} onClose={() => setSlot(null)}>
          <Card><div className="plist">
            {cands.map((p) => { const ok = availableP(p); const ro = Math.round(roleOvr(p, ROLEPOS[form[slot].r])); const inXi = xi.indexOf(p.id);
              return <button key={p.id} className="pr" disabled={!ok} style={{ opacity: ok ? 1 : 0.45 }} onClick={() => { assign(slot, p.id); setSlot(null); }}>
                <span className="pos">{p.pos}</span><div className="grow"><div className="b">{p.name}</div><div className="xs mut">Fitness {Math.round(p.fit)}%{inXi >= 0 ? " · in XI" : ""}{p.inj > 0 ? " · injured" : ""}{p.susp > 0 ? " · suspended" : ""}</div></div><span className="xs mut">in role</span><OvrChip v={ro} /></button>; })}
          </div></Card>
        </Sheet>
      )}
    </>
  );
}

/* ------------------------------ TRANSFERS ------------------------------ */
function Market() {
  const { g, openPlayer } = useG();
  const [src, setSrc] = useState("league"), [pf, setPf] = useState("ALL"), [q, setQ] = useState(""), [sort, setSort] = useState("ovr");
  let arr = Object.values(g.players);
  const lg = (p) => g.clubIds.includes(p.clubId) && p.clubId !== g.userId && !p.youth;
  if (src === "league") arr = arr.filter(lg);
  else if (src === "fa") arr = arr.filter((p) => p.clubId === "FA");
  else if (src === "world") arr = arr.filter((p) => p.clubId === "WORLD" && p.found);
  else arr = arr.filter((p) => (lg(p) || (p.clubId === "WORLD" && p.found) || p.clubId === "FA") && p.pk && p.pot >= 80 && p.age <= 21);
  const grp = { DEF: ["CB", "FB"], MID: ["DM", "CM", "AM"], ATT: ["W", "ST"], GK: ["GK"] };
  if (pf !== "ALL") arr = arr.filter((p) => grp[pf].includes(p.pos));
  if (q.trim()) arr = arr.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  arr.sort((a, b) => sort === "ovr" ? ovr(b) - ovr(a) : sort === "value" ? valueOf(b) - valueOf(a) : sort === "age" ? a.age - b.age : (b.pk ? b.pot : 0) - (a.pk ? a.pot : 0));
  const total = arr.length; arr = arr.slice(0, 50);
  const left = g.day < 3 ? 3 - g.day : g.day >= 15 && g.day <= 18 ? 19 - g.day : 0;
  return (
    <>
      <div className={windowOpen(g) ? "ok" : "warn"} style={{ marginBottom: 10 }}>{windowOpen(g) ? `Transfer window open · ${left} matchday${left === 1 ? "" : "s"} left.` : "Transfer window closed. Free agents can still be signed. The January window opens mid-season."}</div>
      <Seg opts={[["league", "League"], ["fa", "Free agents"], ["world", "Overseas"], ["wonder", "💎 Wonderkids"]]} val={src} set={setSrc} />
      <div className="row wrap" style={{ marginBottom: 8 }}>
        <select value={pf} onChange={(e) => setPf(e.target.value)} aria-label="Position">{["ALL", "GK", "DEF", "MID", "ATT"].map((x) => <option key={x}>{x}</option>)}</select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by"><option value="ovr">Best overall</option><option value="value">Highest value</option><option value="age">Youngest</option><option value="pot">Top potential</option></select>
        <input className="grow" placeholder="Search name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
      </div>
      {src === "world" && total === 0 && <Card><div className="sm">No overseas players found yet. Assign a scout to a country in the Scouts tab.</div></Card>}
      {src === "wonder" && total === 0 && <Card><div className="sm">No wonderkids discovered yet. Scouts reveal hidden talent over time. Overseas scouting finds the most.</div></Card>}
      <Card><div className="plist">
        {arr.map((p) => <PlayerRow key={p.id} p={p} onClick={() => openPlayer(p.id)} sub={`${p.age} yrs · ${p.clubId === "FA" ? "Free agent" : p.clubId === "WORLD" ? p.cn : g.clubs[p.clubId].short}`} right={<div style={{ textAlign: "right", minWidth: 84 }}><div className="xs"><Stars pot={p.pot} known={p.pk} /></div><div className="xs b">{p.clubId === "FA" ? "Free" : money(askPrice(g, p))}</div></div>} />)}
        {total > 50 && <div className="xs mut" style={{ padding: 8 }}>Showing the top 50 of {total}. Use filters to narrow it down.</div>}
      </div></Card>
    </>
  );
}
function Scouts() {
  const { g, mut, toast, openPlayer } = useG();
  const [cands] = useState(() => [genScout(), genScout(), genScout()]);
  const slots = scoutSlots(g);
  return (
    <>
      <Card>
        <h3>Your scouts <span className="sm mut">({g.scouts.length}/{slots})</span></h3>
        {g.scouts.length === 0 && <div className="sm mut">No scouts hired. Hire one below.</div>}
        {g.scouts.map((s) => (
          <div key={s.id} className="row between" style={{ padding: "8px 0", borderTop: "1px solid #edf1f4" }}>
            <div className="grow"><b>{s.name}</b><div className="xs mut">{"★".repeat(s.skill)} · {money(s.wage)}/wk</div></div>
            <select value={s.country || ""} onChange={(e) => mut((n) => { n.scouts.find((x) => x.id === s.id).country = e.target.value || null; })} aria-label={`Assignment for ${s.name}`}>
              <option value="">Idle</option>{COUNTRY_LIST.map((c) => <option key={c} value={c}>{flag(c)} {c === "England" ? "England (league)" : c}</option>)}
            </select>
            <Btn sm kind="sec" onClick={() => mut((n) => { n.scouts = n.scouts.filter((x) => x.id !== s.id); })}>Fire</Btn>
          </div>
        ))}
        <div className="sm mut" style={{ marginTop: 6 }}>Scouting England reveals potential of league players. Other countries uncover overseas talent, including hidden wonderkids. Better scouts find more.</div>
      </Card>
      <Card>
        <h3>Available to hire</h3>
        {cands.map((s) => (
          <div key={s.id} className="row between" style={{ padding: "8px 0", borderTop: "1px solid #edf1f4" }}>
            <div className="grow"><b>{s.name}</b><div className="xs mut">{"★".repeat(s.skill)}{"☆".repeat(5 - s.skill)} · {money(s.wage)}/wk</div></div>
            <Btn sm disabled={g.scouts.length >= slots || g.scouts.some((x) => x.id === s.id)} onClick={() => { mut((n) => { n.scouts.push({ ...s }); }); toast(`${s.name} hired.`); }}>Hire</Btn>
          </div>
        ))}
        {g.scouts.length >= slots && <div className="xs mut">Scout slots are full. Earn coaching badges to unlock more.</div>}
      </Card>
      <Card>
        <h3>Reports</h3>
        {g.reports.length === 0 && <div className="sm mut">Reports appear here as your scouts find players.</div>}
        {g.reports.slice(0, 12).map((r) => { const p = g.players[r.pid]; if (!p) return null; return (
          <button key={r.id} className="pr" style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 2px", borderTop: "1px solid #edf1f4" }} onClick={() => openPlayer(p.id)}>
            <div className="row between"><b className="sm">{p.name} {p.pot >= 85 && p.age <= 20 ? "💎" : ""}</b><span className="xs mut">{r.scout}</span></div>
            <div className="sm mut">{r.text}</div>
          </button>); })}
      </Card>
    </>
  );
}
function Offers() {
  const { g, mut, toast } = useG();
  const take = (o) => {
    const p = g.players[o.pid]; if (!p) return;
    if (firstTeam(g, g.userId).length <= 17) return toast("You need at least 17 players. Sign a replacement first.");
    mut((n) => { const q = n.players[o.pid]; q.clubId = o.from; q.listed = false; n.clubs[n.userId].balance += o.fee; n.clubs[n.userId].tac.xi = []; n.offers = n.offers.filter((x) => x.pid !== o.pid); news(n, "transfer", `${q.name} sold to ${n.clubs[o.from].name}`, `Fee ${money(o.fee)}.`); });
    toast(`Sold for ${money(o.fee)}.`);
  };
  const counter = (o) => { const ok = chance(0.45); mut((n) => { const x = n.offers.find((y) => y.id === o.id); if (!x) return; if (ok) x.fee = Math.round((x.fee * 1.15) / 1e4) * 1e4; else n.offers = n.offers.filter((y) => y.id !== o.id); }); toast(ok ? "They agreed to pay 15% more." : "They walked away."); };
  return (
    <Card>
      <h3>Offers for your players</h3>
      {g.offers.length === 0 && <div className="sm mut">No offers right now. List players for sale or wait for interest.</div>}
      {g.offers.map((o) => { const p = g.players[o.pid]; if (!p) return null; const val = valueOf(p); return (
        <div key={o.id} style={{ padding: "9px 0", borderTop: "1px solid #edf1f4" }}>
          <div className="row"><Crest c={g.clubs[o.from]} size={28} /><div className="grow"><b className="sm">{p.name}</b><div className="xs mut">{g.clubs[o.from].name} offer {money(o.fee)} ({Math.round((o.fee / val) * 100)}% of value){o.clause ? " · release clause triggered" : ""}</div></div></div>
          <div className="row" style={{ marginTop: 6 }}><Btn sm onClick={() => take(o)}>Accept</Btn>{!o.clause && <Btn sm kind="sec" onClick={() => counter(o)}>Ask for 15% more</Btn>}<Btn sm kind="sec" onClick={() => mut((n) => { n.offers = n.offers.filter((x) => x.id !== o.id); })}>Reject</Btn></div>
        </div>); })}
    </Card>
  );
}
function Transfers() {
  const { g } = useG(); const [v, setV] = useState("market");
  return (<>
    <Seg opts={[["market", "Market"], ["scouts", "Scouts"], ["offers", `Offers${g.offers.length ? ` (${g.offers.length})` : ""}`]]} val={v} set={setV} />
    {v === "market" && <Market />}{v === "scouts" && <Scouts />}{v === "offers" && <Offers />}
  </>);
}

/* ------------------------------ CLUB ------------------------------ */
function Finance() {
  const { g } = useG(); const me = g.clubs[g.userId]; const f = g.fin.last;
  const bill = wageBill(g, g.userId); const L = g.ledger; const mx = Math.max(...L.map((x) => x.b), 1), mn = Math.min(...L.map((x) => x.b), 0);
  const pts = L.map((x, i) => `${(i / Math.max(1, L.length - 1)) * 100},${40 - ((x.b - mn) / Math.max(1, mx - mn)) * 36}`).join(" ");
  const inc = f ? f.sponsor + f.tv + f.merch + f.matchday : 0, out = f ? f.wages + f.staff : 0;
  return (<>
    <Card><div className="xs mut">Balance</div><div className="disp" style={{ fontSize: 32, fontWeight: 800, color: me.balance < 0 ? "var(--red)" : "var(--ink)" }}>{money(me.balance)}</div>
      <svg viewBox="0 0 100 44" style={{ width: "100%", height: 70 }} role="img" aria-label="Balance history"><polyline points={pts} fill="none" stroke="var(--turf)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" /></svg></Card>
    <Card><h3>Last week</h3>
      {f ? [["Matchday", f.matchday], ["Sponsorship", f.sponsor], ["TV money", f.tv], ["Merchandise", f.merch]].map(([k, v]) => <div key={k} className="row between sm" style={{ padding: "3px 0" }}><span>{k}</span><b style={{ color: "var(--turf2)" }}>+{money(v)}</b></div>) : <div className="sm mut">Play a week to see figures.</div>}
      {f && <>{[["Player wages", f.wages], ["Staff and running costs", f.staff]].map(([k, v]) => <div key={k} className="row between sm" style={{ padding: "3px 0" }}><span>{k}</span><b style={{ color: "var(--red)" }}>−{money(v)}</b></div>)}
        <div className="row between" style={{ paddingTop: 8, marginTop: 6, borderTop: "1px solid var(--line)" }}><b>Net</b><b style={{ color: inc - out >= 0 ? "var(--turf2)" : "var(--red)" }}>{money(inc - out)}</b></div></>}
    </Card>
    <Card><h3>Wages</h3><div className="row between sm"><span>Weekly wage bill</span><b>{money(bill)}</b></div><div className="row between sm"><span>Per year (52 wks)</span><b>{money(bill * 52)}</b></div>
      <div className="sm mut" style={{ marginTop: 6 }}>Prize money arrives at season end. Ticket price {money(me.ticket)}. {g.fin.att ? `Last crowd ${g.fin.att.toLocaleString()}.` : ""}</div></Card>
  </>);
}
function Stadium() {
  const { g, mut, toast } = useG(); const me = g.clubs[g.userId];
  const items = [
    { k: "cap", n: "Expand stadium", d: `+5,000 seats (now ${me.cap.toLocaleString()}). More gate money.`, lvl: null, cost: Math.round(5000 * 1200 * (1 + me.cap / 60000)), max: me.cap >= 80000 },
    { k: "train", n: "Training ground", d: "Players improve faster.", lvl: me.fac.train, cost: Math.round(2e6 * Math.pow(me.fac.train, 1.6)), max: me.fac.train >= 5 },
    { k: "acad", n: "Youth academy", d: "Better youth intakes with higher potential.", lvl: me.fac.acad, cost: Math.round(2e6 * Math.pow(me.fac.acad, 1.6)), max: me.fac.acad >= 5 },
    { k: "fan", n: "Fan zone and hospitality", d: "+6% matchday income per level.", lvl: me.fac.fan, cost: Math.round(2e6 * Math.pow(me.fac.fan, 1.6)), max: me.fac.fan >= 5 },
    { k: "med", n: "Medical centre", d: "Fewer injuries, quicker recovery.", lvl: me.fac.med, cost: Math.round(2e6 * Math.pow(me.fac.med, 1.6)), max: me.fac.med >= 5 },
  ];
  const buy = (it) => { if (me.balance < it.cost) return toast(`You need ${money(it.cost)}.`); mut((n) => { const c = n.clubs[n.userId]; c.balance -= it.cost; c.builds.push({ k: it.k, done: n.day + (it.k === "cap" ? 4 : 3) }); }); toast("Construction started."); };
  return (<>
    <Card><div className="row"><Crest c={me} size={44} /><div className="grow"><b className="disp" style={{ fontSize: 18 }}>{me.stad}</b><div className="sm mut">{me.cap.toLocaleString()} seats · ticket {money(me.ticket)}</div></div></div></Card>
    {items.map((it) => { const busy = me.builds.find((b) => b.k === it.k); return (
      <Card key={it.k}><div className="row between"><div className="grow"><b>{it.n}{it.lvl ? ` · level ${it.lvl}` : ""}</b><div className="sm mut">{it.d}</div>{it.lvl && <div style={{ marginTop: 4, width: 120 }}><Bar v={it.lvl} max={5} /></div>}</div>
        <Btn sm disabled={!!busy || it.max} onClick={() => buy(it)}>{it.max ? "Maxed" : busy ? `Ready in ${Math.max(1, busy.done - g.day)}w` : money(it.cost)}</Btn></div></Card>); })}
    <Card><h3>Ticket price</h3><Stepper value={me.ticket} step={2} min={10} max={140} fmt={(v) => `£${v}`} onChange={(v) => mut((n) => { n.clubs[n.userId].ticket = v; })} /><div className="sm mut" style={{ marginTop: 6 }}>High prices raise income per fan but upset supporters.</div></Card>
  </>);
}
function Academy() {
  const { g, openPlayer } = useG(); const me = g.clubs[g.userId];
  const ys = squadOf(g, g.userId).filter((p) => p.youth).sort((a, b) => b.pot - a.pot);
  return (<>
    <Card><b>Academy level {me.fac.acad}</b><div className="sm mut">New intakes arrive twice a season. Youngsters develop quickly in training. Promote the best when they're ready.</div></Card>
    <Card><div className="plist">{ys.length === 0 && <div className="sm mut" style={{ padding: 8 }}>No youth players right now.</div>}
      {ys.map((p) => <PlayerRow key={p.id} p={p} onClick={() => openPlayer(p.id)} sub={`${p.age} yrs · peak ~${p.pot}`} right={<Stars pot={p.pot} />} />)}</div></Card>
  </>);
}
function Manager() {
  const { g, mut, toast, saveNow } = useG();
  const lvl = badgeLvl(g.mgr.xp), nxt = BADGES[lvl + 1]; const [lb, setLb] = useState(null); const [busy, setBusy] = useState(false);
  const loadLb = async () => {
    setBusy(true);
    try { const r = await window.storage.list("lb:", true); const out = []; for (const k of (r && r.keys) || []) { try { const v = await window.storage.get(k, true); if (v) out.push(JSON.parse(v.value)); } catch (e) {} } out.sort((a, b) => b.score - a.score); setLb(out); } catch (e) { setLb([]); }
    setBusy(false);
  };
  const publish = async () => {
    const me = g.clubs[g.userId]; const key = `lb:${g.mgr.name.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 20)}`;
    try { await window.storage.set(key, JSON.stringify({ mgr: g.mgr.name, club: me.name, season: g.season, xp: g.mgr.xp, trophies: g.mgr.trophies, score: Math.round(g.mgr.xp + g.mgr.trophies * 200), week: weekKey() }), true); toast("Published to the shared leaderboard."); loadLb(); } catch (e) { toast("Couldn't reach shared storage."); }
  };
  return (<>
    <Card>
      <div className="row between"><div><div className="xs mut">Manager</div><b className="disp" style={{ fontSize: 20 }}>{g.mgr.name}</b></div><span className="pill b">{BADGES[lvl].n}</span></div>
      <div style={{ margin: "10px 0 4px" }}><div className="row between sm"><span>Experience {g.mgr.xp}</span><span>{nxt ? `${nxt.n} at ${nxt.xp}` : "Top badge"}</span></div><Bar v={nxt ? g.mgr.xp - BADGES[lvl].xp : 1} max={nxt ? nxt.xp - BADGES[lvl].xp : 1} color="var(--lamp)" /></div>
      <div className="row between sm" style={{ marginTop: 8 }}><span>Manager reputation <b>{Math.round(g.mgr.rep)}</b></span><span>Trophies <b>{g.mgr.trophies}</b></span><span>Seasons <b>{g.mgr.seasons}</b></span></div>
    </Card>
    <Card><h3>Coaching badges</h3>{BADGES.slice(1).map((b, i) => <div key={b.n} className="row" style={{ padding: "5px 0", opacity: lvl >= i + 1 ? 1 : 0.5 }}><span>{lvl >= i + 1 ? "✅" : "🔒"}</span><div className="grow"><b className="sm">{b.n}</b> <span className="xs mut">{b.xp} xp</span><div className="xs mut">{b.perk}</div></div></div>)}</Card>
    <Card><h3>Club reputation</h3><div className="row between sm"><span>{g.clubs[g.userId].name}</span><b>{Math.round(g.clubs[g.userId].rep)}/100</b></div><Bar v={g.clubs[g.userId].rep} color="var(--blue)" />
      <div className="sm mut" style={{ marginTop: 6 }}>Reputation grows with league finish and trophies. It decides which players will sign for you and how big your crowds are.</div></Card>
    <Card><h3>Online</h3>
      <div className="sm mut" style={{ marginBottom: 8 }}>Publish your score to a shared leaderboard other managers can see. It shows your manager name, club and score. Scores are compared per season rather than head to head.</div>
      <div className="row"><Btn sm onClick={publish}>Publish my score</Btn><Btn sm kind="sec" onClick={loadLb} disabled={busy}>{busy ? "Loading…" : "Show leaderboard"}</Btn></div>
      {lb && (lb.length === 0 ? <div className="sm mut" style={{ marginTop: 8 }}>Nobody has published yet.</div> : lb.slice(0, 10).map((r, i) => <div key={i} className="row between sm" style={{ padding: "6px 0", borderTop: "1px solid #edf1f4" }}><span>{i + 1}. <b>{r.mgr}</b> <span className="mut">{r.club}</span></span><b>{r.score}</b></div>))}
    </Card>
    <Card><h3>Career</h3><div className="row"><Btn sm onClick={saveNow}>Save game</Btn></div>{g.history.length > 0 && <div style={{ marginTop: 8 }}>{g.history.map((h) => <div key={h.s} className="sm" style={{ padding: "4px 0" }}>Season {h.s}: {ord(h.pos)} with {h.pts} pts{h.trophies.length ? ` · 🏆 ${h.trophies.join(", ")}` : ""}</div>)}</div>}</Card>
  </>);
}
function ClubTab() {
  const [v, setV] = useState("fin");
  return (<><Seg opts={[["fin", "Finances"], ["stad", "Stadium"], ["acad", "Academy"], ["mgr", "Manager"]]} val={v} set={setV} />{v === "fin" && <Finance />}{v === "stad" && <Stadium />}{v === "acad" && <Academy />}{v === "mgr" && <Manager />}</>);
}

/* ------------------------------ COMPETITIONS ------------------------------ */
function Table({ tab, ids, g, hi }) {
  const order = sortTab(tab, ids);
  return (<table className="tbl"><thead><tr><th>#</th><th>Club</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th><th>Form</th></tr></thead><tbody>
    {order.map((id, i) => { const r = tab[id] || emptyRow(); const c = g.clubs[id]; return (<tr key={id} className={id === g.userId ? "me" : ""}><td>{i + 1}</td><td><span className="row" style={{ gap: 6 }}><Crest c={c} size={18} /><span style={{ whiteSpace: "nowrap" }}>{c.short}</span></span></td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td><td><b>{r.pts}</b></td><td><FormDots f={r.f} /></td></tr>); })}
  </tbody></table>);
}
const ResultLine = ({ g, r }) => (<div style={{ padding: "6px 0", borderTop: "1px solid #edf1f4" }}><div className="row between sm"><span style={{ width: "36%", textAlign: "right" }}>{g.clubs[r.h].short}</span><b className="tabnum">{r.hs}-{r.as}{r.pens ? ` (${r.pens[0]}-${r.pens[1]}p)` : ""}</b><span style={{ width: "36%" }}>{g.clubs[r.a].short}</span></div></div>);
function Comps() {
  const { g, openPlayer } = useG(); const [v, setV] = useState("lg");
  const sched = userSchedule(g);
  const Tie = ({ t }) => (<div className="row between sm" style={{ padding: "6px 0", borderTop: "1px solid #edf1f4", fontWeight: [t.h, t.a].includes(g.userId) ? 700 : 400 }}><span style={{ width: "38%", textAlign: "right" }}>{g.clubs[t.h].short}</span><span className="tabnum">{t.res ? `${t.res.hs}-${t.res.as}${t.res.pens ? ` (${t.res.pens[0]}-${t.res.pens[1]}p)` : ""}` : "v"}</span><span style={{ width: "38%" }}>{g.clubs[t.a].short}</span></div>);
  const resL = g.results.filter((r) => r.s === g.season).slice(-14).reverse();
  return (<>
    <Seg opts={[["lg", "League"], ["fx", "Fixtures"], ["cup", "Cup"], ["eu", "Continental"], ["aw", "Awards"]]} val={v} set={setV} />
    {v === "lg" && <><Card style={{ padding: 8 }}><Table tab={g.lg.tab} ids={g.clubIds} g={g} /></Card>
      <Card><h3>Latest results</h3>{resL.length === 0 && <div className="sm mut">No matches yet.</div>}{resL.map((r, i) => <ResultLine key={i} g={g} r={r} />)}</Card>
      <Card><h3>Top scorers</h3>{Object.values(g.players).filter((p) => g.clubIds.includes(p.clubId) && p.st.g > 0).sort((a, b) => b.st.g - a.st.g).slice(0, 5).map((p) => <button key={p.id} className="pr row between" style={{ width: "100%", padding: "6px 0" }} onClick={() => openPlayer(p.id)}><span className="sm">{p.name} <span className="mut">{g.clubs[p.clubId].short}</span></span><b>{p.st.g}</b></button>)}</Card></>}
    {v === "fx" && <Card><h3>Your schedule</h3>{sched.map((s) => <div key={s.d} className="row between" style={{ padding: "7px 0", borderTop: "1px solid #edf1f4" }}><div className="grow"><div className="sm b">{s.opp ? `${s.home ? "vs" : "at"} ${g.clubs[s.opp].name}` : s.future}</div><div className="xs mut">{s.label}</div></div>{s.res ? <b className="sm" style={{ color: (s.res.h === g.userId ? s.res.hs > s.res.as : s.res.as > s.res.hs) ? "var(--turf2)" : s.res.hs === s.res.as ? "#8a6d00" : "var(--red)" }}>{s.res.hs}-{s.res.as}</b> : s.now ? <span className="pill y">Next</span> : null}</div>)}</Card>}
    {v === "cup" && <>{g.cup.rounds.map((r, i) => <Card key={i}><h3>{r.name}</h3>{r.ties.map((t, j) => <Tie key={j} t={t} />)}{r.byes && <div className="xs mut" style={{ marginTop: 6 }}>Byes: {r.byes.map((id) => g.clubs[id].short).join(", ")}</div>}</Card>)}{g.cup.won && <div className="ok">🏆 Cup winners: {g.clubs[g.cup.won].name}</div>}</>}
    {v === "eu" && <>{!inEurope(g) && <div className="warn" style={{ marginBottom: 10 }}>{g.clubs[g.userId].name} didn't qualify. The top four in the league qualify each year.</div>}
      {g.eu.groups.map((q, i) => <Card key={i} style={{ padding: 8 }}><h3 style={{ padding: "4px 4px 0" }}>Group {"AB"[i]}</h3><Table tab={g.eu.tab} ids={q} g={g} /></Card>)}
      {(g.eu.ko.sf || g.eu.ko.f) && <Card><h3>Knockout</h3>{(g.eu.ko.sf || []).map((t, i) => <Tie key={i} t={t} />)}{(g.eu.ko.f || []).map((t, i) => <div key={i}><div className="xs mut" style={{ marginTop: 6 }}>Final</div><Tie t={t} /></div>)}</Card>}
      {g.eu.won && <div className="ok">🏆 Continental Cup winners: {g.clubs[g.eu.won].name}</div>}</>}
    {v === "aw" && <>{g.history.length === 0 && <Card><div className="sm mut">Awards are given at the end of each season: Manager, Player, Golden Boot, Playmaker and Young Player of the Season.</div></Card>}
      {g.summary && g.phase === "seasonEnd" && <AwardsCard a={g.summary.awards} />}
      {g.history.map((h) => <Card key={h.s}><b>Season {h.s}</b><div className="sm">League: {g.clubs[h.champ] ? g.clubs[h.champ].name : "–"} · Cup: {h.cup ? g.clubs[h.cup].short : "–"} · Continental: {h.eu ? g.clubs[h.eu].short : "–"}</div></Card>)}</>}
  </>);
}
function AwardsCard({ a }) {
  const rows = [["🧢 Manager of the Season", a.mgr], ["⭐ Player of the Season", a.pots], ["👟 Golden Boot", a.boot], ["🎯 Playmaker", a.assist], ["🌱 Young Player", a.young]];
  return (<Card><h3>Season awards</h3>{rows.map(([k, r]) => r && <div key={k} className="row between sm" style={{ padding: "6px 0", borderTop: "1px solid #edf1f4" }}><span>{k}</span><span style={{ textAlign: "right" }}><b>{r.n}</b><div className="xs mut">{r.c} · {r.v}</div></span></div>)}</Card>);
}

/* ------------------------------ MATCH DAY ------------------------------ */
function MatchDay({ close }) {
  const { g, mut, go } = useG(); const uf = userFixture(g); if (!uf) return null;
  const me = g.clubs[g.userId], home = uf.h === g.userId, opp = g.clubs[home ? uf.a : uf.h];
  const xi = validateXI(g, me); const bad = (me.tac.xi || []).some((id, i) => id !== xi[i]);
  const side = buildSide(g, g.userId, true); const st = calcStr(side); const os = calcStr(buildSide(g, opp.id, true));
  const tired = xi.map((id) => g.players[id]).filter((p) => p && p.fit < 70);
  const kick = (watch) => mut((n) => { const f = userFixture(n); const label = compLabel(n); const res = runMatch(n, f, false); advanceDay(n, res); if (watch) n.live = { res, label }; });
  const cmp = (l, a, b) => <div className="statrow"><b>{Math.round(a)}</b><div><div className="xs mut" style={{ textAlign: "center" }}>{l}</div><div className="split"><i style={{ width: `${(a / (a + b)) * 100}%`, background: me.color }} /><i style={{ width: `${(b / (a + b)) * 100}%`, background: opp.color }} /></div></div><b style={{ textAlign: "right" }}>{Math.round(b)}</b></div>;
  return (
    <Sheet title="Matchday" onClose={close}>
      <div className="score"><div className="row"><Crest c={g.clubs[uf.h]} size={34} /><b className="sm">{g.clubs[uf.h].name}</b></div><div className="sm mut">v</div><div className="row" style={{ justifyContent: "flex-end" }}><b className="sm" style={{ textAlign: "right" }}>{g.clubs[uf.a].name}</b><Crest c={g.clubs[uf.a]} size={34} /></div></div>
      <div className="sm mut" style={{ textAlign: "center", marginBottom: 8 }}>{compLabel(g)} · {g.clubs[uf.h].stad}</div>
      <Card>{cmp("Attack", st.A, os.A)}{cmp("Midfield", st.M, os.M)}{cmp("Defence", st.D, os.D)}<div className="xs mut" style={{ textAlign: "center" }}>You {me.tac.form} · {me.tac.style} · {me.tac.press} press</div></Card>
      {bad && <div className="warn" style={{ marginBottom: 8 }}>Some players in your lineup are unavailable. Replacements will be picked automatically.</div>}
      {tired.length > 0 && <div className="warn" style={{ marginBottom: 8 }}>Tired starters: {tired.map((p) => `${sur(p.name)} ${Math.round(p.fit)}%`).join(", ")}. Consider rotating.</div>}
      <Btn full onClick={() => go("tactics") || close()} kind="sec" style={{ marginBottom: 8 }}>Edit tactics</Btn>
      <div className="row"><Btn full onClick={() => { kick(true); }} kind="lamp">Kick off · watch</Btn><Btn full kind="sec" onClick={() => { kick(false); close(); }}>Quick result</Btn></div>
    </Sheet>
  );
}

/* ------------------------------ LIVE MATCH ------------------------------ */
const evIcon = { goal: "⚽", yellow: "🟨", red: "🟥", injury: "🩹", sub: "🔁", save: "🧤", post: "🥅", miss: "💨", block: "🛡️", pen: "🎯", corner: "🚩", ht: "⏸️", ft: "🏁", ko: "▶️", pens: "🎯", chat: "" };
function LiveMatch({ live, close }) {
  const { g, mut } = useG(); const res = live.res;
  const [t, setT] = useState(0), [speed, setSpeed] = useState(1), [cam, setCam] = useState("broadcast"), [rep, setRep] = useState(null), [ai, setAi] = useState(false), [over, setOver] = useState({}), [press, setPress] = useState(false);
  const done = t >= res.total;
  useEffect(() => { if (done || speed === 0) return; const id = setInterval(() => setT((x) => Math.min(res.total, x + 1)), speed === 1 ? 420 : speed === 2 ? 160 : 55); return () => clearInterval(id); }, [speed, done]);
  const vis = res.events.filter((e) => e.t <= t || (e.type === "pens" && done));
  const last = vis.length ? vis[vis.length - 1] : null; const sc = last ? last.sc : [0, 0];
  const lastAct = [...vis].reverse().find((e) => ["goal", "save", "miss", "post", "block"].includes(e.type));
  const lastGoal = [...vis].reverse().find((e) => e.type === "goal");
  const label = (x) => { const x1 = res.x1; return x <= 45 ? `${x}'` : x <= 45 + x1 ? `45+${x - 45}'` : x <= 90 + x1 ? `${x - x1}'` : `90+${x - 90 - x1}'`; };
  const colors = kitColors(g, res.ids);
  const possH = res.poss[0] / 100;
  useEffect(() => {
    if (!ai) return;
    const goals = res.events.filter((e) => e.type === "goal" && !over[e.id]);
    goals.forEach(async (e) => {
      try {
        const p = g.players[e.p], a = e.p2 ? g.players[e.p2] : null;
        const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 1000, messages: [{ role: "user", content: `Write ONE vivid, original football commentary line (max 22 words) for a goal. Scorer: ${sur(p.name)}${a ? `, assisted by ${sur(a.name)}` : ""}. Minute ${e.min}. Situation: ${e.sp}. Score now ${e.sc[0]}-${e.sc[1]} (${res.names[0]} v ${res.names[1]}). Reply with only the line.` }] }) });
        const d = await r.json(); const txt = (d.content || []).map((c) => c.text || "").join("").trim();
        if (txt) setOver((o) => ({ ...o, [e.id]: txt }));
      } catch (er) { /* fall back to built-in commentary */ }
    });
  }, [ai]);
  const rated = Object.keys(res.ratings).map((id) => ({ id, r: res.ratings[id], si: res.owner[id] })).sort((a, b) => b.r - a.r);
  const stat = (l, a, b) => <div className="statrow"><b>{a}</b><div><div className="xs mut" style={{ textAlign: "center" }}>{l}</div><div className="split"><i style={{ width: `${(a / Math.max(1, a + b)) * 100}%`, background: g.clubs[res.ids[0]].color }} /><i style={{ width: `${(b / Math.max(1, a + b)) * 100}%`, background: g.clubs[res.ids[1]].color }} /></div></div><b style={{ textAlign: "right" }}>{b}</b></div>;
  return (
    <div className="full-ov"><div className="main" style={{ paddingBottom: 30 }}>
      <div className="score"><div className="row"><Crest c={g.clubs[res.ids[0]]} size={34} /><b className="sm">{g.clubs[res.ids[0]].short}</b></div><div style={{ textAlign: "center" }}><div className="big tabnum">{sc[0]} - {sc[1]}</div><div className="xs" style={{ color: "var(--lamp)" }}>{done ? "Full time" : t === 0 ? "Kick-off" : label(t)}</div></div><div className="row" style={{ justifyContent: "flex-end" }}><b className="sm">{g.clubs[res.ids[1]].short}</b><Crest c={g.clubs[res.ids[1]]} size={34} /></div></div>
      <div className="m3d" role="img" aria-label="3D match view"><Match3D snap={res.snap} colors={colors} cam={cam} possH={possH} last={lastAct} replay={rep} /></div>
      <div className="seg" style={{ marginTop: 8 }}>{[["broadcast", "📺 Broadcast"], ["behind", "🥅 Behind goal"], ["chase", "🏃 Chase"], ["tactical", "🧭 Tactical"]].map(([k, l]) => <button key={k} className={cam === k ? "on" : ""} onClick={() => setCam(k)}>{l}</button>)}</div>
      <div className="row wrap" style={{ marginBottom: 8 }}>
        {!done && [[1, "1×"], [2, "3×"], [3, "8×"]].map(([s, l]) => <Btn key={s} sm kind={speed === s ? "" : "sec"} onClick={() => setSpeed(s)}>{l}</Btn>)}
        {!done && <Btn sm kind="sec" onClick={() => setSpeed(speed === 0 ? 1 : 0)}>{speed === 0 ? "Resume" : "Pause"}</Btn>}
        {!done && <Btn sm kind="sec" onClick={() => setT(res.total)}>Skip to end</Btn>}
        <Btn sm kind="lamp" disabled={!lastGoal} onClick={() => setRep({ k: Date.now(), ev: lastGoal })}>🎬 Replay goal</Btn>
      </div>
      <label className="xs mut row" style={{ marginBottom: 6 }}><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} style={{ width: 16, height: 16 }} /> Claude-written goal commentary (beta)</label>
      <Card>
        {vis.length === 0 && <div className="sm mut">Waiting for kick-off…</div>}
        {[...vis].reverse().map((e) => (e.type === "chat" && !e.text ? null : <div key={e.id} className={"comm" + (e.type === "goal" ? " goal" : e.type === "red" ? " red-c" : "")}><span className="mn">{e.type === "ko" ? "" : e.min + (e.min === "Pens" ? "" : "'")}</span><span>{evIcon[e.type]} {over[e.id] || e.text}{e.type === "goal" && e.p ? <span className="xs mut"> — {g.players[e.p] ? sur(g.players[e.p].name) : ""}</span> : null}</span></div>))}
      </Card>
      {done && <>
        <Card><h3>Match report</h3>{stat("Possession %", res.poss[0], res.poss[1])}{stat("Shots", res.stats[0].shots, res.stats[1].shots)}{stat("On target", res.stats[0].sot, res.stats[1].sot)}{stat("Corners", res.stats[0].corners, res.stats[1].corners)}{stat("Yellow cards", res.stats[0].yc, res.stats[1].yc)}
          {res.motm && g.players[res.motm] && <div className="ok" style={{ marginTop: 8 }}>⭐ Man of the match: <b>{g.players[res.motm].name}</b> ({res.ratings[res.motm]})</div>}
          <div style={{ marginTop: 8 }}>{rated.slice(0, 6).map((x) => { const p = g.players[x.id]; return p ? <div key={x.id} className="row between sm" style={{ padding: "3px 0" }}><span>{sur(p.name)} <span className="mut">{g.clubs[res.ids[x.si]].short}</span></span><b>{x.r}</b></div> : null; })}</div></Card>
        <div className="row"><Btn full kind="sec" onClick={() => setPress(true)}>🎤 Press conference</Btn><Btn full onClick={close}>Continue</Btn></div>
      </>}
      {press && <Press res={res} close={() => setPress(false)} />}
    </div></div>
  );
}

/* ------------------------------ PRESS ------------------------------ */
function Press({ res, close }) {
  const { g, mut, toast } = useG(); const [done, setDone] = useState(false);
  const si = res.ids[0] === g.userId ? 0 : 1; const gs = res.score[si], gc = res.score[1 - si];
  const star = res.motm && g.players[res.motm] && g.players[res.motm].clubId === g.userId ? g.players[res.motm] : null;
  const win = gs > gc, loss = gs < gc;
  const q = win ? { q: "A good win today. How do you assess the performance?", a: [["Praise the whole squad", { m: 3, f: 2, b: 0, h: "praises squad spirit" }], [star ? `Single out ${sur(star.name)}` : "Pile on the pressure for more", { m: 0, f: 1, b: 1, star: 8, h: star ? `hails ${sur(star.name)}` : "wants more" }], ["Say there's still plenty to improve", { m: -1, f: 0, b: 2, h: "demands higher standards" }]] }
    : loss ? { q: "A disappointing result. What went wrong?", a: [["Take responsibility", { m: 2, f: 1, b: 1, h: "takes the blame" }], ["Criticise the players' attitude", { m: -4, f: 0, b: 2, h: "slams his players" }], ["Blame the referee", { m: 2, f: -2, b: -2, h: "blames the officials" }]] }
      : { q: "A share of the points. Fair result?", a: [["A fair result", { m: 0, f: 0, b: 0, h: "accepts the draw" }], ["We should have won", { m: 2, f: 1, b: 0, h: "feels his side deserved more" }], ["We were lucky to get a point", { m: -2, f: 0, b: 1, h: "admits his side rode their luck" }]] };
  const pick1 = (a) => {
    const e = a[1];
    mut((n) => { squadOf(n, n.userId).forEach((p) => { p.morale = clamp(p.morale + e.m, 0, 100); }); if (e.star && n.players[res.motm]) n.players[res.motm].morale = clamp(n.players[res.motm].morale + e.star, 0, 100); n.fans = clamp(n.fans + e.f, 0, 100); n.board = clamp(n.board + e.b, 0, 100); n.mgr.xp += 5; news(n, "press", `${n.mgr.name} ${e.h}`, `"${a[0]}" — post-match press conference.`); });
    setDone(a[0]); toast("Press conference done.");
  };
  return (
    <Sheet title="Press conference" onClose={close}>
      <Card><div className="sm mut">Reporter</div><b>{q.q}</b></Card>
      {!done ? q.a.map((a) => <Btn key={a[0]} full kind="sec" style={{ marginBottom: 8, textAlign: "left" }} onClick={() => pick1(a)}>{a[0]}</Btn>) : <><div className="ok">You answered: “{done}”. The papers will run with it tomorrow.</div><Btn full style={{ marginTop: 8 }} onClick={close}>Done</Btn></>}
    </Sheet>
  );
}

/* ------------------------------ SEASON END / SACKED ------------------------------ */
function SeasonEnd() {
  const { g, mut } = useG(); const s = g.summary; const me = g.clubs[g.userId];
  const take = (id) => mut((n) => { n.userId = id; n.board = 60; n.fans = 60; n.scouts = []; n.offers = []; n.ledger = []; nextSeason(n); news(n, "board", `You are the new boss of ${n.clubs[id].name}`, "A fresh challenge begins."); });
  return (
    <div className="full-ov"><div className="main">
      <div className="hero"><div className="pitchline" /><div className="sm mut">Season {s.s} complete</div><h2>{s.pos === 1 ? "Champions!" : `Finished ${ord(s.pos)}`}</h2><div className="sm">{s.verdict} (expected {ord(s.exp)}) · {s.row.pts} pts</div>{s.trophies.length > 0 && <div style={{ marginTop: 6 }}>🏆 {s.trophies.join(" · ")}</div>}</div>
      <Card style={{ padding: 8 }}><Table tab={g.lg.tab} ids={g.clubIds} g={g} /></Card>
      <Card><div className="row between sm"><span>Prize money</span><b style={{ color: "var(--turf2)" }}>+{money(s.prize)}</b></div><div className="row between sm"><span>Board confidence</span><b>{Math.round(g.board)}</b></div><div className="row between sm"><span>Cup</span><b>{s.cup ? g.clubs[s.cup].name : "–"}</b></div><div className="row between sm"><span>Continental Cup</span><b>{s.eu ? g.clubs[s.eu].name : "–"}</b></div></Card>
      <AwardsCard a={s.awards} />
      {s.jobs.length > 0 && <Card><h3>Job offers</h3><div className="sm mut" style={{ marginBottom: 6 }}>Your reputation has bigger clubs calling.</div>{s.jobs.map((id) => <div key={id} className="row between" style={{ padding: "6px 0" }}><div className="row"><Crest c={g.clubs[id]} size={30} /><div><b className="sm">{g.clubs[id].name}</b><div className="xs mut">Reputation {Math.round(g.clubs[id].rep)}</div></div></div><Btn sm kind="lamp" onClick={() => take(id)}>Accept job</Btn></div>)}</Card>}
      <Btn full onClick={() => mut((n) => nextSeason(n))}>Start season {s.s + 1} with {me.name}</Btn>
    </div></div>
  );
}
function Sacked() {
  const { g, mut } = useG();
  const opts = [...g.clubIds].filter((c) => c !== g.userId).sort((a, b) => g.clubs[a].rep - g.clubs[b].rep).slice(0, 3);
  const take = (id) => mut((n) => { n.userId = id; n.board = 55; n.fans = 55; n.scouts = []; n.offers = []; n.sacked = null; n.mgr.rep = Math.max(5, n.mgr.rep - 8); n.ledger = []; news(n, "board", `Appointed at ${n.clubs[id].name}`, "A chance to rebuild your reputation."); n.clubs[id].tac.xi = []; });
  return (
    <Sheet title="You've been sacked" onClose={() => {}}>
      <div className="err" style={{ marginBottom: 10 }}>The board lost faith after a run of poor results. Your reputation takes a hit, but these clubs will still have you.</div>
      {opts.map((id) => <Card key={id}><div className="row between"><div className="row"><Crest c={g.clubs[id]} size={34} /><div><b>{g.clubs[id].name}</b><div className="xs mut">Reputation {Math.round(g.clubs[id].rep)}</div></div></div><Btn sm onClick={() => take(id)}>Take over</Btn></div></Card>)}
    </Sheet>
  );
}

/* ------------------------------ ROOT ------------------------------ */
const TABS = [["home", "🏠", "Home"], ["squad", "👥", "Squad"], ["tactics", "📋", "Tactics"], ["transfers", "🔁", "Market"], ["club", "🏟️", "Club"], ["comps", "🏆", "Table"]];
export default function App() {
  const [g, setG] = useState(null); const [hasSave, setHasSave] = useState(false);
  const [tab, setTab] = useState("home"); const [ov, setOv] = useState(null); const [sel, setSel] = useState(null); const [neg, setNeg] = useState(null); const [msg, setMsg] = useState(null);
  useEffect(() => { loadGame().then((s) => setHasSave(!!s)); }, []);
  const mut = useCallback((fn) => setG((p) => { const n = structuredClone(p); fn(n); return n; }), []);
  const toast = useCallback((m) => { setMsg(m); setTimeout(() => setMsg(null), 2400); }, []);
  const go = useCallback((t) => { setTab(t); window.scrollTo && window.scrollTo(0, 0); }, []);
  const saveNow = useCallback(async () => { if (!g) return; const ok = await saveGame(g); toast(ok ? "Game saved." : "Saving isn't available here."); }, [g, toast]);
  useEffect(() => { if (g && g.day >= 0 && !g.live) saveGame(g); }, [g && g.day, g && g.season, g && g.userId]);
  useEffect(() => { if (g && g.live && ov === "matchday") setOv(null); }, [g && g.live]);
  const ctx = useMemo(() => ({ g, mut, toast, go, setOv, openPlayer: setSel, setNeg, saveNow }), [g, mut, toast, go, saveNow]);
  if (!g) return (<div className="tl"><style>{CSS}</style><StartScreen hasSave={hasSave} onLoad={async () => { const s = await loadGame(); if (s) setG(s); }} onStart={(o) => setG(newGame(o))} /></div>);
  const me = g.clubs[g.userId];
  return (
    <Ctx.Provider value={ctx}>
      <div className="tl"><style>{CSS}</style>
        <header className="top"><Crest c={me} size={30} /><div className="grow"><div className="b" style={{ lineHeight: 1.1 }}>{me.name}</div><div className="xs mut">{g.mgr.name} · S{g.season} · wk {Math.min(g.day + 1, g.cal.length)}/{g.cal.length}</div></div><div style={{ textAlign: "right" }}><div className="b">{money(me.balance)}</div><div className="xs mut">balance</div></div></header>
        <main className="main">
          {tab === "home" && <Home />}{tab === "squad" && <Squad />}{tab === "tactics" && <Tactics />}{tab === "transfers" && <Transfers />}{tab === "club" && <ClubTab />}{tab === "comps" && <Comps />}
        </main>
        <nav className="nav" aria-label="Main">{TABS.map(([k, ic, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><span>{ic}</span>{l}</button>)}</nav>
        {sel && <PlayerSheet id={sel} close={() => setSel(null)} />}
        {neg && <Negotiation neg={neg} close={() => setNeg(null)} />}
        {ov === "matchday" && !g.live && <MatchDay close={() => setOv(null)} />}
        {g.live && <LiveMatch key={g.live.res.events.length + "-" + g.day} live={g.live} close={() => mut((n) => { n.live = null; })} />}
        {!g.live && g.phase === "seasonEnd" && <SeasonEnd />}
        {!g.live && g.phase === "play" && g.sacked && <Sacked />}
        {msg && <div className="toast" role="status">{msg}</div>}
      </div>
    </Ctx.Provider>
  );
}
