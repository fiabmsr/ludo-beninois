// !fiab : Moteur pur des 12 règles béninoises, géométrie du plateau et IA tactique

function lireCouleurCss(nomVar) {
  return getComputedStyle(document.documentElement).getPropertyValue(nomVar).trim();
}

function construireCouleurs() {
  return [
    { id: 0, nom: 'Vert',  hex: lireCouleurCss('--couleur-vert'),  clair: lireCouleurCss('--couleur-vert-clair'),  depart: 0,  entree: 50, maison: [0, 0] },
    { id: 1, nom: 'Jaune', hex: lireCouleurCss('--couleur-jaune'), clair: lireCouleurCss('--couleur-jaune-clair'), depart: 13, entree: 11, maison: [0, 9] },
    { id: 2, nom: 'Bleu',  hex: lireCouleurCss('--couleur-bleu'),  clair: lireCouleurCss('--couleur-bleu-clair'),  depart: 26, entree: 24, maison: [9, 9] },
    { id: 3, nom: 'Rouge', hex: lireCouleurCss('--couleur-rouge'), clair: lireCouleurCss('--couleur-rouge-clair'), depart: 39, entree: 37, maison: [9, 0] }
  ];
}

const PISTE = [
  [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],[6,9],[6,10],[6,11],[6,12],[6,13],[6,14],[7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],[9,8],[10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0]
];

const COULOIRS = {
  0: [[7,1],[7,2],[7,3],[7,4],[7,5]],     1: [[1,7],[2,7],[3,7],[4,7],[5,7]],
  2: [[7,13],[7,12],[7,11],[7,10],[7,9]], 3: [[13,7],[12,7],[11,7],[10,7],[9,7]]
};

const PLACES_MAISON = {
  0: [[1.7,1.7],[1.7,3.3],[3.3,1.7],[3.3,3.3]],     1: [[1.7,10.7],[1.7,12.3],[3.3,10.7],[3.3,12.3]],
  2: [[10.7,10.7],[10.7,12.3],[12.3,10.7],[12.3,12.3]], 3: [[10.7,1.7],[10.7,3.3],[12.3,1.7],[12.3,3.3]]
};

const PLACES_CENTRE = {
  0: [[6.45,6.38],[7,6.38],[7.55,6.38],[8.1,6.38]], 1: [[6.38,6.45],[6.38,7],[6.38,7.55],[6.38,8.1]],
  2: [[6.45,8.62],[7,8.62],[7.55,8.62],[8.1,8.62]], 3: [[8.62,6.45],[8.62,7],[8.62,7.55],[8.62,8.1]]
};

const PROPRIO_DEPART = { 0: 0, 13: 1, 26: 2, 39: 3 };

