# Serveur du site : python server.py
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.dont_write_bytecode = True  # pas de __pycache__

from calc import ErreurSaisie, calculer_saisie

DOSSIER = Path(__file__).resolve().parent
HOTE = os.environ.get("HOST", "127.0.0.1")  # 0.0.0.0 en ligne
PORT = int(os.environ.get("PORT", "3000"))
TAILLE_MAX = 500_000  # taille maximale

# Fichiers autorisés
FICHIERS = {
    "/": ("index.html", "text/html"),
    "/index.html": ("index.html", "text/html"),
    "/style.css": ("style.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
    "/charts.js": ("charts.js", "text/javascript"),
}


class Requetes(BaseHTTPRequestHandler):
    timeout = 15  # délai maximal

    def repondre(self, statut, type_contenu, contenu):
        self.send_response(statut)
        self.send_header("Content-Type", type_contenu + "; charset=utf-8")
        self.send_header("Content-Length", str(len(contenu)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(contenu)

    def repondre_json(self, statut, donnees):
        self.repondre(statut, "application/json", json.dumps(donnees, allow_nan=False).encode("utf-8"))

    def do_GET(self):
        fichier = FICHIERS.get(self.path.split("?")[0])
        if not fichier:
            self.repondre(404, "text/plain", "Page introuvable".encode("utf-8"))
            return
        self.repondre(200, fichier[1], (DOSSIER / fichier[0]).read_bytes())

    do_HEAD = do_GET

    def do_POST(self):
        if self.path != "/api/calculer":
            self.repondre_json(404, {"erreur": "Adresse inconnue."})
            return
        try:
            taille = int(self.headers.get("Content-Length", ""))
        except ValueError:
            taille = -1
        if not 0 <= taille <= TAILLE_MAX:
            self.repondre_json(413, {"erreur": "Saisie trop volumineuse."})
            return
        try:
            saisie = json.loads(self.rfile.read(taille))
            self.repondre_json(200, calculer_saisie(saisie))
        except ErreurSaisie as erreur:
            self.repondre_json(400, {"erreur": str(erreur)})
        except (ValueError, ArithmeticError, RecursionError):
            self.repondre_json(400, {"erreur": "Saisie illisible."})

    def log_message(self, *arguments):
        pass  # pas de journal


class Serveur(ThreadingHTTPServer):
    # un seul serveur par port
    allow_reuse_address = os.name != "nt"


def main():
    try:
        serveur = Serveur((HOTE, PORT), Requetes)
    except OSError:
        sys.exit(f"Le port {PORT} est déjà utilisé. Fermez l'autre serveur ou changez la variable PORT.")
    print(f"Site disponible sur http://localhost:{PORT}", flush=True)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        serveur.server_close()


if __name__ == "__main__":
    main()
