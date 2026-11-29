"""!fiab : Gestion en mémoire des salles de jeu et export discret des compteurs CLI."""

import json
import os
import sys
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    import resource
except ImportError:
    resource = None


class GestionnaireSalles:
    """!fiab : Centralise toute la logique des salles (création, accès, fermeture, stats)."""

    def __init__(self, max_salles, max_joueurs, fuseau, fichier_stats):
        self.max_salles = max_salles
        self.max_joueurs = max_joueurs
        try:
            self.fuseau = ZoneInfo(fuseau)
        except ZoneInfoNotFoundError:
            # !fiab : Repli UTC+1 (heure exacte du Bénin toute l'année si tzdata manque sous Windows)
            self.fuseau = timezone(timedelta(hours=1))
        self.fichier_stats = fichier_stats
        self._salles = {}
        self._compteur_id = 0

    def nouvel_id_client(self):
        self._compteur_id += 1
        return str(self._compteur_id)

    def code_valide(self, code):
        # !fiab : Code de 8 caractères ASCII alphanumériques majuscules
        return isinstance(code, str) and len(code) == 8 and code.isascii() and code.isalnum() and code == code.upper()

    def creer(self, code, client_id, ws):
        if not self.code_valide(code):
            return False, "Code de salle invalide."
        if len(self._salles) >= self.max_salles:
            return False, f"Serveur complet ({self.max_salles} salles actives)."
        if code in self._salles:
            return False, "Ce code existe déjà, réessaie."

        self._salles[code] = {"hote": ws, "hote_id": client_id, "clients": {client_id: ws}}
        self.ecrire_stats_locales()
        return True, None

    def rejoindre(self, code, client_id, ws):
        salle = self._salles.get(code)
        if not salle:
            return None, "Code de salle introuvable."
        if len(salle["clients"]) >= self.max_joueurs:
            return None, f"Salle complète ({self.max_joueurs} joueurs maximum)."

        salle["clients"][client_id] = ws
        self.ecrire_stats_locales()
        return salle, None

    def obtenir(self, code):
        return self._salles.get(code)

    def retirer_invite(self, code, client_id):
        salle = self._salles.get(code)
        if not salle:
            return None
        ws_retire = salle["clients"].pop(client_id, None)
        self.ecrire_stats_locales()
        return ws_retire

    def fermer_salle(self, code):
        salle = self._salles.pop(code, None)
        self.ecrire_stats_locales()
        return salle

    def ram_mo(self):
        if resource is None:
            return "N/A"
        usage = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        # !fiab : macOS renvoie des octets, Linux/Docker renvoie des kilooctets
        return round(usage / (1024 * 1024) if sys.platform == "darwin" else usage / 1024, 1)

    def resume(self):
        return {
            "salles_actives": len(self._salles),
            "joueurs_connectes": sum(len(s["clients"]) for s in self._salles.values()),
            "ram_mo": self.ram_mo(),
            "heure": datetime.now(self.fuseau).strftime("%H:%M:%S"),
            "pid": os.getpid(),
        }

    def ecrire_stats_locales(self):
        # !fiab : Écriture atomique sur disque pour que stats.py lise toujours un JSON propre
        if not self.fichier_stats:
            return
        tmp = self.fichier_stats + ".tmp"
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.resume(), f)
            os.replace(tmp, self.fichier_stats)
        except OSError:
            pass
