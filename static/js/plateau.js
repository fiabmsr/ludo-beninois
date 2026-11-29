// !fiab : Dessin du plateau sur Canvas

const cacheFondPlateau = {
  toile: null,
  cle: ''
};

function metriquesToile(toile) {
  const taille = toile.width;
  const marge = taille * 0.016;
  const grille = taille - marge * 2;
  return { taille, marge, grille, casePx: grille / 15 };
}

function posEcran(toile, etatJeu, couleurs, pion) {
  const { marge, casePx } = metriquesToile(toile);

  if (pion.zone === 'maison') {
    const [r, c] = PLACES_MAISON[pion.joueur][pion.slot];
    return { x: marge + (c + 0.5) * casePx, y: marge + (r + 0.5) * casePx };
  }

  if (pion.zone === 'prison') {
    const [mr, mc] = couleurs[pion.geolier].maison;
    const pris = etatJeu.pions.filter(x => x.zone === 'prison' && x.geolier === pion.geolier);
    const decal = (pris.indexOf(pion) % 4) * 1.2;
    return { x: marge + (mc + 1.2 + decal) * casePx, y: marge + (mr + 5.35) * casePx };
  }

  if (pion.zone === 'piste') {
    const [r, c] = PISTE[pion.pos];
    const grp = pionsSurPiste(etatJeu.pions, pion.pos);
    const decalages = [[0, 0], [-0.17, -0.17], [0.17, 0.17], [-0.17, 0.17], [0.17, -0.17]];
    const [ox, oy] = grp.length > 1 ? decalages[grp.indexOf(pion) % 5] : [0, 0];
    return { x: marge + (c + 0.5 + ox) * casePx, y: marge + (r + 0.5 + oy) * casePx };
  }

  const proprio = pion.zone === 'couloir' ? pion.joueur : pion.couloirDe;
  const [r, c] = COULOIRS[proprio][pion.rang];
  const grp = pionsSurCouloir(etatJeu.pions, proprio, pion.rang);
  const decalages = [[0, 0], [-0.17, -0.17], [0.17, 0.17], [-0.17, 0.17], [0.17, -0.17]];
  const [ox, oy] = grp.length > 1 ? decalages[grp.indexOf(pion) % 5] : [0, 0];
  return { x: marge + (c + 0.5 + ox) * casePx, y: marge + (r + 0.5 + oy) * casePx };
}

function pionDansCase(pion, row, col) {
  if (pion.zone === 'piste') {
    const [r, c] = PISTE[pion.pos];
    return r === row && c === col;
  }
  if (pion.zone === 'couloir' || pion.zone === 'couloir_adverse') {
    const proprio = pion.zone === 'couloir' ? pion.joueur : pion.couloirDe;
    const [r, c] = COULOIRS[proprio][pion.rang];
    return r === row && c === col;
  }
  return false;
}

function dessinerFleche(ctx, largeur, x1, y1, x2, y2, l) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const ligne = lireCouleurCss('--ligne-grille');
  ctx.save();
  ctx.strokeStyle = ligne;
  ctx.fillStyle = ligne;
  ctx.lineWidth = Math.max(1.5, largeur * 0.0026);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // !fiab : Pointe de la flèche
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - l * Math.cos(a - 0.5), y2 - l * Math.sin(a - 0.5));
  ctx.lineTo(x2 - l * 0.65 * Math.cos(a), y2 - l * 0.65 * Math.sin(a));
  ctx.lineTo(x2 - l * Math.cos(a + 0.5), y2 - l * Math.sin(a + 0.5));
  ctx.closePath();
  ctx.fill();

  // !fiab : Base de la flèche
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - l * 0.55 * Math.cos(a - 0.55), y1 - l * 0.55 * Math.sin(a - 0.55));
  ctx.lineTo(x1 + l * 0.45 * Math.cos(a), y1 + l * 0.45 * Math.sin(a));
  ctx.lineTo(x1 - l * 0.55 * Math.cos(a + 0.55), y1 - l * 0.55 * Math.sin(a + 0.55));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// !fiab : Fond fixe du plateau mis en cache
