# Mathématiques financières — Compte courant

Application web sur les **intérêts simples appliqués au compte courant**. On saisit les opérations, les taux et la date d'arrêté ; elle calcule l'échelle d'intérêts (méthodes hambourgeoise, directe et indirecte), les agios, le coût réel du découvert et le solde après arrêté, avec statistiques, graphiques, export CSV et mode sombre.

## Lancer

Python 3, sans bibliothèque à installer :

```
python server.py      # puis ouvrir http://localhost:3000
python tests.py       # vérifier les calculs
```

**Saisie :** crédit = versement, débit = retrait. Sans date de valeur, la date d'opération est retenue. Un solde initial se saisit en première ligne, case « Comm. » décochée.

## Formules

C = capital, t = taux annuel (%), n = jours, B = base (360 ou 365).

**Intérêt simple et méthode des nombres**

```
I = C × t × n / (100 × B)
N = C × n ;  D = 100 × B / t ;  I = N / D
```

**Méthode hambourgeoise** (opérations classées par date de valeur)

```
Solde = solde précédent + crédit − débit
n     = date de valeur suivante (ou arrêté) − date de valeur
N     = |solde| × n          (débiteur si solde < 0, sinon créditeur)
Intérêts = Σ nombres × t / (100 × B)     (débiteurs et créditeurs séparés)
```

**Agios**

```
CPFD       = Σ plus forts découverts mensuels × taux CPFD / 100
Mouvement  = Σ débits soumis × taux / 100
TVA        = (mouvement + tenue de compte) × taux TVA / 100
Agios      = intérêts débiteurs + CPFD + mouvement + tenue de compte + TVA
Solde après arrêté = solde avant arrêté + intérêts créditeurs − agios
```

**Coût réel du découvert** (hors TVA et tenue de compte)

```
Taux réel (%) = (intérêts débiteurs + CPFD + mouvement) × 365 × 100 / Σ nombres débiteurs
```

**Méthodes directe et indirecte** (seulement si taux débiteur = taux créditeur)

```
Directe   : n = arrêté − date de valeur
            Intérêts = (Σ N crédit − Σ N débit) × t / (100 × B)

Indirecte : n = date de valeur − époque (première date de valeur)
            NS = (Σ crédits − Σ débits) × (arrêté − époque)
            Intérêts = [NS − (Σ N crédit − Σ N débit)] × t / (100 × B)
```

**Statistiques**

```
Solde moyen     = (Σ N créditeurs − Σ N débiteurs) / total des jours
Découvert moyen = Σ N débiteurs / jours à découvert
```

Arrondi : 3 décimales en DT, 2 pour les autres devises.

## Exemple du cours (01/01 au 31/03)

Solde initial débiteur 15 250 DT, t = 13 %, CPFD 0,05 %, mouvement 0,025 %, TVA 18 %.

| Élément | Résultat |
|---|---|
| Nombres débiteurs | 973 200 |
| Intérêts débiteurs | 351,433 DT |
| CPFD | 24,575 DT |
| Commission de mouvement | 9,300 DT |
| TVA | 1,674 DT |
| **Total des agios** | **386,982 DT** |
| Solde après arrêté | −8 836,982 DT |
| Coût réel du découvert | 14,451 % |

## Exercice du TD (TD01, n° 13)

Exercice utilisé : **n° 13 du TD01** (« Travail à faire », cours *Introduction aux Systèmes Financiers & Gestion Bancaire*). Il se charge avec le bouton « Exercice 13 (TD) » de la page Opérations.

**Énoncé (résumé).** Le 01/07, le compte courant de la société ABZ présente un solde de 5 000 DT. Calculer les agios au 30/09 et le coût réel du découvert, avec : taux de découvert 9 % (TMM 5 % + 4 %), CPFD 0,05 %, commission de mouvement 0,03 %, crédits non rémunérés, sans jours de banque.

| Date | Opération | Débit | Crédit |
|---|---|---|---|
| 08/07 | Virement effectué par la société | 8 000 | |
| 10/07 | Remise de chèque à l'encaissement | | 10 000 |
| 04/08 | Effet domicilié | 27 000 | |
| 07/08 | Versement chèque | | 10 000 |
| 18/08 | Retrait en espèces | 25 000 | |
| 18/08 | Versement chèque | | 36 000 |
| 03/09 | Effet domicilié | 9 000 | |
| 15/09 | Virement ordonné par la société | 3 000 | |
| 18/09 | Versement en espèces | | 10 000 |
| 29/09 | Versement en espèces | | 13 000 |
| 30/09 | Effet domicilié | 6 000 | |

**Résultats :** nombres débiteurs 390 000, intérêts 97,500 DT, CPFD 17,000 DT, mouvement 13,250 DT, **agios 127,750 DT**, solde 5 872,250 DT, coût réel 11,956 %.

Conventions du corrigé : dates de valeur décalées d'un jour (débit la veille, crédit le lendemain) ; commission de mouvement à 0,025 % (l'énoncé indique 0,03 %) ; le retrait et le versement du 18/08 ont la même date de valeur et le retrait n'est pas soumis à la commission.

## Fichiers

`calc.py` (calculs) · `server.py` (serveur) · `tests.py` (tests) · `index.html`, `style.css`, `app.js`, `charts.js` (interface)
