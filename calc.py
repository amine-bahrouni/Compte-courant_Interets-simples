# Calculs du compte courant (crédit = versement, débit = retrait).
import math
import re
import sys
from datetime import date

EPOQUE = date(1970, 1, 1).toordinal()
MAX_OPERATIONS = 2000
MAX_MONTANT = 1e15

NOMS = {
    "tauxDebiteur": "Taux débiteur",
    "tauxCrediteur": "Taux créditeur",
    "commissionCompte": "Commission de tenue de compte",
    "tauxDecouvert": "Commission du plus fort découvert",
    "tauxMouvement": "Commission de mouvement",
    "tva": "TVA",
}


# Erreur de saisie.
class ErreurSaisie(ValueError):
    pass


# Date -> numéro de jour.
def num_jour(iso):
    m = re.fullmatch(r"([0-9]{4})-([0-9]{2})-([0-9]{2})", iso or "")
    if not m:
        return None
    try:
        return date(int(m[1]), int(m[2]), int(m[3])).toordinal() - EPOQUE
    except ValueError:
        return None


def date_du_jour(numero):
    return date.fromordinal(numero + EPOQUE)


# Texte -> nombre.
def lire_nombre(texte):
    s = re.sub(r"\s", "", "" if texte is None else str(texte)).replace(",", ".", 1)
    if s == "":
        return 0.0
    if not re.fullmatch(r"-?([0-9]+(\.[0-9]*)?|\.[0-9]+)", s):
        return math.nan
    x = float(s)
    return x if abs(x) <= MAX_MONTANT else math.nan


# Arrondi.
def arrondi(x, decimales=2):
    k = 10 ** decimales
    valeur = math.floor(abs(x) * k * (1 + sys.float_info.epsilon) + 0.5) / k
    return -valeur if x < 0 and valeur else valeur


# Plus fort découvert par mois.
def decouverts_par_mois(mois, premier, dernier, montant):
    if premier > dernier:
        return
    d, fin = date_du_jour(premier), date_du_jour(dernier)
    annee, m = d.year, d.month
    while (annee, m) <= (fin.year, fin.month):
        cle = f"{annee:04d}-{m:02d}"
        mois[cle] = max(mois.get(cle, 0), montant)
        annee, m = (annee + 1, 1) if m == 12 else (annee, m + 1)