function obtenirFondStatique(toile, etatJeu, couleurs, nbQuarts = 0) {
  const cle = `${toile.width}|${etatJeu.joueurs.join(',')}|${nbQuarts}`;
  if (cacheFondPlateau.toile && cacheFondPlateau.cle === cle) {
    return cacheFondPlateau.toile;
  }

  const fond = document.createElement('canvas');
  fond.width = toile.width;
  fond.height = toile.height;
  const ctx = fond.getContext('2d');
  const { taille, marge, grille, casePx } = metriquesToile(fond);

  const ligne = lireCouleurCss('--ligne-grille');
  const fondCadre = lireCouleurCss('--cadre-plateau');
  const surface = lireCouleurCss('--surface');
  const inactif = lireCouleurCss('--inactif');

  ctx.fillStyle = fondCadre;
  ctx.fillRect(0, 0, taille, taille);
  const bord = taille * 0.011;
  ctx.fillStyle = surface;
  ctx.fillRect(bord, bord, taille - bord * 2, taille - bord * 2);

  for (const col of couleurs) {
    ctx.fillStyle = col.hex;
    for (const [r, c] of COULOIRS[col.id]) {
      ctx.fillRect(marge + c * casePx, marge + r * casePx, casePx, casePx);
    }
    const [sr, sc] = PISTE[col.depart];
    ctx.fillRect(marge + sc * casePx, marge + sr * casePx, casePx, casePx);
  }

  ctx.strokeStyle = ligne;
  ctx.lineWidth = Math.max(1.2, taille * 0.002);
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const horsPiste =
        (r < 6 && c < 6) ||
        (r < 6 && c > 8) ||
        (r > 8 && c < 6) ||
        (r > 8 && c > 8) ||
        (r >= 6 && r <= 8 && c >= 6 && c <= 8);
      if (!horsPiste) {
        ctx.strokeRect(marge + c * casePx, marge + r * casePx, casePx, casePx);
      }
    }
  }

  for (const col of couleurs) {
    const [mr, mc] = col.maison;
    const x = marge + mc * casePx;
    const y = marge + mr * casePx;
    const w = 6 * casePx;

    ctx.fillStyle = col.hex;
    ctx.fillRect(x, y, w, w);
    ctx.strokeStyle = ligne;
    ctx.lineWidth = Math.max(1.5, taille * 0.0025);
    ctx.strokeRect(x, y, w, w);

    ctx.beginPath();
    ctx.roundRect(x + casePx * 0.65, y + casePx * 0.65, casePx * 4.7, casePx * 4.25, casePx * 0.65);
    ctx.fillStyle = etatJeu.joueurs.includes(col.id) ? surface : inactif;
    ctx.fill();

    for (const [sr, sc] of PLACES_MAISON[col.id]) {
      ctx.beginPath();
      ctx.arc(marge + (sc + 0.5) * casePx, marge + (sr + 0.5) * casePx, casePx * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = col.clair;
      ctx.fill();
      ctx.strokeStyle = col.hex;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  const c0 = marge + 6 * casePx;
  const c1 = marge + 9 * casePx;
  const i0 = marge + 6.8 * casePx;
  const i1 = marge + 8.2 * casePx;
  const triangles = [
    [0, [[c0, c0], [c0, c1], [i0, i1], [i0, i0]]],
    [1, [[c0, c0], [c1, c0], [i1, i0], [i0, i0]]],
    [2, [[c1, c0], [c1, c1], [i1, i1], [i1, i0]]],
    [3, [[c0, c1], [c1, c1], [i1, i1], [i0, i1]]]
  ];
  for (const [id, pts] of triangles) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      ctx.lineTo(pts[k][0], pts[k][1]);
    }
    ctx.closePath();
    ctx.fillStyle = couleurs[id].hex;
    ctx.fill();
    ctx.strokeStyle = ligne;
    ctx.stroke();
  }

  ctx.fillStyle = surface;
  ctx.fillRect(i0, i0, i1 - i0, i1 - i0);
  ctx.strokeRect(i0, i0, i1 - i0, i1 - i0);

  const cx = marge + 7.5 * casePx;
  const cy = marge + 7.5 * casePx;
  ctx.save();
  ctx.translate(cx, cy);
  if (nbQuarts) ctx.rotate((-nbQuarts * Math.PI) / 2);
  ctx.fillStyle = ligne;
  ctx.font = `800 ${Math.floor(casePx * 0.33)}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LUDO', 0, -casePx * 0.18);
  ctx.fillText('GAME', 0, casePx * 0.22);
  ctx.restore();

  // !fiab : Flèches de parcours symétriques (8 droites + 4 diagonales au centre)
  const hl = casePx * 0.24;
  const hlDiag = casePx * 0.21;
  dessinerFleche(ctx, taille, marge + 0.38 * casePx, marge + 7.5 * casePx, marge + 1.45 * casePx, marge + 7.5 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 2.2 * casePx, marge + 6.5 * casePx, marge + 3.25 * casePx, marge + 6.5 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 7.5 * casePx, marge + 0.38 * casePx, marge + 7.5 * casePx, marge + 1.45 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 8.5 * casePx, marge + 2.2 * casePx, marge + 8.5 * casePx, marge + 3.25 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 14.62 * casePx, marge + 7.5 * casePx, marge + 13.55 * casePx, marge + 7.5 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 12.8 * casePx, marge + 8.5 * casePx, marge + 11.75 * casePx, marge + 8.5 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 7.5 * casePx, marge + 14.62 * casePx, marge + 7.5 * casePx, marge + 13.55 * casePx, hl);
  dessinerFleche(ctx, taille, marge + 6.5 * casePx, marge + 12.8 * casePx, marge + 6.5 * casePx, marge + 11.75 * casePx, hl);

  dessinerFleche(ctx, taille, marge + 5.64 * casePx, marge + 6.36 * casePx, marge + 6.36 * casePx, marge + 5.64 * casePx, hlDiag);
  dessinerFleche(ctx, taille, marge + 8.64 * casePx, marge + 5.64 * casePx, marge + 9.36 * casePx, marge + 6.36 * casePx, hlDiag);
  dessinerFleche(ctx, taille, marge + 9.36 * casePx, marge + 8.64 * casePx, marge + 8.64 * casePx, marge + 9.36 * casePx, hlDiag);
  dessinerFleche(ctx, taille, marge + 6.36 * casePx, marge + 9.36 * casePx, marge + 5.64 * casePx, marge + 8.64 * casePx, hlDiag);

  ctx.strokeStyle = ligne;
  ctx.lineWidth = Math.max(2, taille * 0.003);
  ctx.strokeRect(marge, marge, grille, grille);

  cacheFondPlateau.toile = fond;
  cacheFondPlateau.cle = cle;
  return fond;
}

function dessinerBadgeBarrage(ctx, bx, by, casePx, nb, ligne, surface, nbQuarts) {
  ctx.save();
  ctx.translate(bx, by);
  if (nbQuarts) ctx.rotate((-nbQuarts * Math.PI) / 2);
  ctx.beginPath();
  ctx.arc(0, 0, casePx * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = ligne;
  ctx.fill();
  ctx.fillStyle = surface;
  ctx.font = `700 ${Math.floor(casePx * 0.23)}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`×${nb}`, 0, 0.5);
  ctx.restore();
}

