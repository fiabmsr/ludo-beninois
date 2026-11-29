"""!fiab : Commande CLI pour consulter le nombre de salles actives sans port admin."""

import json
import os
import sys

import config

if not os.path.exists(config.FICHIER_STATS):
    print("Serveur arrêté (aucun état trouvé).")
    sys.exit(1)

try:
    with open(config.FICHIER_STATS, "r", encoding="utf-8") as f:
        d = json.load(f)
    # !fiab : Vérification directe du PID sous Linux/Mac (Docker)
    if os.name != "nt":
        os.kill(int(d["pid"]), 0)
    ram = f"{d['ram_mo']} Mo" if isinstance(d["ram_mo"], (int, float)) else d["ram_mo"]
    print(
        f"[{d['heure']}] Salles actives : {d['salles_actives']} | "
        f"Joueurs connectés : {d['joueurs_connectes']} | "
        f"RAM : {ram}"
    )
except ProcessLookupError:
    print("Le serveur ne tourne plus.")
    sys.exit(1)
except Exception:
    print("Impossible de lire l'état du serveur.")
    sys.exit(1)
