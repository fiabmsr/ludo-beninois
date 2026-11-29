"""!fiab : Rate limiter simple en mémoire pour freiner le scan de codes de salle."""

import time
from collections import defaultdict, deque


class LimiteurIP:
    """!fiab : Compte les tentatives récentes par IP sur une fenêtre glissante."""

    def __init__(self, fenetre_sec):
        self.fenetre_sec = fenetre_sec
        self._historique = defaultdict(deque)

    def autoriser(self, cle, max_coups):
        # !fiab : On purge d'abord les timestamps expirés pour ne pas gonfler la RAM
        maintenant = time.monotonic()
        file = self._historique[cle]
        while file and (maintenant - file[0]) > self.fenetre_sec:
            file.popleft()
        if len(file) >= max_coups:
            return False
        file.append(maintenant)
        return True

    def nettoyer_inactifs(self):
        # !fiab : Appelé de temps en temps pour libérer les vieilles IP
        maintenant = time.monotonic()
        vides = [k for k, f in self._historique.items() if not f or (maintenant - f[-1]) > self.fenetre_sec]
        for k in vides:
            del self._historique[k]
