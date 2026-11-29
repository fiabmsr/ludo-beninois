// !fiab : Orchestration de partie, tours, IA, synchro WebSocket et interactions

let COULEURS = [];
let audio = null;
let muet = false;
let etat = null;
let chronoIA = null;
let chronoRouladeInvite = null;
let deChoisi = 0;
let pulsation = 0;
let dernierRendu = 0;
let enRoulade = false;
let cibleEnAttente = null;
let dernierEnvoiReaction = 0;
const antiSpamReactions = {};

const toile = document.getElementById('toile');
const ctx = toile.getContext('2d');

const config = {
  type: 'ia',
  nbIA: 1,
  nbAmis: 2,
  monNom: 'Fiab',
  maCouleur: 3,
  amis: [
    { nom: 'Joueur 1', couleur: 3 },
    { nom: 'Joueur 2', couleur: 1 },
    { nom: 'Joueur 3', couleur: 0 },
    { nom: 'Joueur 4', couleur: 2 }
  ],
  sousModeLigne: 'creer',
  codeSaisi: ''
};

function bip(freq, duree, type = 'sine', delai = 0) {
  if (muet) return;
  if (!audio && (window.AudioContext || window.webkitAudioContext)) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (!audio) return;
  if (audio.state === 'suspended') audio.resume().catch(() => {});

  const t = audio.currentTime + delai;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.24, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duree);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + duree);
}

const joueurActuel = () => etat.joueurs[etat.indexTour];
const nomJoueur = (j) => etat.noms[j] || COULEURS[j].nom;

function puisJeAgir() {
  if (!etat || enRoulade || etat.ia.has(joueurActuel())) return false;
  return reseau.actif ? joueurActuel() === reseau.maCouleur : true;
}

function noter(msg) {
  etat.historique.unshift(msg);
  if (etat.historique.length > 40) etat.historique.pop();
}

function info(msg) {
  afficherStatut(msg, etat ? joueurActuel() : config.maCouleur);
}

function coupsLegauxDe(idxDe) {
  if (etat.phase !== 'jouer' || etat.utilises[idxDe]) return [];
  const j = joueurActuel();
  const autre = 1 - idxDe;
  const autreDispo = !etat.utilises[autre];
  const doubleSix = !etat.utilises[0] && !etat.utilises[1] && etat.des[0] === 6 && etat.des[1] === 6;

  const tous = [
    ...coupsBruts(etat.pions, j, etat.des[idxDe], doubleSix, etat.sensTour, etat.joueurs, COULEURS),
    ...coupsSpeciauxDeuxDes(etat, j, COULEURS)
  ];

  return tous.filter(c => {
    if (!c.capture || c.consommeDeux || !autreDispo) return true;
    const apres = appliquerCoup(etat.pions, j, c);
    const sensApres = { ...etat.sensTour };
    if (c.sens) sensApres[c.pionId] = c.sens;
    return coupsBruts(apres, j, etat.des[autre], false, sensApres, etat.joueurs, COULEURS).length > 0;
  });
}

function tousCoupsLegaux() {
  const vus = new Set();
  const out = [];
  for (const idx of [0, 1]) {
    for (const c of coupsLegauxDe(idx)) {
      const cle = c.consommeDeux
        ? `${c.type}:${c.pionId}:${c.destPos ?? c.destRang}`
        : `${idx}:${c.type}:${c.pionId}:${c.destPos ?? c.destRang}`;
      if (!vus.has(cle)) {
        vus.add(cle);
        out.push({ ...c, idxDe: idx });
      }
    }
  }
  return out;
}

function capturesDisponibles() {
  if (!etat || etat.phase !== 'jouer' || !puisJeAgir()) return [];
  return tousCoupsLegaux().filter(c => c.capture && c.victimes && c.victimes.length > 0);
}

function pionsJouablesIds() {
  if (!etat || etat.phase !== 'jouer' || !puisJeAgir()) return new Set();
  let coups = coupsLegauxDe(deChoisi);
  if (coups.length === 0) coups = coupsLegauxDe(1 - deChoisi);
  return new Set(coups.map(c => c.pionId));
}

function afficherModaleConfig() {
  afficherModaleConfigUI(config, reseau, COULEURS);
}

// !fiab : Oriente le plateau pour placer la couleur du joueur en bas à gauche en Solo et En ligne
function rotationPlateau() {
  if (!etat) return 0;
  if (reseau.actif && reseau.maCouleur >= 0) {
    return (3 - reseau.maCouleur + 4) % 4;
  }
  if (etat.ia.size > 0) {
    const humain = etat.joueurs.find(j => !etat.ia.has(j));
    if (humain !== undefined) return (3 - humain + 4) % 4;
  }
  return 0;
}

function afficherCoins() {
  const peutAgir = puisJeAgir();
  const coupsParDe = etat.phase === 'jouer' && peutAgir
    ? [coupsLegauxDe(0).length, coupsLegauxDe(1).length]
    : [1, 1];
  afficherCoinsEtDes(etat, COULEURS, joueurActuel(), deChoisi, enRoulade, peutAgir, coupsParDe, rotationPlateau());
}

