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
  const ancienWs = reseau.ws;
  Object.assign(reseau, {
    actif: false, ws: null, estHote: false, code: '', clientId: '',
    maCouleur: -1, membres: [], erreur: '', partieDemarree: false
  });
  if (ancienWs) {
    ancienWs.onclose = null;
    ancienWs.onerror = null;
    try { ancienWs.close(); } catch (_) {}
  }
}

function ouvrirWebSocket(onOuvert, onMessage, onErreur, onFerme) {
  fermerReseau();
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  try {
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    reseau.ws = ws;
    ws.onopen = () => onOuvert(ws);
    ws.onerror = () => {
      if (reseau.ws !== ws) return;
      reseau.erreur = 'Impossible de joindre le serveur WebSocket.';
      onErreur();
    };
    ws.onclose = () => {
      if (reseau.ws === ws && onFerme) onFerme();
    };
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
