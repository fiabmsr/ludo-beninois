"""!fiab : Configuration du serveur Ludo Béninois."""

import os

# !fiab : Réseau et limites en mémoire
HOTE_ECOUTE = "0.0.0.0"
PORT_JEU = int(os.environ.get("PORT", "3000"))
MAX_SALLES = 2000
MAX_JOUEURS_SALLE = 4
TAILLE_MAX_MSG = 16 * 1024
HEARTBEAT_SEC = 30

# !fiab : Limites par IP sur 60 secondes
LIMITE_ESSAIS_CODE = 15
LIMITE_CREATIONS_SALLE = 10
FENETRE_LIMITE_SEC = 60

# !fiab : Fuseau horaire et proxy (activé dans docker-compose pour Coolify)
FUSEAU_HORAIRE = os.environ.get("TZ", "Africa/Porto-Novo")
FAIRE_CONFIANCE_PROXY = os.environ.get("FAIRE_CONFIANCE_PROXY", "0").lower() in ("1", "true", "oui")
DEBUG = False

# !fiab : Fichier d'état local lu par stats.py
DOSSIER_BASE = os.path.dirname(os.path.abspath(__file__))
FICHIER_STATS = os.path.join(DOSSIER_BASE, ".etat_serveur.json")