function dessiner() {
  const idsCapturables = new Set(capturesDisponibles().flatMap(c => c.victimes));
  const idsAttaquants = new Set(cibleEnAttente ? cibleEnAttente.coups.map(c => c.pionId) : []);
  const idsJouables = pionsJouablesIds();
  dessinerPlateauComplet(toile, ctx, etat, COULEURS, joueurActuel(), pulsation, idsCapturables, idsAttaquants, idsJouables, rotationPlateau());
}

function afficherTout() {
  afficherCoins();
  dessiner();
}

// !fiab : Animation locale des dés chez les invités en attendant le résultat de l'hôte
function arreterRouladeInvite() {
  if (chronoRouladeInvite) {
    clearInterval(chronoRouladeInvite);
    chronoRouladeInvite = null;
  }
  enRoulade = false;
}

function demarrerRouladeInvite() {
  if (!etat) return;
  arreterRouladeInvite();
  enRoulade = true;
  let tours = 0;
  chronoRouladeInvite = setInterval(() => {
    etat.des = [deAleatoire(), deAleatoire()];
    bip(220 + tours * 35, 0.04, 'triangle');
    afficherCoins();
    tours++;
    if (tours >= 16) arreterRouladeInvite();
  }, 65);
}

function mettreAJourControlesLigne() {
  majBoutonReactions(reseau.actif && reseau.partieDemarree);
}

function onPerteConnexion() {
  const etaitActif = reseau.actif;
  const etaitEnPartie = reseau.partieDemarree;
  const msgErr = reseau.erreur || (etaitActif ? 'Connexion perdue avec la salle.' : 'Impossible de joindre le serveur.');
  arreterRouladeInvite();
  fermerReseau();
  effacerReactionsUI();
  mettreAJourControlesLigne();
  reseau.erreur = msgErr;
  if (etaitEnPartie) info(msgErr);
  afficherModaleConfig();
  ouvrirModale('modaleConfig');
}

function envoyerReaction(idx) {
  if (!reseau.actif || !reseau.partieDemarree) return;
  if (!Number.isInteger(idx) || idx < 0 || idx >= REACTIONS.length) return;
  const maintenant = Date.now();
  if (maintenant - dernierEnvoiReaction < 2000) return;
  dernierEnvoiReaction = maintenant;

  if (reseau.estHote) {
    afficherReactionUI(reseau.maCouleur, idx, rotationPlateau());
    bip(620, 0.05, 'sine');
    diffuserSalle({ action: 'reaction', couleur: reseau.maCouleur, id: idx });
  } else {
    envoyerHote({ action: 'reaction', id: idx });
  }
}

// !fiab : Seul l'hôte choisit sa couleur ; les invités reçoivent l'opposé puis les coins restants
function reattribuerCouleursSalon() {
  if (!reseau.membres.length) return;
  const coulHote = reseau.membres[0].couleur;
  const ordreInvites = [(coulHote + 2) % 4, (coulHote + 1) % 4, (coulHote + 3) % 4];
  for (let i = 1; i < reseau.membres.length; i++) {
    reseau.membres[i].couleur = ordreInvites[i - 1];
  }
}

