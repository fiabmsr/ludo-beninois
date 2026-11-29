"""!fiab : Point d'entrée HTTP et WebSocket du serveur Ludo Béninois (aucun port admin)."""

import asyncio
import json
import os
import signal
import socket
from aiohttp import web, WSMsgType

import config
from services.limiteur import LimiteurIP
from services.salles import GestionnaireSalles

SALLES = GestionnaireSalles(
    max_salles=config.MAX_SALLES,
    max_joueurs=config.MAX_JOUEURS_SALLE,
    fuseau=config.FUSEAU_HORAIRE,
    fichier_stats=config.FICHIER_STATS,
)
LIMITEUR = LimiteurIP(config.FENETRE_LIMITE_SEC)


def ip_locale():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return "127.0.0.1"


def ip_client(req):
    # !fiab : Ne lit X-Forwarded-For que si un reverse proxy de confiance est activé
    if config.FAIRE_CONFIANCE_PROXY:
        transfere = req.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        if transfere:
            return transfere
    return req.remote or "inconnue"


async def envoyer_json(ws, donnees):
    if not ws.closed:
        try:
            await ws.send_str(json.dumps(donnees, separators=(",", ":")))
        except Exception:
            pass


def page_erreur(code_http, titre, texte):
    corps = (
        f"<!DOCTYPE html><html lang='fr'><head><meta charset='utf-8'>"
        f"<meta name='viewport' content='width=device-width,initial-scale=1.0'>"
        f"<title>{code_http} {titre}</title>"
        f"<link rel='stylesheet' href='/static/css/styles.css'></head>"
        f"<body class='page-erreur'><main class='carte-erreur'>"
        f"<h1>{code_http} {titre}</h1><p>{texte}</p>"
        f"<a class='btn-principal lien-retour' href='/'>Retour au jeu</a>"
        f"</main></body></html>"
    )
    return web.Response(status=code_http, text=corps, content_type="text/html")


@web.middleware
async def middleware_securite(req, handler):
    # !fiab : En-têtes de sécurité systématiques + pages 404/500 propres sans stack trace
    try:
        resp = await handler(req)
    except web.HTTPNotFound:
        resp = page_erreur(404, "Page introuvable", "Cette adresse n'existe pas.")
    except web.HTTPException as err:
        resp = page_erreur(err.status, "Erreur", err.reason or "Requête refusée.")
    except Exception:
        resp = page_erreur(500, "Erreur interne", "Une erreur est survenue côté serveur.")

    if not isinstance(resp, web.WebSocketResponse):
        resp.headers["Cache-Control"] = "no-cache"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "same-origin"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self'; "
        "connect-src 'self' ws: wss:; "
        "img-src 'self' data:; "
        "frame-ancestors 'none'"
    )
    return resp


async def page_accueil(_req):
    return web.FileResponse(os.path.join(config.DOSSIER_BASE, "index.html"))


