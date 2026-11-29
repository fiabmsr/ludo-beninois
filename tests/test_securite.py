"""!fiab : Tests HTTP sur les en-têtes de sécurité, les pages 404 et l'absence de route admin."""

import unittest
from aiohttp.test_utils import AioHTTPTestCase

import serveur


class TestSecuriteHTTP(AioHTTPTestCase):
    async def get_application(self):
        return serveur.creer_application()

    async def test_entetes_securite_sur_accueil(self):
        async with self.client.get("/") as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Cache-Control"), "no-cache")
            self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
            self.assertEqual(resp.headers.get("Referrer-Policy"), "same-origin")
            csp = resp.headers.get("Content-Security-Policy", "")
            self.assertIn("default-src 'self'", csp)
            self.assertNotIn("unsafe-inline", csp)
            self.assertNotIn("tailwindcss", csp)

    async def test_ip_client_ignore_proxy_par_defaut(self):
        class FausseRequete:
            remote = "192.168.1.10"
            headers = {"X-Forwarded-For": "10.0.0.99"}

        self.assertEqual(serveur.ip_client(FausseRequete()), "192.168.1.10")

    async def test_route_admin_absente_et_404_propre(self):
        # !fiab : Aucune route /stats ou /admin ne doit exister en HTTP
        async with self.client.get("/stats") as resp:
            self.assertEqual(resp.status, 404)
            corps = await resp.text()
            self.assertIn("404", corps)
            self.assertNotIn("Traceback", corps)


if __name__ == "__main__":
    unittest.main()