// !fiab : Gestion des messages reçus du serveur WebSocket
function traiterMessageServeur(msg) {
  if (msg.type === 'erreur') {
    reseau.erreur = msg.message;
    afficherModaleConfig();
    return;
  }

  if (msg.type === 'salle_creee') {
    reseau.actif = true;
    reseau.estHote = true;
    reseau.code = msg.code;
    reseau.clientId = msg.clientId;
    reseau.maCouleur = config.maCouleur;
    reseau.membres = [{ clientId: msg.clientId, nom: (config.monNom || 'Fiab').trim() || 'Fiab', couleur: config.maCouleur }];
    afficherModaleConfig();
    return;
  }

  if (msg.type === 'salle_rejointe') {
    reseau.actif = true;
    reseau.estHote = false;
    reseau.code = msg.code;
    reseau.clientId = msg.clientId;
    afficherModaleConfig();
    return;
  }

  if (msg.type === 'salle_fermee') {
    arreterRouladeInvite();
    info(msg.message);
    fermerReseau();
    effacerReactionsUI();
    mettreAJourControlesLigne();
    afficherModaleConfig();
    ouvrirModale('modaleConfig');
    return;
  }

  if (reseau.estHote) {
    if (msg.type === 'demande_entree') {
      if (reseau.partieDemarree || reseau.membres.length >= 4) {
        reseau.ws.send(JSON.stringify({
          type: 'refuser_invite',
          clientId: msg.clientId,
          message: reseau.partieDemarree ? 'Partie déjà lancée.' : 'Salle complète.'
        }));
        return;
      }
      reseau.membres.push({
        clientId: msg.clientId,
        nom: (msg.nom || 'Ami').trim().slice(0, 16),
        couleur: 0
      });
      reattribuerCouleursSalon();
      diffuserSalle({ action: 'salon', membres: reseau.membres });
      afficherModaleConfig();
    } else if (msg.type === 'invite_parti') {
      const parti = reseau.membres.find(m => m.clientId === msg.clientId);
      reseau.membres = reseau.membres.filter(m => m.clientId !== msg.clientId);
      if (!reseau.partieDemarree) {
        reattribuerCouleursSalon();
        diffuserSalle({ action: 'salon', membres: reseau.membres });
        afficherModaleConfig();
      } else if (parti && etat) {
        if (!etat.deconnectes) etat.deconnectes = [];
        if (!etat.deconnectes.includes(parti.couleur)) etat.deconnectes.push(parti.couleur);
        etat.ia.add(parti.couleur);
        const msgDeco = `${parti.nom} s'est déconnecté (IA).`;
        noter(msgDeco);
        info(msgDeco);
        afficherTout();
        diffuserEtatHote(msgDeco);
        if (joueurActuel() === parti.couleur && etat.phase !== 'fin') {
          if (etat.phase === 'lancer' && !enRoulade) chronoIA = setTimeout(lancerDes, 550);
          else if (etat.phase === 'jouer') chronoIA = setTimeout(tourIA, 550);
        }
      }
    } else if (msg.type === 'message_invite' && reseau.partieDemarree) {
      const membre = reseau.membres.find(m => m.clientId === msg.clientId);
      if (!membre) return;
      const p = msg.payload || {};
      if (p.action === 'reaction') {
        const idx = Number(p.id);
        const maintenant = Date.now();
        if (Number.isInteger(idx) && idx >= 0 && idx < REACTIONS.length && maintenant - (antiSpamReactions[msg.clientId] || 0) >= 2000) {
          antiSpamReactions[msg.clientId] = maintenant;
          afficherReactionUI(membre.couleur, idx, rotationPlateau());
          bip(620, 0.05, 'sine');
          diffuserSalle({ action: 'reaction', couleur: membre.couleur, id: idx });
        }
        return;
      }
      if (membre.couleur !== joueurActuel()) return;
      if (p.action === 'demande_lancer' && etat.phase === 'lancer') {
        lancerDes();
      } else if (p.action === 'demande_coup' && etat.phase === 'jouer' && p.coup) {
        const legal = tousCoupsLegaux().find(c =>
          c.type === p.coup.type &&
          c.pionId === p.coup.pionId &&
          (c.destPos ?? -1) === (p.coup.destPos ?? -1) &&
          (c.destRang ?? -1) === (p.coup.destRang ?? -1) &&
          c.idxDe === p.coup.idxDe
        );
        if (legal) jouerCoup(legal);
      }
    }
    return;
  }

  if (msg.type === 'message_hote') {
    const p = msg.payload || {};
    if (p.action === 'salon') {
      reseau.membres = p.membres || [];
      const moi = reseau.membres.find(m => m.clientId === reseau.clientId);
      if (moi) reseau.maCouleur = moi.couleur;
      afficherModaleConfig();
    } else if (p.action === 'roulade_debut') {
      demarrerRouladeInvite();
    } else if (p.action === 'reaction') {
      const idx = Number(p.id);
      if (Number.isInteger(idx) && idx >= 0 && idx < REACTIONS.length) {
        afficherReactionUI(Number(p.couleur), idx, rotationPlateau());
        bip(620, 0.05, 'sine');
      }
    } else if (p.action === 'etat') {
      arreterRouladeInvite();
      reseau.partieDemarree = true;
      etat = {
        ...p.etat,
        ia: new Set(),
        deconnectes: p.etat.deconnectes || [],
        classement: p.etat.classement || []
      };
      deChoisi = p.deChoisi ?? 0;
      cibleEnAttente = null;
      fermerModale('modaleConfig');
      document.getElementById('btnFermerConfig').classList.remove('cache');
      mettreAJourControlesLigne();
      if (p.info) info(p.info);
      if (etat.phase === 'fin') {
        afficherModaleVictoireUI(etat, COULEURS, reseau);
        ouvrirModale('modaleVictoire');
      } else {
        fermerModale('modaleVictoire');
      }
      afficherTout();
    }
  }
}

function diffuserEtatHote(messageInfo = '', gagnant = undefined) {
  if (reseau.actif && reseau.estHote) {
    diffuserSalle({ action: 'etat', etat: { ...etat, ia: [] }, deChoisi, info: messageInfo, gagnant });
  }
}

function creerPartie(joueurs, noms, iaSet) {
  const premier = joueurs[0];
  joueurs.sort((a, b) => ((a - premier + 4) % 4) - ((b - premier + 4) % 4));
  const pions = [];
  for (const j of joueurs) {
    for (let i = 0; i < 4; i++) {
      pions.push({ id: `${j}-${i}`, joueur: j, slot: i, zone: 'maison', pos: -1, rang: -1, couloirDe: -1, geolier: -1 });
    }
  }
  return {
    joueurs,
    noms,
    ia: iaSet,
    deconnectes: [],
    classement: [],
    indexTour: 0,
    pions,
    des: [6, 6],
    utilises: [true, true],
    phase: 'lancer',
    doublesSix: 0,
    chargeBarrage: 0,
    bonusEnAttente: false,
    sensTour: {},
    historique: []
  };
}