async def gestion_ws(req):
    ws = web.WebSocketResponse(heartbeat=config.HEARTBEAT_SEC, max_msg_size=config.TAILLE_MAX_MSG)
    await ws.prepare(req)

    client_id = SALLES.nouvel_id_client()
    ip = ip_client(req)
    code_courant = None
    est_hote = False

    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                data = json.loads(msg.data)
            except json.JSONDecodeError:
                continue

            action = data.get("type")

            if action == "creer_salle":
                if not LIMITEUR.autoriser(f"creer:{ip}", config.LIMITE_CREATIONS_SALLE):
                    await envoyer_json(ws, {"type": "erreur", "message": "Trop de créations de salles, patiente une minute."})
                    continue
                code = str(data.get("code", "")).strip().replace("-", "").replace(" ", "").upper()
                ok, err = SALLES.creer(code, client_id, ws)
                if not ok:
                    await envoyer_json(ws, {"type": "erreur", "message": err})
                    continue
                code_courant = code
                est_hote = True
                await envoyer_json(ws, {"type": "salle_creee", "code": code, "clientId": client_id})

            elif action == "rejoindre_salle":
                if not LIMITEUR.autoriser(f"rejoindre:{ip}", config.LIMITE_ESSAIS_CODE):
                    await envoyer_json(ws, {"type": "erreur", "message": "Trop de tentatives, patiente une minute."})
                    continue
                code = str(data.get("code", "")).strip().replace("-", "").replace(" ", "").upper()
                salle, err = SALLES.rejoindre(code, client_id, ws)
                if err:
                    await envoyer_json(ws, {"type": "erreur", "message": err})
                    continue
                code_courant = code
                est_hote = False
                await envoyer_json(ws, {"type": "salle_rejointe", "code": code, "clientId": client_id})
                await envoyer_json(salle["hote"], {
                    "type": "demande_entree",
                    "clientId": client_id,
                    "nom": str(data.get("nom", "Ami"))[:16],
                })

            elif action == "vers_hote" and code_courant and not est_hote:
                salle = SALLES.obtenir(code_courant)
                if salle:
                    await envoyer_json(salle["hote"], {
                        "type": "message_invite",
                        "clientId": client_id,
                        "payload": data.get("payload", {}),
                    })

            elif action == "diffuser" and code_courant and est_hote:
                salle = SALLES.obtenir(code_courant)
                if salle:
                    cible = data.get("cibleId")
                    enveloppe = {"type": "message_hote", "payload": data.get("payload", {})}
                    if cible:
                        dest = salle["clients"].get(str(cible))
                        if dest:
                            await envoyer_json(dest, enveloppe)
                    else:
                        for cid, cws in list(salle["clients"].items()):
                            if cid != client_id:
                                await envoyer_json(cws, enveloppe)

            elif action == "refuser_invite" and code_courant and est_hote:
                cid = str(data.get("clientId", ""))
                if cid and cid != client_id:
                    cws = SALLES.retirer_invite(code_courant, cid)
                    if cws:
                        await envoyer_json(cws, {"type": "erreur", "message": str(data.get("message", "Refusé par l'hôte."))})
                        await cws.close()

    finally:
        if code_courant:
            if est_hote:
                salle = SALLES.fermer_salle(code_courant)
                if salle:
                    for cid, cws in list(salle["clients"].items()):
                        if cid != client_id:
                            await envoyer_json(cws, {"type": "salle_fermee", "message": "L'hôte a quitté la salle."})
                            await cws.close()
            else:
                SALLES.retirer_invite(code_courant, client_id)
                salle = SALLES.obtenir(code_courant)
                if salle:
                    await envoyer_json(salle["hote"], {"type": "invite_parti", "clientId": client_id})

    return ws


def creer_application():
    app = web.Application(middlewares=[middleware_securite])
    app.router.add_get("/", page_accueil)
    app.router.add_get("/ws", gestion_ws)
    app.router.add_static("/static/", os.path.join(config.DOSSIER_BASE, "static"))
    return app


async def tache_entretien():
    # !fiab : Rafraîchit la RAM dans le fichier stats et nettoie le rate limiter toutes les 30s
    while True:
        await asyncio.sleep(30)
        LIMITEUR.nettoyer_inactifs()
        SALLES.ecrire_stats_locales()


async def lire_commandes_terminal():
    # !fiab : Permet de taper directement 'stats' dans le terminal du serveur
    boucle = asyncio.get_running_loop()
    while True:
        ligne = await boucle.run_in_executor(None, input)
        cmd = ligne.strip().lower()
        if cmd == "stats":
            r = SALLES.resume()
            print(f"[{r['heure']}] Salles actives : {r['salles_actives']} | Joueurs : {r['joueurs_connectes']} | RAM : {r['ram_mo']} Mo")


async def main():
    os.environ["TZ"] = config.FUSEAU_HORAIRE
    SALLES.ecrire_stats_locales()

    app = creer_application()
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, config.HOTE_ECOUTE, config.PORT_JEU).start()

    # !fiab : Sur Linux/Mac, kill -USR1 <pid> affiche aussi les stats
    if hasattr(signal, "SIGUSR1"):
        asyncio.get_running_loop().add_signal_handler(
            signal.SIGUSR1,
            lambda: print(SALLES.resume()),
        )

    ip = ip_locale()
    print("Ludo Béninois démarré :")
    print(f"  PC        : http://localhost:{config.PORT_JEU}")
    print(f"  Téléphone : http://{ip}:{config.PORT_JEU}")
    print("  Admin CLI : tape 'stats' ici, ou lance 'python3 stats.py' dans un autre terminal.")

    t1 = asyncio.create_task(tache_entretien())
    try:
        await lire_commandes_terminal()
    except EOFError:
        await asyncio.Event().wait()
    finally:
        t1.cancel()
        if os.path.exists(config.FICHIER_STATS):
            try:
                os.remove(config.FICHIER_STATS)
            except OSError:
                pass


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nServeur arrêté.")
