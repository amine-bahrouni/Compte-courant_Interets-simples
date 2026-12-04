# Tests : python tests.py
import math
import sys
import unittest

sys.dont_write_bytecode = True

from calc import ErreurSaisie, calculer, calculer_saisie, lire_nombre, num_jour

BASE = {
    "dateArrete": "2026-06-30", "tauxDebiteur": 10, "tauxCrediteur": 10, "base": 360,
    "commissionCompte": 0, "tauxDecouvert": 0, "tauxMouvement": 0, "tva": 0,
}


def op(date, debit, credit, valeur=None, soumis=True):
    return {"date": date, "debit": debit, "credit": credit, "valeur": valeur, "soumis": soumis}


# ---------- Exemples du cours ----------
COURS_OPS = [
    op("2025-12-31", 15250, 0, "2025-12-31", False),  # solde initial
    op("2026-01-01", 0, 2000), op("2026-01-05", 15000, 0), op("2026-01-20", 0, 30000),
    op("2026-01-30", 12000, 0), op("2026-02-15", 0, 8000), op("2026-02-28", 8200, 0),
    op("2026-03-01", 0, 2000), op("2026-03-18", 2000, 0), op("2026-03-30", 0, 2000),
]
COURS = {
    "dateDebut": "2026-01-01", "dateArrete": "2026-03-31", "tauxDebiteur": 13,
    "tauxCrediteur": 0, "base": 360, "commissionCompte": 0, "tauxDecouvert": 0.05,
    "tauxMouvement": 0.025, "tva": 18, "decimales": 3,
}
EXEMPLE = [op("2026-04-01", 0, 10000), op("2026-05-01", 15000, 0), op("2026-05-31", 0, 2000)]


class Cours(unittest.TestCase):
    def test_echelle_p101(self):
        r = calculer(COURS, COURS_OPS)
        self.assertEqual([l["jours"] for l in r["hambourgeoise"]], [1, 4, 15, 10, 16, 13, 1, 17, 12, 1])
        self.assertEqual([l["solde"] for l in r["hambourgeoise"]],
                         [-15250, -13250, -28250, 1750, -10250, -2250, -10450, -8450, -10450, -8450])
        self.assertEqual(r["nombresDebiteurs"], 973200)

    def test_agios_p102_p103(self):
        r = calculer(COURS, COURS_OPS)
        self.assertEqual(r["interetsDebiteurs"], 351.433)
        self.assertEqual([m["montant"] for m in r["plusFortsDecouverts"]], [28250, 10450, 10450])
        self.assertEqual(r["sommeDecouverts"], 49150)
        self.assertEqual(r["commissionDecouvert"], 24.575)
        self.assertEqual(r["mouvementsSoumis"], 37200)
        self.assertEqual(r["commissionMouvement"], 9.3)
        self.assertEqual(r["tva"], 1.674)
        # le cours affiche 366,982 (erreur d'addition)
        self.assertEqual(r["agios"], 386.982)
        self.assertEqual(r["soldeFinal"], -8836.982)

    def test_cout_reel_p105(self):
        p = {**COURS, "dateDebut": "2026-04-01", "dateArrete": "2026-06-30",
             "tauxDebiteur": 9.5, "tauxDecouvert": 0.125, "tauxMouvement": 0, "tva": 0}
        r = calculer(p, [op("2026-04-01", 150000, 0)])
        self.assertEqual(r["interetsDebiteurs"], 3562.5)
        self.assertAlmostEqual(r["coutReel"], (3562.5 + r["commissionDecouvert"]) * 365 * 100 / 13500000)
        cpfd = (500000 + 400000 + 300000) / 800
        self.assertEqual(f"{(3562.5 + cpfd) * 365 / 13500000 * 100:.3f}", "13.688")

    def test_statistiques(self):
        s = calculer(COURS, COURS_OPS)["statistiques"]
        self.assertEqual(s["nombreOperations"], 10)
        self.assertEqual(s["joursTotal"], 90)
        self.assertEqual(s["joursDecouvert"], 80)
        self.assertEqual(s["decouvertMoyen"], 12165)  # 973 200 / 80
        self.assertEqual(s["soldeMoyen"], -10618.889)  # (17 500 - 973 200) / 90
        self.assertEqual(s["plusFortDebiteur"], 28250)
        self.assertEqual(s["plusFortCrediteur"], 1750)
        self.assertEqual(s["totalDebit"], 52450)
        self.assertEqual(s["totalCredit"], 44000)