// !fiab : Tirage sans biais modulo via crypto.getRandomValues
function deAleatoire() {
  if (window.crypto && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    const limite = Math.floor(0x100000000 / 6) * 6;
    let val = 0;
    do { crypto.getRandomValues(buf); val = buf[0]; } while (val >= limite);
    return (val % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

function genererCodeSalle(longueur = 8) {
  // !fiab : 32 caractères sans ambiguïté (0/O, 1/I/L exclus)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(longueur);
  crypto.getRandomValues(buf);
  return Array.from(buf, b => chars[b % chars.length]).join('');
}

function normaliserCodeSalle(code) {
  return String(code ?? '').trim().replace(/[\s-]+/g, '').toUpperCase();
}

function formaterCodeSalle(code) {
  const propre = normaliserCodeSalle(code);
  return propre.length === 8 ? `${propre.slice(0, 4)}-${propre.slice(4)}` : propre;
}

const copierPions = (p) => p.map(x => ({ ...x }));
const pionsSurPiste = (p, pos) => p.filter(x => x.zone === 'piste' && x.pos === pos);
const pionsSurCouloir = (p, proprio, rang) => p.filter(x =>
  (x.zone === 'couloir' && x.joueur === proprio && x.rang === rang) ||
  (x.zone === 'couloir_adverse' && x.couloirDe === proprio && x.rang === rang)
);
const restants = (p, j) => p.filter(x => x.joueur === j && x.zone !== 'fini').length;

function estBarrage(p, pos, sauf = -1) {
  // !fiab : Règle 10, barrage autorisé sur son propre départ, interdit sur un départ adverse
  const proprioDepart = PROPRIO_DEPART[pos];
  const compte = {};
  for (const x of pionsSurPiste(p, pos)) {
    if (x.joueur === sauf) continue;
    if (proprioDepart !== undefined && x.joueur !== proprioDepart) continue;
    compte[x.joueur] = (compte[x.joueur] || 0) + 1;
  }
  for (const [j, n] of Object.entries(compte)) if (n >= 2) return { joueur: Number(j), n };
  return null;
}

function estBarrageCouloir(p, proprio, rang, sauf = -1) {
  // !fiab : Seul le propriétaire du couloir peut y former un barrage
  if (proprio === sauf || rang < 0 || rang >= 5) return null;
  const n = p.filter(x => x.zone === 'couloir' && x.joueur === proprio && x.rang === rang).length;
  return n >= 2 ? { joueur: proprio, n } : null;
}

function cheminBloque(p, _j, depart, pas, sens) {
  // !fiab : Impossible de sauter un barrage (adverse ou le sien)
  for (let s = 1; s < pas; s++) if (estBarrage(p, (depart + sens * s + 52) % 52)) return true;
  return false;
}

function cheminCouloirBloque(p, proprio, rangDepart, rangCible) {
  const pas = rangCible > rangDepart ? 1 : -1;
  for (let r = rangDepart + pas; r !== rangCible; r += pas) {
    if (estBarrageCouloir(p, proprio, r)) return true;
  }
  return false;
}

function reculDepuisCouloir(p, j, pion, pas, consommeDeux, couleurs) {
  if (pas <= pion.rang) {
    const dest = pion.rang - pas;
    if (cheminCouloirBloque(p, j, pion.rang, dest)) return null;
    const ennemis = pionsSurCouloir(p, j, dest).filter(e => e.joueur !== j);
    return ennemis.length ? { type: 'couloir', pionId: pion.id, pas, destRang: dest, consommeDeux, capture: true, sens: -1, victimes: ennemis.map(e => e.id) } : null;
  }
  if (cheminCouloirBloque(p, j, pion.rang, -1)) return null;
  const entree = couleurs[j].entree, apres = pas - pion.rang - 1, dest = (entree - apres + 52) % 52;
  if (apres > 0 && (estBarrage(p, entree) || cheminBloque(p, j, entree, apres, -1))) return null;
  if (estBarrage(p, dest, j)) return null;
  const ennemis = pionsSurPiste(p, dest).filter(e => e.joueur !== j);
  return ennemis.length ? { type: 'reculer', pionId: pion.id, pas, destPos: dest, consommeDeux, capture: true, sens: -1, victimes: ennemis.map(e => e.id) } : null;
}

function reculVersCouloir(p, j, pion, pas, consommeDeux, joueursActifs, couleurs) {
  // !fiab : Recul depuis la piste vers son propre couloir ou un couloir adverse pour capturer
  const coups = [];
  for (const cible of joueursActifs) {
    const entree = couleurs[cible].entree;
    const distRecul = (pion.pos - entree + 52) % 52;
    if (distRecul === 0 || distRecul >= pas) continue;
    const rang = pas - distRecul - 1;
    if (rang < 0 || rang >= 5) continue;
    if (cheminBloque(p, j, pion.pos, distRecul, -1) || estBarrage(p, entree)) continue;
    if (cheminCouloirBloque(p, cible, -1, rang) || estBarrageCouloir(p, cible, rang, j)) continue;
    if (cible !== j && pionsSurCouloir(p, cible, rang).some(x => x.joueur === j)) continue;
    const ennemis = pionsSurCouloir(p, cible, rang).filter(e => e.joueur !== j);
    if (!ennemis.length) continue;
    if (cible === j) {
      coups.push({ type: 'couloir', pionId: pion.id, pas, destRang: rang, consommeDeux, capture: true, sens: -1, victimes: ennemis.map(e => e.id) });
    } else {
      coups.push({ type: 'incursion', pionId: pion.id, pas, cibleCouloir: cible, destRang: rang, consommeDeux, capture: true, sens: -1, victimes: ennemis.map(e => e.id) });
    }
  }
  return coups;
}

function capturesDansCouloirAdverse(p, j, pion, pas, consommeDeux, sensPrev) {
  // !fiab : Un pion dans un couloir ennemi ne bouge dedans que pour capturer (sans y faire de barrage)
  const coups = [];
  const proprio = pion.couloirDe;
  for (const sens of [1, -1]) {
    if (sens === 1 && sensPrev === -1) continue;
    if (sens === -1 && sensPrev === 1) continue;
    const dest = pion.rang + sens * pas;
    if (dest < 0 || dest >= 5) continue;
    if (cheminCouloirBloque(p, proprio, pion.rang, dest) || estBarrageCouloir(p, proprio, dest, j)) continue;
    if (pionsSurCouloir(p, proprio, dest).some(x => x.joueur === j)) continue;
    const ennemis = pionsSurCouloir(p, proprio, dest).filter(e => e.joueur !== j);
    if (ennemis.length) {
      coups.push({ type: 'incursion', pionId: pion.id, pas, cibleCouloir: proprio, destRang: dest, consommeDeux, capture: true, sens, victimes: ennemis.map(e => e.id) });
    }
  }
  return coups;
}

function coupsBruts(p, j, val, doubleSixDispo, sensMap, joueursActifs, couleurs) {
  const coups = [];
  for (const pion of p.filter(x => x.joueur === j)) {
    const sensPrev = sensMap[pion.id] || 0;
    if (pion.zone === 'prison' && val === 6) {
      coups.push({ type: 'rapatrier', pionId: pion.id, pas: 6, sens: 0 });
    } else if (pion.zone === 'maison' && val === 6) {
      // !fiab : sens=0 pour qu'un pion qui vient de sortir sur 6 puisse capturer derrière avec l'autre dé
      const dep = couleurs[j].depart, ennemis = pionsSurPiste(p, dep).filter(e => e.joueur !== j);
      coups.push({ type: 'sortir', pionId: pion.id, pas: 6, destPos: dep, sens: 0, capture: ennemis.length > 0, victimes: ennemis.map(e => e.id) });
    } else if (pion.zone === 'couloir_adverse') {
      if (doubleSixDispo) {
        const sortie = couleurs[pion.couloirDe].entree;
        if (!estBarrage(p, sortie, j)) {
          const ennemis = pionsSurPiste(p, sortie).filter(e => e.joueur !== j);
          coups.push({ type: 'sortir_adverse', pionId: pion.id, pas: 6, destPos: sortie, consommeDeux: true, finSansBonus: true, sens: 0, capture: ennemis.length > 0, victimes: ennemis.map(e => e.id) });
        }
      }
      coups.push(...capturesDansCouloirAdverse(p, j, pion, val, false, sensPrev));
    } else if (pion.zone === 'couloir') {
      if (sensPrev !== -1) {
        const cible = pion.rang + val;
        if (cible < 5 && !cheminCouloirBloque(p, j, pion.rang, cible)) {
          const ennemis = pionsSurCouloir(p, j, cible).filter(e => e.joueur !== j);
          coups.push({ type: 'couloir', pionId: pion.id, pas: val, destRang: cible, sens: 1, capture: ennemis.length > 0, victimes: ennemis.map(e => e.id) });
        } else if (cible === 5 && !cheminCouloirBloque(p, j, pion.rang, 5)) {
          coups.push({ type: 'finir', pionId: pion.id, pas: val, sens: 1 });
        }
      }
      if (sensPrev !== 1) {
        const r = reculDepuisCouloir(p, j, pion, val, false, couleurs);
        if (r) coups.push(r);
      }
    } else if (pion.zone === 'piste') {
      const entree = couleurs[j].entree, dist = (entree - pion.pos + 52) % 52;
      if (sensPrev !== -1) {
        if (dist < val) {
          const rang = val - dist - 1;
          if (!cheminBloque(p, j, pion.pos, dist + 1, 1) && !(dist > 0 && estBarrage(p, entree))) {
            if (rang < 5 && !cheminCouloirBloque(p, j, -1, rang)) {
              const ennemis = pionsSurCouloir(p, j, rang).filter(e => e.joueur !== j);
              coups.push({ type: 'couloir', pionId: pion.id, pas: val, destRang: rang, sens: 1, capture: ennemis.length > 0, victimes: ennemis.map(e => e.id) });
            } else if (rang === 5 && !cheminCouloirBloque(p, j, -1, 5)) {
              coups.push({ type: 'finir', pionId: pion.id, pas: val, sens: 1 });
            }
          }
        } else {
          const dest = (pion.pos + val) % 52;
          if (!cheminBloque(p, j, pion.pos, val, 1) && !estBarrage(p, dest, j)) {
            const ennemis = pionsSurPiste(p, dest).filter(e => e.joueur !== j);
            coups.push({ type: 'avancer', pionId: pion.id, pas: val, destPos: dest, sens: 1, capture: ennemis.length > 0, victimes: ennemis.map(e => e.id) });
          }
        }
        // !fiab : Règle 8, incursion dans le couloir final d'un adversaire uniquement pour capturer (sans barrage)
        for (const adv of joueursActifs) {
          if (adv === j) continue;
          const eAdv = couleurs[adv].entree, dAdv = (eAdv - pion.pos + 52) % 52;
          if (dAdv < val) {
            const rAdv = val - dAdv - 1;
            if (rAdv >= 0 && rAdv < 5 && !cheminBloque(p, j, pion.pos, dAdv + 1, 1) && !(dAdv > 0 && estBarrage(p, eAdv))) {
              if (!cheminCouloirBloque(p, adv, -1, rAdv) && !estBarrageCouloir(p, adv, rAdv, j)) {
                if (!pionsSurCouloir(p, adv, rAdv).some(x => x.joueur === j)) {
                  const cibles = pionsSurCouloir(p, adv, rAdv).filter(e => e.joueur !== j);
                  if (cibles.length > 0) coups.push({ type: 'incursion', pionId: pion.id, pas: val, cibleCouloir: adv, destRang: rAdv, sens: 1, capture: true, victimes: cibles.map(e => e.id) });
                }
              }
            }
          }
        }
      }
      if (sensPrev !== 1) {
        const destArr = (pion.pos - val + 52) % 52;
        if (!cheminBloque(p, j, pion.pos, val, -1) && !estBarrage(p, destArr, j)) {
          const ennemis = pionsSurPiste(p, destArr).filter(e => e.joueur !== j);
          if (ennemis.length) coups.push({ type: 'reculer', pionId: pion.id, pas: val, destPos: destArr, sens: -1, capture: true, victimes: ennemis.map(e => e.id) });
        }
        coups.push(...reculVersCouloir(p, j, pion, val, false, joueursActifs, couleurs));
      }
    }
  }
  return coups;
}

function coupsSpeciauxDeuxDes(etatJeu, j, couleurs) {
  const coups = [];
  if (etatJeu.utilises[0] || etatJeu.utilises[1]) return coups;
  const [d0, d1] = etatJeu.des, somme = d0 + d1, p = etatJeu.pions;
  for (const pion of p.filter(x => x.joueur === j)) {
    const sensPrev = etatJeu.sensTour[pion.id] || 0;
    if (pion.zone === 'couloir_adverse') {
      coups.push(...capturesDansCouloirAdverse(p, j, pion, somme, true, sensPrev));
      continue;
    }
    if (sensPrev === 1) continue;
    if (pion.zone === 'piste') {
      const dest = (pion.pos - somme + 52) % 52;
      if (!cheminBloque(p, j, pion.pos, somme, -1) && !estBarrage(p, dest, j)) {
        const ennemis = pionsSurPiste(p, dest).filter(e => e.joueur !== j);
        if (ennemis.length) coups.push({ type: 'reculer', pionId: pion.id, pas: somme, destPos: dest, consommeDeux: true, capture: true, sens: -1, victimes: ennemis.map(e => e.id) });
      }
      coups.push(...reculVersCouloir(p, j, pion, somme, true, etatJeu.joueurs, couleurs));
    } else if (pion.zone === 'couloir') {
      const r = reculDepuisCouloir(p, j, pion, somme, true, couleurs);
      if (r) coups.push(r);
    }
    if (etatJeu.chargeBarrage >= 2 && pion.zone === 'piste') {
      const essais = [[somme, 2]];
      if ((d0 === 6 || d1 === 6) && !(d0 === 6 && d1 === 6)) essais.push([d0 === 6 ? d1 : d0, 3]);
      for (const [pas, taille] of essais) {
        for (const sens of [1, -1]) {
          const dest = (pion.pos + sens * pas + 52) % 52, bar = estBarrage(p, dest, j);
          if (bar && bar.n === taille && !cheminBloque(p, j, pion.pos, pas, sens)) {
            const victimes = pionsSurPiste(p, dest).filter(e => e.joueur === bar.joueur).map(e => e.id);
            coups.push({ type: 'casser_barrage', pionId: pion.id, pas, destPos: dest, consommeDeux: true, capture: true, sens, victimes });
          }
        }
      }
    }
  }
  return coups;
}

function appliquerCoup(pions, j, c) {
  const next = copierPions(pions), pion = next.find(x => x.id === c.pionId);
  for (const vid of (c.victimes || [])) {
    const v = next.find(x => x.id === vid);
    if (v) Object.assign(v, { zone: 'prison', geolier: j, pos: -1, rang: -1, couloirDe: -1 });
  }
  if (c.type === 'rapatrier') Object.assign(pion, { zone: 'maison', geolier: -1 });
  else if (['sortir','sortir_adverse','avancer','reculer','casser_barrage'].includes(c.type)) Object.assign(pion, { zone: 'piste', pos: c.destPos, rang: -1, couloirDe: -1 });
  else if (c.type === 'couloir') Object.assign(pion, { zone: 'couloir', pos: -1, rang: c.destRang, couloirDe: j });
  else if (c.type === 'incursion') Object.assign(pion, { zone: 'couloir_adverse', pos: -1, rang: c.destRang, couloirDe: c.cibleCouloir });
  else if (c.type === 'finir') Object.assign(pion, { zone: 'fini', pos: -1, rang: 5, couloirDe: j });
  return next;
}

function evaluerPlateau(pions, j, couleurs) {
  let score = 0;
  const miens = pions.filter(x => x.joueur === j), ennemis = pions.filter(x => x.joueur !== j);
  for (const x of miens) {
    if (x.zone === 'fini') score += 220;
    else if (x.zone === 'couloir') score += 135 + x.rang * 14;
    else if (x.zone === 'piste') {
      const prog = 51 - ((couleurs[j].entree - x.pos + 52) % 52);
      score += 38 + prog * 1.65;
      const bar = estBarrage(pions, x.pos);
      if (bar && bar.joueur === j) score += 24;
      else {
        let danger = 0;
        for (const e of ennemis) if (e.zone === 'piste') {
          const der = (x.pos - e.pos + 52) % 52, dev = (e.pos - x.pos + 52) % 52;
          if (der >= 1 && der <= 6) danger += 26; else if (der <= 12) danger += 10;
          if (dev >= 1 && dev <= 6) danger += 20;
        }
        score -= danger * (0.7 + prog / 60);
      }
    } else if (x.zone === 'prison') score -= 45;
    else if (x.zone === 'couloir_adverse') score -= 25;
  }
  for (const e of ennemis) {
    if (e.zone === 'prison') score += 65;
    else if (e.zone === 'couloir') score -= 45 + e.rang * 8;
    else if (e.zone === 'fini') score -= 90;
  }
  return score;
}
