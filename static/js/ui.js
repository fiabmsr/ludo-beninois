// !fiab : Affichage de l'interface, des dés et des modales

const POINTS_DE = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

const SVG_SON_ACTIF =
  '<svg class="icone-lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>' +
  '<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';

const SVG_SON_MUET =
  '<svg class="icone-lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>' +
  '<line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>';

const SVG_COPIER =
  '<svg class="icone-lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';

// !fiab : Échappement HTML avant insertion DOM
function echapperHtml(texte) {
  return String(texte ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formaterNomCourt(nom) {
  const propre = String(nom ?? '').trim();
  return propre.length > 4 ? `${propre.slice(0, 4)}...` : propre;
}

function ouvrirModale(id) {
  document.getElementById(id).classList.remove('cache');
}

function fermerModale(id) {
  document.getElementById(id).classList.add('cache');
}

function estModaleOuverte() {
  return Boolean(document.querySelector('[data-modale]:not(.cache)'));
}

function mettreAJourBoutonSon(estMuet) {
  document.getElementById('iconeSon').innerHTML = estMuet ? SVG_SON_MUET : SVG_SON_ACTIF;
  document.getElementById('libelleSon').textContent = estMuet ? 'Muet' : 'Son';
  document.getElementById('btnSon').setAttribute('aria-label', estMuet ? 'Son coupé' : 'Son actif');
}

function afficherStatut(message, couleurId) {
  document.getElementById('messageTour').textContent = message;
  if (couleurId !== undefined && couleurId !== null) {
    document.getElementById('pastilleStatut').dataset.couleur = String(couleurId);
  }
}

function htmlDe(val, etatClasse, idx) {
  const pts = POINTS_DE[val] || [];
  let cellules = '';
  for (let i = 0; i < 9; i++) {
    cellules += pts.includes(i)
      ? `<span><span class="point${val === 6 ? ' six' : ''}"></span></span>`
      : '<span></span>';
  }
  const classe = etatClasse ? `de ${etatClasse}` : 'de';
  return `<button type="button" data-de="${idx}" class="${classe}" aria-label="Dé ${idx + 1} : ${val}">${cellules}</button>`;
}

function classeDe(etatJeu, idx, deChoisi, enRoulade, peutAgir, coupsDispo) {
  if (enRoulade) return 'roule';
  if (etatJeu.phase === 'lancer') return peutAgir ? 'pret' : '';
  if (etatJeu.utilises[idx]) return 'utilise';
  if (peutAgir && coupsDispo === 0) return 'bloque';
  return deChoisi === idx ? 'actif' : '';
}

function afficherCoinsEtDes(etatJeu, couleurs, actif, deChoisi, enRoulade, peutAgir, coupsParDe, nbQuarts = 0) {
  const scene = document.getElementById('sceneJeu');
  scene.dataset.actif = String((actif + nbQuarts) % 4);

  for (const col of couleurs) {
    const slot = (col.id + nbQuarts) % 4;
    const el = document.getElementById(`coin-${slot}`);
    const present = etatJeu.joueurs.includes(col.id);
    const estActif = present && col.id === actif && etatJeu.phase !== 'fin';
    const faits = present ? 4 - restants(etatJeu.pions, col.id) : 0;

    el.dataset.couleur = String(col.id);
    el.dataset.joueur = String(col.id);
    el.classList.toggle('inactif', !present);
    el.classList.toggle('tour', estActif);

    const nomComplet = present ? (etatJeu.noms[col.id] || col.nom) : col.nom;
    const nomAffiche = echapperHtml(formaterNomCourt(nomComplet));
    const metaAffiche = present ? `${faits}/4` : 'Libre';
    el.setAttribute('title', nomComplet);
    el.innerHTML =
      `<div class="coin-entete">` +
      `<span class="pastille" data-couleur="${col.id}"></span>` +
      `<span class="nom-joueur">${nomAffiche}</span>` +
      `</div>` +
      `<div class="meta-joueur">${metaAffiche}</div>`;
  }

  const zoneDes = document.getElementById('zoneDes');
  const masque = etatJeu.phase === 'fin';
  const pretALancer = etatJeu.phase === 'lancer' && peutAgir && !enRoulade;

  zoneDes.dataset.couleur = String(actif);
  zoneDes.classList.toggle('masque', masque);
  zoneDes.classList.toggle('pret-lancer', pretALancer);

  const cls0 = classeDe(etatJeu, 0, deChoisi, enRoulade, peutAgir, coupsParDe[0]);
  const cls1 = classeDe(etatJeu, 1, deChoisi, enRoulade, peutAgir, coupsParDe[1]);
  zoneDes.innerHTML = htmlDe(etatJeu.des[0], cls0, 0) + htmlDe(etatJeu.des[1], cls1, 1);
}

function afficherHistorique(historique) {
  const conteneur = document.getElementById('listeHistorique');
  if (!historique || historique.length === 0) {
    conteneur.innerHTML = '<p class="texte-aide">Aucun coup pour le moment.</p>';
    return;
  }
  conteneur.innerHTML = historique
    .map(ligne => `<div class="entree-historique">${echapperHtml(ligne)}</div>`)
    .join('');
}

function htmlPastillesCouleur(couleurs, activeId, attributs) {
  return couleurs.map(c => {
    const actif = activeId === c.id ? ' actif' : '';
    return `<button type="button" ${attributs}="${c.id}" class="pastille-choix${actif}" data-couleur="${c.id}" title="${c.nom}" aria-label="${c.nom}"></button>`;
  }).join('');
}

function afficherModaleConfigUI(cfg, res, couleurs) {
  const t = cfg.type;
  document.getElementById('tabIA').classList.toggle('actif', t === 'ia');
  document.getElementById('tabAmis').classList.toggle('actif', t === 'amis');
  document.getElementById('tabEnLigne').classList.toggle('actif', t === 'enligne');

  const corps = document.getElementById('corpsConfig');
  const pastillesMoi = htmlPastillesCouleur(couleurs, cfg.maCouleur, 'data-macouleur');

  if (t === 'ia') {
    const boutonsNb = [[1, '1 IA'], [2, '2 IA'], [3, '3 IA']].map(([v, txt]) =>
      `<button type="button" data-nb="${v}" class="btn-choix${v === cfg.nbIA ? ' actif' : ''}">${txt}</button>`
    ).join('');
    corps.innerHTML =
      `<div class="groupe-champ"><span class="etiquette">Nombre d'adversaires IA</span><div class="grille-3">${boutonsNb}</div></div>` +
      `<div class="bloc-form">` +
      `<div class="ligne-form"><label for="inputMonNom" class="etiquette">Ton nom</label><input id="inputMonNom" type="text" maxlength="16" value="${echapperHtml(cfg.monNom)}" class="champ-texte"></div>` +
      `<div class="ligne-form"><span class="etiquette">Ta couleur</span><div class="palette-couleurs">${pastillesMoi}</div></div>` +
      `</div>` +
      `<button type="button" data-demarrer-local="1" class="btn-principal">Démarrer la partie</button>`;
    return;
  }

  if (t === 'amis') {
    const boutonsNb = [[2, '2 joueurs'], [3, '3 joueurs'], [4, '4 joueurs']].map(([v, txt]) =>
      `<button type="button" data-nb="${v}" class="btn-choix${v === cfg.nbAmis ? ' actif' : ''}">${txt}</button>`
    ).join('');
    let lignes = '';
    for (let i = 0; i < cfg.nbAmis; i++) {
      const ami = cfg.amis[i];
      const pastilles = couleurs.map(c => {
        const actif = ami.couleur === c.id ? ' actif' : '';
        return `<button type="button" data-ami="${i}" data-coul="${c.id}" class="pastille-choix${actif}" data-couleur="${c.id}" title="${c.nom}" aria-label="${c.nom}"></button>`;
      }).join('');
      lignes +=
        `<div class="ligne-ami">` +
        `<input data-nom-ami="${i}" type="text" maxlength="14" value="${echapperHtml(ami.nom)}" class="champ-texte">` +
        `<div class="palette-couleurs">${pastilles}</div>` +
        `</div>`;
    }
    corps.innerHTML =
      `<div class="groupe-champ"><span class="etiquette">Nombre de joueurs</span><div class="grille-3">${boutonsNb}</div></div>` +
      `<div class="liste-amis">${lignes}</div>` +
      `<button type="button" data-demarrer-local="1" class="btn-principal">Démarrer la partie</button>`;
    return;
  }

  if (!res.actif) {
    const estCreer = cfg.sousModeLigne === 'creer';
    const champCouleur = estCreer
      ? `<div class="ligne-form"><span class="etiquette">Ta couleur</span><div class="palette-couleurs">${pastillesMoi}</div></div>`
      : '';
    const champCode = !estCreer
      ? `<div class="ligne-form"><label for="inputCodeSalle" class="etiquette">Code salle</label><input id="inputCodeSalle" type="text" placeholder="Coller le code" value="${echapperHtml(cfg.codeSaisi)}" class="champ-texte champ-code"></div>`
      : '';
    const blocErreur = res.erreur ? `<p class="texte-erreur">${echapperHtml(res.erreur)}</p>` : '';
    corps.innerHTML =
      `<div class="groupe-champ grille-2">` +
      `<button type="button" data-sous="creer" class="btn-choix${estCreer ? ' actif' : ''}">Créer une salle</button>` +
      `<button type="button" data-sous="rejoindre" class="btn-choix${!estCreer ? ' actif' : ''}">Rejoindre</button>` +
      `</div>` +
      `<div class="bloc-form">` +
      `<div class="ligne-form"><label for="inputMonNom" class="etiquette">Ton nom</label><input id="inputMonNom" type="text" maxlength="16" value="${echapperHtml(cfg.monNom)}" class="champ-texte"></div>` +
      `${champCouleur}` +
      `${champCode}` +
      `</div>` +
      `${blocErreur}` +
      `<button type="button" data-action-ligne="${estCreer ? 'creer' : 'rejoindre'}" class="btn-principal">` +
      `${estCreer ? 'Générer une salle privée' : 'Rejoindre la salle'}` +
      `</button>`;
    return;
  }

  const listeMembres = res.membres.map(m =>
    `<div class="ligne-membre">` +
    `<span class="ligne-membre-nom"><span class="pastille" data-couleur="${m.couleur}"></span>${echapperHtml(m.nom)}</span>` +
    `<span class="meta-joueur">${couleurs[m.couleur].nom}</span>` +
    `</div>`
  ).join('');

  const boutonLancer = res.estHote
    ? `<button type="button" data-lancer-ligne="1" ${res.membres.length < 2 ? 'disabled' : ''} class="btn-principal">Démarrer (${res.membres.length} joueurs)</button>`
    : `<p class="texte-aide">En attente que l'hôte lance la partie...</p>`;

  corps.innerHTML =
    `<div class="bloc-form">` +
    `<span class="etiquette">Code privé de la salle (${res.membres.length}/4)</span>` +
    `<div class="ligne-code">` +
    `<code class="code-salle">${echapperHtml(res.code)}</code>` +
    `<button type="button" data-copier-code="1" class="btn-copier">${SVG_COPIER}<span>Copier</span></button>` +
    `</div>` +
    `</div>` +
    `<div class="liste-membres">${listeMembres || '<p class="texte-aide">Connexion au salon...</p>'}</div>` +
    `${boutonLancer}` +
    `<button type="button" data-quitter-salle="1" class="btn-secondaire">Quitter la salle</button>`;
}