function creerPartieLocale() {
  const noms = {};
  const ia = new Set();
  let joueurs = [];

  if (config.type === 'ia') {
    const cIA = [(config.maCouleur + 2) % 4, (config.maCouleur + 1) % 4, (config.maCouleur + 3) % 4].slice(0, config.nbIA);
    joueurs = [config.maCouleur, ...cIA];
    noms[config.maCouleur] = (config.monNom || 'Fiab').trim() || 'Fiab';
    cIA.forEach((c, i) => {
      ia.add(c);
      noms[c] = config.nbIA === 1 ? 'IA' : `IA ${i + 1}`;
    });
  } else {
    for (let i = 0; i < config.nbAmis; i++) {
      const a = config.amis[i];
      joueurs.push(a.couleur);
      noms[a.couleur] = (a.nom || `Joueur ${i + 1}`).trim() || `Joueur ${i + 1}`;
    }
  }
  return creerPartie(joueurs, noms, ia);
}

function lancerDes() {
  if (etat.phase !== 'lancer' || enRoulade) return;
  enRoulade = true;
  if (reseau.actif && reseau.estHote) diffuserSalle({ action: 'roulade_debut' });
  const j = joueurActuel();
  let tours = 0;

  const tick = setInterval(() => {
    etat.des = [deAleatoire(), deAleatoire()];
    bip(220 + tours * 35, 0.04, 'triangle');
    afficherCoins();
    tours++;

    if (tours >= 6) {
      clearInterval(tick);
      enRoulade = false;
      if (etat.phase !== 'lancer') return;

      const [d0, d1] = etat.des;
      etat.utilises = [false, false];
      etat.sensTour = {};
      cibleEnAttente = null;

      if (d0 === 6 && d1 === 6) {
        etat.doublesSix++;
        if (etat.doublesSix >= 3) {
          noter(`${nomJoueur(j)} : 3e Double 6, tour annulé.`);
          info('Trois doubles 6 de suite : tour annulé.');
          etat.utilises = [true, true];
          afficherTout();
          diffuserEtatHote('Trois doubles 6 de suite : tour annulé.');
          setTimeout(joueurSuivant, 900);
          return;
        }
        etat.bonusEnAttente = true;
      } else {
        etat.bonusEnAttente = false;
      }

      noter(`${nomJoueur(j)} joue ${d0} et ${d1}.`);
      etat.phase = 'jouer';
      deChoisi = 0;

      if (tousCoupsLegaux().length === 0) {
        const msg = `${nomJoueur(j)} : ${d0} et ${d1}, aucun coup.`;
        info(msg);
        etat.utilises = [true, true];
        afficherTout();
        diffuserEtatHote(msg);
        setTimeout(finEtape, 750);
        return;
      }

      if (coupsLegauxDe(0).length === 0 && coupsLegauxDe(1).length > 0) {
        deChoisi = 1;
      }

      const msg = `${nomJoueur(j)} : ${d0} et ${d1}.`;
      info(msg);
      afficherTout();
      diffuserEtatHote(msg);
      if (etat.ia.has(j)) chronoIA = setTimeout(tourIA, 520);
    }
  }, 65);
}

