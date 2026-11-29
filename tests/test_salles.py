"""!fiab : Tests unitaires du service de salles et du rate limiter (sans lancer le serveur)."""

import unittest

from services.limiteur import LimiteurIP
from services.salles import GestionnaireSalles


class FauxSocket:
    """!fiab : Double minimal d'un WebSocket aiohttp pour les tests en mémoire."""

    def __init__(self):
        self.closed = False


class TestGestionnaireSalles(unittest.TestCase):
    def setUp(self):
        self.gest = GestionnaireSalles(max_salles=2, max_joueurs=4, fuseau="Africa/Porto-Novo", fichier_stats=None)

    def test_refuse_code_invalide(self):
        ok, err = self.gest.creer("court", "1", FauxSocket())
        self.assertFalse(ok)
        self.assertIn("invalide", err.lower())

        ok2, _ = self.gest.creer("CodeAvecSymbole!1234", "1", FauxSocket())
        self.assertFalse(ok2)

    def test_plafond_quatre_joueurs(self):
        code = "AbCdEfGh123456789012"
        ok, _ = self.gest.creer(code, "1", FauxSocket())
        self.assertTrue(ok)
        for cid in ["2", "3", "4"]:
            salle, err = self.gest.rejoindre(code, cid, FauxSocket())
            self.assertIsNotNone(salle)
            self.assertIsNone(err)

        # !fiab : Le 5e joueur doit être refusé
        salle5, err5 = self.gest.rejoindre(code, "5", FauxSocket())
        self.assertIsNone(salle5)
        self.assertIn("4", err5)

    def test_plafond_salles_simultanees(self):
        self.assertTrue(self.gest.creer("SalleNumeroUn1234567", "1", FauxSocket())[0])
        self.assertTrue(self.gest.creer("SalleNumeroDeux12345", "2", FauxSocket())[0])
        ok, err = self.gest.creer("SalleNumeroTrois1234", "3", FauxSocket())
        self.assertFalse(ok)
        self.assertIn("complet", err.lower())

    def test_fermeture_salle_libere_place(self):
        code = "SalleTemporaire12345"
        self.gest.creer(code, "1", FauxSocket())
        self.gest.fermer_salle(code)
        self.assertIsNone(self.gest.obtenir(code))
        self.assertEqual(self.gest.resume()["salles_actives"], 0)


class TestLimiteurIP(unittest.TestCase):
    def test_bloque_au_dela_du_seuil(self):
        lim = LimiteurIP(fenetre_sec=60)
        self.assertTrue(lim.autoriser("rejoindre:1.2.3.4", 2))
        self.assertTrue(lim.autoriser("rejoindre:1.2.3.4", 2))
        self.assertFalse(lim.autoriser("rejoindre:1.2.3.4", 2))


if __name__ == "__main__":
    unittest.main()