class ExerciceTD(unittest.TestCase):
    def test_td01_exercice_13(self):
        def ligne(date, debit, credit, valeur, soumis=True):
            return op("2026-" + date, debit, credit, "2026-" + valeur, soumis)

        operations = [
            ligne("07-01", 0, 5000, "07-02"), ligne("07-08", 8000, 0, "07-07"),
            ligne("07-10", 0, 10000, "07-11"), ligne("08-04", 27000, 0, "08-03"),
            ligne("08-07", 0, 10000, "08-08"), ligne("08-18", 25000, 0, "08-19", False),
            ligne("08-18", 0, 36000, "08-19"), ligne("09-03", 9000, 0, "09-02"),
            ligne("09-15", 3000, 0, "09-14"), ligne("09-18", 0, 10000, "09-19"),
            ligne("09-29", 0, 13000, "09-30"), ligne("09-30", 6000, 0, "09-29"),
        ]
        p = {**COURS, "dateDebut": "2026-07-01", "dateArrete": "2026-09-30", "tauxDebiteur": 9,
             "tva": 0}
        r = calculer(p, operations)
        self.assertEqual(r["nombresDebiteurs"], 390000)
        self.assertEqual(r["interetsDebiteurs"], 97.5)
        self.assertEqual(r["commissionDecouvert"], 17)
        self.assertEqual(r["commissionMouvement"], 13.25)
        self.assertEqual(r["agios"], 127.75)
        self.assertEqual(r["soldeFinal"], 5872.25)
        self.assertEqual(f"{r['coutReel']:.3f}", "11.956")


class Autres(unittest.TestCase):
    def test_trois_methodes_a_taux_reciproques(self):
        r = calculer(BASE, EXEMPLE)
        self.assertEqual(r["interetsCrediteurs"], 83.33)
        self.assertEqual(r["interetsDebiteurs"], 66.67)
        self.assertEqual(r["directe"]["interets"], 16.67)
        self.assertEqual(r["indirecte"]["interets"], 16.67)

    def test_classement_par_date_de_valeur(self):
        r = calculer(BASE, [EXEMPLE[2], EXEMPLE[0], EXEMPLE[1]])
        self.assertEqual([l["solde"] for l in r["hambourgeoise"]], [10000, -5000, -3000])

    def test_meme_date_de_valeur(self):
        r = calculer(BASE, [op("2026-04-01", 500, 0), op("2026-04-01", 0, 800)])
        self.assertEqual(len(r["hambourgeoise"]), 1)
        self.assertEqual(r["sommeDecouverts"], 0)
        self.assertIsNone(r["coutReel"])

    def test_saisies_invalides(self):
        cas = [
            (BASE, [], "au moins une"),
            (BASE, [op("2026-07-01", 0, 5)], "arrêté"),
            (BASE, [op("2026-04-01", 5, 5)], "soit"),
            ({**BASE, "tauxDebiteur": math.nan}, EXEMPLE, "Taux débiteur"),
            ({**BASE, "dateDebut": "2026-07-01"}, EXEMPLE, "début"),
        ]
        for parametres, operations, message in cas:
            with self.assertRaisesRegex(ErreurSaisie, message):
                calculer(parametres, operations)
        self.assertIsNone(num_jour("2026-02-30"))
        self.assertTrue(math.isnan(lire_nombre("12abc")))
        self.assertEqual(lire_nombre("1 250,50"), 1250.5)

    def test_saisie_du_formulaire(self):
        saisie = {
            "parametres": {"dateArrete": "2026-06-30", "tauxDebiteur": "10", "tauxCrediteur": "10",
                           "base": "360", "devise": "DT"},
            "operations": [
                {"date": "2026-04-01", "credit": "10 000,5", "soumis": True},
                {"date": "", "libelle": "", "debit": "", "credit": "", "valeur": "", "soumis": True},
            ],
        }
        r = calculer_saisie(saisie)
        self.assertEqual(r["soldeAvant"], 10000.5)
        self.assertEqual(r["statistiques"]["nombreOperations"], 1)
        with self.assertRaises(ErreurSaisie):
            calculer_saisie([])


if __name__ == "__main__":
    unittest.main()
