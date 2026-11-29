// !fiab : Client WebSocket (modèle hôte autoritaire, zéro logique de jeu côté serveur)

const reseau = {
  actif: false,
  ws: null,
  estHote: false,
  code: '',
  clientId: '',
  maCouleur: -1,
  membres: [],
  erreur: '',
  partieDemarree: false
};

function fermerReseau() {
  if (reseau.ws) { try { reseau.ws.close(); } catch (_) {} }
  Object.assign(reseau, {
    actif: false, ws: null, estHote: false, code: '', clientId: '',
    maCouleur: -1, membres: [], erreur: '', partieDemarree: false
  });
}

function ouvrirWebSocket(onOuvert, onMessage, onErreur) {
  fermerReseau();
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  try {
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    reseau.ws = ws;
    ws.onopen = () => onOuvert(ws);
    ws.onerror = () => { reseau.erreur = 'Impossible de joindre le serveur WebSocket.'; onErreur(); };
    ws.onmessage = (ev) => {
      try { onMessage(JSON.parse(ev.data)); } catch (_) {}
    };
  } catch (_) {
    reseau.erreur = 'WebSocket indisponible sur cette adresse.';
    onErreur();
  }
}

function diffuserSalle(payload, cibleId = null) {
  if (reseau.ws && reseau.ws.readyState === 1 && reseau.estHote) {
    reseau.ws.send(JSON.stringify({ type: 'diffuser', payload, cibleId }));
  }
}

function envoyerHote(payload) {
  if (reseau.ws && reseau.ws.readyState === 1 && !reseau.estHote) {
    reseau.ws.send(JSON.stringify({ type: 'vers_hote', payload }));
  }
}