function jouerCoup(c) {
  if (etat.phase !== 'jouer') return;
  const j = joueurActuel();
  const etaitDoubleSix = etat.des[0] === 6 && etat.des[1] === 6;

  etat.pions = appliquerCoup(etat.pions, j, c);
  if (c.sens) etat.sensTour[c.pionId] = c.sens;
  cibleEnAttente = null;

  let msg = `Tour de ${nomJoueur(j)}.`;
  if (c.capture) {
    bip(290, 0.1, 'sawtooth');
    bip(200, 0.16, 'sawtooth', 0.08);
    noter(`${nomJoueur(j)} gagne un pion.`);
  } else {
    bip(480, 0.06);
  }

  if (c.type === 'finir') {
    const faits = 4 - restants(etat.pions, j);
    msg = `${nomJoueur(j)} a rentré un pion (${faits}/4).`;
    noter(msg);
    info(msg);
  }

  if (c.consommeDeux) etat.utilises = [true, true];
  else etat.utilises[c.idxDe] = true;

  if (c.finSansBonus) {
    etat.bonusEnAttente = false;
    etat.chargeBarrage = 0;
  }

  if (restants(etat.pions, j) === 0) {
    if (!etat.classement) etat.classement = [];
    if (!etat.classement.includes(j)) etat.classement.push(j);

    const enCourse = etat.joueurs.filter(id => !etat.classement.includes(id));
    if (enCourse.length <= 1) {
      if (enCourse.length === 1) etat.classement.push(enCourse[0]);
      etat.phase = 'fin';
      etat.utilises = [true, true];
      const vainqueur = etat.classement[0];
      [523, 659, 784, 1046].forEach((f, i) => bip(f, 0.2, 'triangle', i * 0.11));
      afficherModaleVictoireUI(etat, COULEURS, reseau);
      ouvrirModale('modaleVictoire');
      afficherTout();
      diffuserEtatHote(`${nomJoueur(vainqueur)} a gagné.`, vainqueur);
      return;
    }

    const rang = etat.classement.length;
    const msgRang = `${nomJoueur(j)} termine ${rang === 1 ? '1er' : `${rang}e`} !`;
    [523, 659, 784].forEach((f, i) => bip(f, 0.16, 'triangle', i * 0.1));
    etat.bonusEnAttente = false;
    etat.chargeBarrage = 0;
    etat.utilises = [true, true];
    noter(msgRang);
    info(msgRang);
    afficherTout();
    diffuserEtatHote(msgRang);
    setTimeout(joueurSuivant, 900);
    return;
  }

  if (!etat.utilises[0] || !etat.utilises[1]) {
    deChoisi = !etat.utilises[0] ? 0 : 1;
    if (coupsLegauxDe(deChoisi).length > 0) {
      afficherTout();
      diffuserEtatHote(msg);
      if (etat.ia.has(j)) chronoIA = setTimeout(tourIA, 480);
      return;
    }
    etat.utilises[deChoisi] = true;
  }

  etat.chargeBarrage = (etat.bonusEnAttente && etaitDoubleSix) ? 2 : 0;
  finEtape();
}

function finEtape() {
  const j = joueurActuel();
  if (etat.bonusEnAttente) {
    etat.bonusEnAttente = false;
    etat.phase = 'lancer';
    const msg = `Lancer bonus pour ${nomJoueur(j)}.`;
    info(msg);
    afficherTout();
    diffuserEtatHote(msg);
    if (etat.ia.has(j)) chronoIA = setTimeout(lancerDes, 550);
  } else {
    joueurSuivant();
  }
}

function joueurSuivant() {
  if (!etat || etat.phase === 'fin') return;
  const nb = etat.joueurs.length;
  for (let k = 1; k <= nb; k++) {
    const suivant = (etat.indexTour + k) % nb;
    if (!etat.classement || !etat.classement.includes(etat.joueurs[suivant])) {
      etat.indexTour = suivant;
      break;
    }
  }
  Object.assign(etat, {
    doublesSix: 0,
    chargeBarrage: 0,
    bonusEnAttente: false,
    sensTour: {},
    utilises: [true, true],
    phase: 'lancer'
  });
  cibleEnAttente = null;

  const j = joueurActuel();
  const msg = `Tour de ${nomJoueur(j)}.`;
  info(msg);
  afficherTout();
  diffuserEtatHote(msg);
  if (etat.ia.has(j)) chronoIA = setTimeout(lancerDes, 550);
}

function tourIA() {
  if (etat.phase !== 'jouer') return;
  const j = joueurActuel();
  const coups = tousCoupsLegaux();
  if (!coups.length) {
    etat.utilises = [true, true];
    finEtape();
    return;
  }

  let meilleur = coups[0];
  let maxScore = -Infinity;

  for (const c of coups) {
    const apres1 = appliquerCoup(etat.pions, j, c);
    let sc = evaluerPlateau(apres1, j, COULEURS);
    const autre = 1 - c.idxDe;

    if (!c.consommeDeux && !etat.utilises[autre] && restants(apres1, j) > 0) {
      const sMap = { ...etat.sensTour };
      if (c.sens) sMap[c.pionId] = c.sens;
      const suiv = coupsBruts(apres1, j, etat.des[autre], false, sMap, etat.joueurs, COULEURS);
      if (suiv.length) {
        sc = Math.max(...suiv.map(f => evaluerPlateau(appliquerCoup(apres1, j, f), j, COULEURS)));
      }
    }

    if (restants(apres1, j) === 0) sc += 10000;
    if (sc + Math.random() * 1.5 > maxScore) {
      maxScore = sc;
      meilleur = c;
    }
  }
  jouerCoup(meilleur);
}

// !fiab : Interactions plateau, boîtier dés, coins et modales
function demanderOuLancerDes() {
  if (reseau.actif && !reseau.estHote) envoyerHote({ action: 'demande_lancer' });
  else lancerDes();
}

function demanderOuJouerCoup(c) {
  if (reseau.actif && !reseau.estHote) envoyerHote({ action: 'demande_coup', coup: c });
  else jouerCoup(c);
}