# Calcule le compte.
def calculer(p, operations):
    decimales = p.get("decimales", 2)

    def r(x):
        return arrondi(x, decimales)

    arrete = num_jour(p.get("dateArrete"))
    if arrete is None:
        raise ErreurSaisie("Indiquez une date d'arrêté valide.")
    debut = None
    if p.get("dateDebut"):
        debut = num_jour(p["dateDebut"])
        if debut is None or debut > arrete:
            raise ErreurSaisie("Le début de période doit être une date antérieure à l'arrêté.")
    base = p.get("base")
    if base not in (360, 365):
        raise ErreurSaisie("La base doit être 360 ou 365 jours.")
    for cle, nom in NOMS.items():
        if not p[cle] >= 0:
            raise ErreurSaisie(nom + " : saisissez un nombre positif ou nul.")
    if not operations:
        raise ErreurSaisie("Ajoutez au moins une opération.")
    if len(operations) > MAX_OPERATIONS:
        raise ErreurSaisie(f"Pas plus de {MAX_OPERATIONS} opérations.")

    ops = []
    for i, o in enumerate(operations):
        ligne = f"Ligne {i + 1} : "
        debit, credit = o["debit"], o["credit"]
        if not (debit >= 0 and credit >= 0):
            raise ErreurSaisie(ligne + "montant invalide.")
        if (debit > 0) == (credit > 0):
            raise ErreurSaisie(ligne + "remplissez soit le débit, soit le crédit.")
        date_valeur = o.get("valeur") or o.get("date")
        v = num_jour(date_valeur)
        jour = num_jour(o.get("date"))
        if jour is None or v is None:
            raise ErreurSaisie(ligne + "date invalide.")
        if v > arrete or jour > arrete:
            raise ErreurSaisie(ligne + "la date dépasse la date d'arrêté.")
        ops.append({
            "date": o["date"], "libelle": o.get("libelle") or "", "debit": debit,
            "credit": credit, "valeur": date_valeur, "v": v,
            "soumis": o.get("soumis") is not False,
        })
    ops.sort(key=lambda o: o["v"])  # tri par date de valeur

    # --- Méthode hambourgeoise ---
    groupes = []
    for o in ops:
        if not groupes or groupes[-1]["v"] != o["v"]:
            groupes.append({"v": o["v"], "valeur": o["valeur"], "libelles": [], "debit": 0, "credit": 0})
        g = groupes[-1]
        if o["libelle"]:
            g["libelles"].append(o["libelle"])
        g["debit"] = r(g["debit"] + o["debit"])
        g["credit"] = r(g["credit"] + o["credit"])

    solde = nb_debiteurs = nb_crediteurs = 0
    mois = {}  # découvert maximal par mois
    hambourgeoise = []
    for i, g in enumerate(groupes):
        solde = r(solde + g["credit"] - g["debit"])
        suivante = groupes[i + 1]["v"] if i + 1 < len(groupes) else arrete
        jours = suivante - g["v"]
        nombre = abs(solde) * jours
        nd = nombre if solde < 0 else 0
        nc = nombre if solde > 0 else 0
        nb_debiteurs += nd
        nb_crediteurs += nc
        if solde < 0:
            premier = g["v"] if debut is None else max(g["v"], debut)
            decouverts_par_mois(mois, premier, max(suivante - 1, g["v"]), -solde)
        hambourgeoise.append({
            "valeur": g["valeur"], "libelle": " + ".join(g["libelles"]),
            "debit": g["debit"], "credit": g["credit"], "solde": solde, "jours": jours,
            "nombreDebiteur": nd, "nombreCrediteur": nc,
        })

    # --- Agios ---
    interets_debiteurs = r(nb_debiteurs * p["tauxDebiteur"] / (100 * base))
    interets_crediteurs = r(nb_crediteurs * p["tauxCrediteur"] / (100 * base))
    plus_forts = [{"mois": cle, "montant": montant} for cle, montant in sorted(mois.items())]
    somme_decouverts = r(sum(m["montant"] for m in plus_forts))
    commission_decouvert = r(somme_decouverts * p["tauxDecouvert"] / 100)
    mouvements_soumis = r(sum(o["debit"] for o in ops if o["soumis"]))
    commission_mouvement = r(mouvements_soumis * p["tauxMouvement"] / 100)
    commission_compte = r(p["commissionCompte"])
    # TVA sur les commissions
    tva = r((commission_mouvement + commission_compte) * p["tva"] / 100)
    agios = r(interets_debiteurs + commission_decouvert + commission_mouvement + commission_compte + tva)
    # Coût réel (365 jours)
    cout_reel = None
    if nb_debiteurs > 0:
        cout_reel = ((interets_debiteurs + commission_decouvert + commission_mouvement)
                     * 365 * 100 / nb_debiteurs)
    solde_avant = solde
    solde_final = r(solde_avant + interets_crediteurs - agios)

    # --- Directe et indirecte (mêmes taux) ---
    directe = indirecte = None
    if p["tauxDebiteur"] == p["tauxCrediteur"]:
        taux = p["tauxDebiteur"]

        def interet(solde_nombres):
            return r(solde_nombres * taux / (100 * base))

        def detail(nombre_de_jours):
            lignes = []
            for o in ops:
                n = nombre_de_jours(o)
                lignes.append({**o, "jours": n, "nombreDebiteur": o["debit"] * n,
                               "nombreCrediteur": o["credit"] * n})
            return {
                "lignes": lignes,
                "capitauxDebit": sum(o["debit"] for o in ops),
                "capitauxCredit": sum(o["credit"] for o in ops),
                "nombresDebit": sum(l["nombreDebiteur"] for l in lignes),
                "nombresCredit": sum(l["nombreCrediteur"] for l in lignes),
            }

        directe = detail(lambda o: arrete - o["v"])
        directe["interets"] = interet(directe["nombresCredit"] - directe["nombresDebit"])

        epoque = ops[0]["v"]
        indirecte = detail(lambda o: o["v"] - epoque)
        indirecte["epoque"] = ops[0]["valeur"]
        indirecte["joursTotal"] = arrete - epoque
        indirecte["nombreDuSolde"] = ((indirecte["capitauxCredit"] - indirecte["capitauxDebit"])
                                      * indirecte["joursTotal"])
        indirecte["interets"] = interet(
            indirecte["nombreDuSolde"] - (indirecte["nombresCredit"] - indirecte["nombresDebit"]))

    # --- Statistiques ---
    jours_total = sum(l["jours"] for l in hambourgeoise)
    jours_decouvert = sum(l["jours"] for l in hambourgeoise if l["solde"] < 0)
    statistiques = {
        "nombreOperations": len(ops),
        "totalDebit": r(sum(o["debit"] for o in ops)),
        "totalCredit": r(sum(o["credit"] for o in ops)),
        "joursTotal": jours_total,
        "joursDecouvert": jours_decouvert,
        "soldeMoyen": r((nb_crediteurs - nb_debiteurs) / jours_total) if jours_total else None,
        "decouvertMoyen": r(nb_debiteurs / jours_decouvert) if jours_decouvert else None,
        "plusFortDebiteur": max([0, *(-l["solde"] for l in hambourgeoise)]),
        "plusFortCrediteur": max([0, *(l["solde"] for l in hambourgeoise)]),
    }

    return {
        "statistiques": statistiques, "hambourgeoise": hambourgeoise,
        "directe": directe, "indirecte": indirecte,
        "nombresDebiteurs": nb_debiteurs, "nombresCrediteurs": nb_crediteurs,
        "interetsDebiteurs": interets_debiteurs, "interetsCrediteurs": interets_crediteurs,
        "plusFortsDecouverts": plus_forts, "sommeDecouverts": somme_decouverts,
        "commissionDecouvert": commission_decouvert, "mouvementsSoumis": mouvements_soumis,
        "commissionMouvement": commission_mouvement, "commissionCompte": commission_compte,
        "tva": tva, "agios": agios, "coutReel": cout_reel,
        "soldeAvant": solde_avant, "soldeFinal": solde_final,
    }