function dessinerPlateauComplet(toile, ctx, etatJeu, couleurs, actif, pulsation, idsCapturables, idsAttaquants, idsJouables = new Set(), nbQuarts = 0) {
  const { taille, marge, casePx } = metriquesToile(toile);
  const ligne = lireCouleurCss('--ligne-grille');
  const surface = lireCouleurCss('--surface');
  const haloCapture = lireCouleurCss('--halo-capture');

  ctx.save();
  if (nbQuarts) {
    ctx.translate(taille / 2, taille / 2);
    ctx.rotate((nbQuarts * Math.PI) / 2);
    ctx.translate(-taille / 2, -taille / 2);
  }

  ctx.drawImage(obtenirFondStatique(toile, etatJeu, couleurs, nbQuarts), 0, 0);

  // !fiab : Bordure intérieure nette sur la maison active
  if (etatJeu.phase !== 'fin' && couleurs[actif]) {
    const [mr, mc] = couleurs[actif].maison;
    const x = marge + mc * casePx;
    const y = marge + mr * casePx;
    const w = 6 * casePx;
    const retrait = casePx * 0.28;
    const ep = Math.max(3, casePx * 0.11);
    const alpha = 0.55 + 0.4 * Math.sin(pulsation);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = ep;
    ctx.strokeRect(x + retrait, y + retrait, w - retrait * 2, w - retrait * 2);
    ctx.restore();
  }

  for (const j of etatJeu.joueurs) {
    const finis = etatJeu.pions.filter(x => x.joueur === j && x.zone === 'fini');
    finis.forEach((_, idx) => {
      const [fr, fc] = PLACES_CENTRE[j][idx];
      ctx.beginPath();
      ctx.arc(marge + fc * casePx, marge + fr * casePx, casePx * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = surface;
      ctx.fill();
      ctx.strokeStyle = ligne;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(marge + fc * casePx, marge + fr * casePx, casePx * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = couleurs[j].hex;
      ctx.fill();
    });
  }

  for (const pion of etatJeu.pions) {
    if (pion.zone === 'fini') continue;
    const { x, y } = posEcran(toile, etatJeu, couleurs, pion);
    const rad = casePx * (pion.zone === 'prison' ? 0.28 : 0.37);

    if (idsCapturables.has(pion.id)) {
      const halo = rad + casePx * (0.14 + 0.04 * Math.sin(pulsation * 1.3));
      ctx.beginPath();
      ctx.arc(x, y, halo, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fill();
      ctx.strokeStyle = haloCapture;
      ctx.lineWidth = Math.max(2.4, taille * 0.0042);
      ctx.stroke();
    } else if (idsAttaquants.has(pion.id)) {
      ctx.beginPath();
      ctx.arc(x, y, rad + casePx * 0.14, 0, Math.PI * 2);
      ctx.strokeStyle = ligne;
      ctx.lineWidth = Math.max(2.4, taille * 0.0042);
      ctx.stroke();
    } else if (idsJouables.has(pion.id)) {
      const halo = rad + casePx * (0.11 + 0.03 * Math.sin(pulsation * 1.4));
      ctx.beginPath();
      ctx.arc(x, y, halo, 0, Math.PI * 2);
      ctx.strokeStyle = surface;
      ctx.lineWidth = Math.max(3.2, taille * 0.0055);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, halo, 0, Math.PI * 2);
      ctx.strokeStyle = ligne;
      ctx.lineWidth = Math.max(1.6, taille * 0.0026);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y + casePx * 0.05, rad, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = couleurs[pion.joueur].hex;
    ctx.fill();

    ctx.strokeStyle = ligne;
    ctx.lineWidth = pion.zone === 'prison' ? 2.2 : 1.8;
    if (pion.zone === 'prison') ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(x, y, rad * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  for (let pos = 0; pos < 52; pos++) {
    const bar = estBarrage(etatJeu.pions, pos);
    if (bar) {
      const [r, c] = PISTE[pos];
      dessinerBadgeBarrage(ctx, marge + (c + 0.8) * casePx, marge + (r + 0.22) * casePx, casePx, bar.n, ligne, surface, nbQuarts);
    }
  }

  for (const proprio of etatJeu.joueurs) {
    for (let rang = 0; rang < 5; rang++) {
      const bar = estBarrageCouloir(etatJeu.pions, proprio, rang);
      if (bar) {
        const [r, c] = COULOIRS[proprio][rang];
        dessinerBadgeBarrage(ctx, marge + (c + 0.8) * casePx, marge + (r + 0.22) * casePx, casePx, bar.n, ligne, surface, nbQuarts);
      }
    }
  }

  ctx.restore();
}