toile.addEventListener('click', (e) => {
  if (!puisJeAgir()) return;
  const rect = toile.getBoundingClientRect();
  const brutX = (e.clientX - rect.left) * (toile.width / rect.width);
  const brutY = (e.clientY - rect.top) * (toile.height / rect.height);
  const nbQuarts = rotationPlateau();
  const t = toile.width;
  let mx = brutX;
  let my = brutY;
  if (nbQuarts === 1) { mx = brutY; my = t - brutX; }
  else if (nbQuarts === 2) { mx = t - brutX; my = t - brutY; }
  else if (nbQuarts === 3) { mx = t - brutY; my = brutX; }
  const { marge, casePx } = metriquesToile(toile);
  const j = joueurActuel();
  const row = Math.floor((my - marge) / casePx);
  const col = Math.floor((mx - marge) / casePx);

  if (etat.phase === 'lancer') {
    const [mr, mc] = COULEURS[j].maison;
    const dansMaison =
      mx >= marge + mc * casePx &&
      mx <= marge + (mc + 6) * casePx &&
      my >= marge + mr * casePx &&
      my <= marge + (mr + 6) * casePx;
    if (dansMaison) demanderOuLancerDes();
    return;
  }

  if (etat.phase !== 'jouer') return;

  const captures = capturesDisponibles();
  const idsVictimes = new Set(captures.flatMap(c => c.victimes));
  let ennemiClique = null;
  let distEnnemi = casePx * 0.85;

  for (const x of etat.pions.filter(p => p.joueur !== j && idsVictimes.has(p.id))) {
    const pos = posEcran(toile, etat, COULEURS, x);
    const d = Math.hypot(mx - pos.x, my - pos.y);
    if (pionDansCase(x, row, col) || d < distEnnemi) {
      if (pionDansCase(x, row, col)) {
        ennemiClique = x;
        break;
      }
      distEnnemi = d;
      ennemiClique = x;
    }
  }

  if (ennemiClique) {
    const coupsVersLui = captures.filter(c => c.victimes.includes(ennemiClique.id));
    const attaquants = [...new Set(coupsVersLui.map(c => c.pionId))];
    if (attaquants.length === 1) {
      demanderOuJouerCoup(coupsVersLui.find(c => c.idxDe === deChoisi) || coupsVersLui[0]);
      return;
    }
    cibleEnAttente = { ennemiId: ennemiClique.id, coups: coupsVersLui };
    info('Clique sur celui de tes pions qui doit gagner cet adversaire.');
    dessiner();
    return;
  }

  const mesPions = etat.pions.filter(p => p.joueur === j && p.zone !== 'fini');
  let monPion = mesPions.find(x => pionDansCase(x, row, col)) || null;
  if (!monPion) {
    let distMin = casePx * 0.85;
    for (const x of mesPions) {
      const pos = posEcran(toile, etat, COULEURS, x);
      const d = Math.hypot(mx - pos.x, my - pos.y);
      if (d < distMin) {
        distMin = d;
        monPion = x;
      }
    }
  }

  if (!monPion) {
    cibleEnAttente = null;
    dessiner();
    return;
  }

  if (cibleEnAttente) {
    const coupChoisi =
      cibleEnAttente.coups.find(c => c.pionId === monPion.id && c.idxDe === deChoisi) ||
      cibleEnAttente.coups.find(c => c.pionId === monPion.id);
    if (coupChoisi) {
      demanderOuJouerCoup(coupChoisi);
      return;
    }
    cibleEnAttente = null;
  }

  const coupsDe = (idx) => coupsLegauxDe(idx).map(c => ({ ...c, idxDe: idx })).filter(c => c.pionId === monPion.id);
  let candidats = coupsDe(deChoisi);
  if (candidats.length === 0) candidats = coupsDe(1 - deChoisi);
  if (candidats.length === 0) {
    info(monPion.zone === 'couloir' ? `Il faut un ${5 - monPion.rang} exact pour rentrer ce pion.` : 'Ce pion ne peut pas jouer ce dé.');
    return;
  }

  const normal =
    candidats.find(c => ['sortir', 'rapatrier', 'sortir_adverse', 'finir', 'couloir', 'avancer'].includes(c.type) && c.sens !== -1) ||
    candidats[0];
  demanderOuJouerCoup(normal);
});

document.getElementById('zoneDes').addEventListener('click', (e) => {
  if (!puisJeAgir()) return;
  if (etat.phase === 'lancer') {
    demanderOuLancerDes();
    return;
  }
  const dEl = e.target.closest('[data-de]');
  if (dEl && etat.phase === 'jouer') {
    const idx = Number(dEl.dataset.de);
    if (!etat.utilises[idx] && coupsLegauxDe(idx).length > 0) {
      deChoisi = idx;
      cibleEnAttente = null;
      afficherTout();
    }
  }
});

['coin-0', 'coin-1', 'coin-2', 'coin-3'].forEach(domId => {
  const el = document.getElementById(domId);
  el.addEventListener('click', () => {
    const j = Number(el.dataset.joueur ?? domId.split('-')[1]);
    if (!puisJeAgir() || j !== joueurActuel()) return;
    if (etat.phase === 'lancer') demanderOuLancerDes();
  });
});