# Lit le formulaire puis calcule.
def calculer_saisie(saisie):
    p = saisie.get("parametres") if isinstance(saisie, dict) else None
    operations = saisie.get("operations") if isinstance(saisie, dict) else None
    if not isinstance(p, dict) or not isinstance(operations, list):
        raise ErreurSaisie("Saisie illisible.")

    def texte(source, cle):
        valeur = source.get(cle)
        return "" if valeur is None else str(valeur)

    parametres = {cle: lire_nombre(p.get(cle)) for cle in NOMS}
    parametres.update(
        dateDebut=texte(p, "dateDebut"),
        dateArrete=texte(p, "dateArrete"),
        base=lire_nombre(p.get("base")),
        # DT : 3 décimales
        decimales=3 if p.get("devise") == "DT" else 2,
    )

    lignes = []
    for o in operations:
        if not isinstance(o, dict):
            raise ErreurSaisie("Saisie illisible.")
        champs = {cle: texte(o, cle) for cle in ("date", "libelle", "debit", "credit", "valeur")}
        if not any(champs.values()):
            continue  # ligne vide
        champs["debit"] = lire_nombre(champs["debit"])
        champs["credit"] = lire_nombre(champs["credit"])
        champs["soumis"] = o.get("soumis")
        lignes.append(champs)

    return calculer(parametres, lignes)