document.getElementById('tabIA').addEventListener('click', () => { config.type = 'ia'; afficherModaleConfig(); });
document.getElementById('tabAmis').addEventListener('click', () => { config.type = 'amis'; afficherModaleConfig(); });
document.getElementById('tabEnLigne').addEventListener('click', () => { config.type = 'enligne'; afficherModaleConfig(); });

document.getElementById('corpsConfig').addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('[data-nb]')) {
    const v = Number(t.closest('[data-nb]').dataset.nb);
    if (config.type === 'ia') config.nbIA = v;
    else config.nbAmis = v;
    afficherModaleConfig();
  } else if (t.closest('[data-macouleur]')) {
    config.maCouleur = Number(t.closest('[data-macouleur]').dataset.macouleur);
    afficherModaleConfig();
  } else if (t.closest('[data-ami]')) {
    const b = t.closest('[data-ami]');
    const idx = Number(b.dataset.ami);
    const nouv = Number(b.dataset.coul);
    const autre = config.amis.findIndex((a, k) => k !== idx && a.couleur === nouv);
    if (autre >= 0) config.amis[autre].couleur = config.amis[idx].couleur;
    config.amis[idx].couleur = nouv;
    afficherModaleConfig();
  } else if (t.closest('[data-sous]')) {
    config.sousModeLigne = t.closest('[data-sous]').dataset.sous;
    reseau.erreur = '';
    afficherModaleConfig();
  } else if (t.closest('[data-demarrer-local]')) {
    arreterRouladeInvite();
    fermerReseau();
    effacerReactionsUI();
    mettreAJourControlesLigne();
    if (chronoIA) clearTimeout(chronoIA);
    cibleEnAttente = null;
    etat = creerPartieLocale();
    fermerModale('modaleConfig');
    fermerModale('modaleVictoire');
    document.getElementById('btnFermerConfig').classList.remove('cache');
    noter('Nouvelle partie.');
    info(`Tour de ${nomJoueur(joueurActuel())}.`);
    afficherTout();
    if (etat.ia.has(joueurActuel())) chronoIA = setTimeout(lancerDes, 600);
  } else if (t.closest('[data-action-ligne]')) {
    const act = t.closest('[data-action-ligne]').dataset.actionLigne;
    reseau.erreur = '';
    if (act === 'creer') {
      const code = genererCodeSalle(8);
      ouvrirWebSocket((ws) => ws.send(JSON.stringify({ type: 'creer_salle', code })), traiterMessageServeur, afficherModaleConfig, onPerteConnexion);
    } else {
      const code = normaliserCodeSalle(config.codeSaisi);
      if (code.length !== 8) {
        reseau.erreur = 'Entre les 8 caractères du code (ex. K7M9-P4X2).';
        afficherModaleConfig();
        return;
      }
      ouvrirWebSocket(
        (ws) => ws.send(JSON.stringify({ type: 'rejoindre_salle', code, nom: (config.monNom || 'Fiab').trim() || 'Fiab' })),
        traiterMessageServeur,
        afficherModaleConfig,
        onPerteConnexion
      );
    }
  } else if (t.closest('[data-copier-code]')) {
    const btn = t.closest('[data-copier-code]');
    if (navigator.clipboard) navigator.clipboard.writeText(formaterCodeSalle(reseau.code)).catch(() => {});
    const lib = btn.querySelector('span');
    if (lib) lib.textContent = 'Copié';
  } else if (t.closest('[data-copier-lien]')) {
    const btn = t.closest('[data-copier-lien]');
    const url = `${location.origin}/?salle=${formaterCodeSalle(reseau.code)}`;
    if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
    const lib = btn.querySelector('span');
    if (lib) lib.textContent = 'Copié';
  } else if (t.closest('[data-lancer-ligne]')) {
    if (!reseau.estHote || reseau.membres.length < 2) return;
    reseau.partieDemarree = true;
    effacerReactionsUI();
    const noms = {};
    reseau.membres.forEach(m => { noms[m.couleur] = m.nom; });
    etat = creerPartie(reseau.membres.map(m => m.couleur), noms, new Set());
    fermerModale('modaleConfig');
    fermerModale('modaleVictoire');
    document.getElementById('btnFermerConfig').classList.remove('cache');
    mettreAJourControlesLigne();
    const msg = `Tour de ${nomJoueur(joueurActuel())}.`;
    noter('Partie en ligne démarrée.');
    info(msg);
    afficherTout();
    diffuserEtatHote(msg);
  } else if (t.closest('[data-quitter-salle]')) {
    arreterRouladeInvite();
    fermerReseau();
    effacerReactionsUI();
    mettreAJourControlesLigne();
    afficherModaleConfig();
  }
});

document.getElementById('corpsConfig').addEventListener('input', (e) => {
  if (e.target.id === 'inputMonNom') config.monNom = e.target.value;
  else if (e.target.id === 'inputCodeSalle') config.codeSaisi = e.target.value;
  else if (e.target.dataset.nomAmi !== undefined) config.amis[Number(e.target.dataset.nomAmi)].nom = e.target.value;
});

document.getElementById('btnReactions').addEventListener('click', (e) => {
  e.stopPropagation();
  document.getElementById('panneauReactions').classList.toggle('cache');
});

document.getElementById('panneauReactions').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-reaction]');
  if (!btn) return;
  envoyerReaction(Number(btn.dataset.reaction));
  document.getElementById('panneauReactions').classList.add('cache');
});

document.addEventListener('click', (e) => {
  const panneau = document.getElementById('panneauReactions');
  if (!panneau.classList.contains('cache') && !e.target.closest('#panneauReactions') && !e.target.closest('#btnReactions')) {
    panneau.classList.add('cache');
  }
});

document.getElementById('btnConfigurer').addEventListener('click', () => { afficherModaleConfig(); ouvrirModale('modaleConfig'); });
document.getElementById('btnFermerConfig').addEventListener('click', () => fermerModale('modaleConfig'));

document.getElementById('corpsVictoire').addEventListener('click', (e) => {
  if (e.target.closest('[data-ouvrir-config]')) {
    fermerModale('modaleVictoire');
    afficherModaleConfig();
    ouvrirModale('modaleConfig');
    return;
  }
  if (!e.target.closest('[data-revanche]')) return;

  if (chronoIA) clearTimeout(chronoIA);
  arreterRouladeInvite();
  effacerReactionsUI();
  cibleEnAttente = null;

  if (reseau.actif) {
    if (!reseau.estHote || reseau.membres.length < 2) return;
    const noms = {};
    reseau.membres.forEach(m => { noms[m.couleur] = m.nom; });
    etat = creerPartie(reseau.membres.map(m => m.couleur), noms, new Set());
    fermerModale('modaleVictoire');
    fermerModale('modaleConfig');
    mettreAJourControlesLigne();
    const msg = `Nouvelle manche : tour de ${nomJoueur(joueurActuel())}.`;
    noter('Nouvelle manche en ligne.');
    info(msg);
    afficherTout();
    diffuserEtatHote(msg);
    return;
  }

  etat = creerPartieLocale();
  fermerModale('modaleVictoire');
  fermerModale('modaleConfig');
  noter('Nouvelle manche.');
  info(`Tour de ${nomJoueur(joueurActuel())}.`);
  afficherTout();
  if (etat.ia.has(joueurActuel())) chronoIA = setTimeout(lancerDes, 600);
});
document.getElementById('btnSon').addEventListener('click', () => {
  muet = !muet;
  mettreAJourBoutonSon(muet);
});
document.getElementById('btnRegles').addEventListener('click', () => ouvrirModale('modaleRegles'));
document.getElementById('btnFermerRegles').addEventListener('click', () => fermerModale('modaleRegles'));
document.getElementById('btnHistorique').addEventListener('click', () => {
  afficherHistorique(etat ? etat.historique : []);
  ouvrirModale('modaleHistorique');
});
document.getElementById('btnFermerHist').addEventListener('click', () => fermerModale('modaleHistorique'));

// !fiab : Fermeture des modales au clic extérieur et sur la touche Escape
document.querySelectorAll('[data-modale]').forEach(mod => {
  mod.addEventListener('click', (e) => {
    if (e.target !== mod) return;
    if (mod.id === 'modaleConfig' && document.getElementById('btnFermerConfig').classList.contains('cache')) return;
    fermerModale(mod.id);
  });
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  document.getElementById('panneauReactions').classList.add('cache');
  ['modaleHistorique', 'modaleRegles', 'modaleVictoire'].forEach(fermerModale);
  if (!document.getElementById('btnFermerConfig').classList.contains('cache')) fermerModale('modaleConfig');
});

function redimensionner() {
  const r = document.getElementById('cadrePlateau').getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
  const cible = Math.floor(Math.max(240, Math.min(r.width, r.height)) * dpr);
  if (toile.width !== cible) {
    toile.width = cible;
    toile.height = cible;
  }
  if (etat) dessiner();
}

function animer(horodatage) {
  if (horodatage - dernierRendu >= 36) {
    dernierRendu = horodatage;
    pulsation += 0.14;
    if (etat && etat.phase !== 'fin' && !estModaleOuverte()) {
      dessiner();
    }
  }
  requestAnimationFrame(animer);
}

window.addEventListener('resize', redimensionner);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(redimensionner).observe(document.getElementById('cadrePlateau'));
}

window.onload = () => {
  COULEURS = construireCouleurs();
  const codeUrl = normaliserCodeSalle(new URLSearchParams(location.search).get('salle'));
  if (codeUrl.length === 8) {
    config.type = 'enligne';
    config.sousModeLigne = 'rejoindre';
    config.codeSaisi = formaterCodeSalle(codeUrl);
  }
  etat = creerPartieLocale();
  afficherModaleConfig();
  afficherTout();
  redimensionner();
  requestAnimationFrame(animer);
};
