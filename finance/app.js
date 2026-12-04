/* Gère la page : saisie et affichage */
(function () {
  "use strict";

  const CLE = "compte-courant-v2";
  const CHAMPS = ["dateDebut", "dateArrete", "tauxDebiteur", "tauxCrediteur", "base",
    "commissionCompte", "tauxDecouvert", "tauxMouvement", "tva", "devise"];

  /* Exemple du cours */
  const mouvement = (valeur, debit, credit, libelle) =>
    ({ date: valeur, libelle: libelle || (debit ? "Mouvement débiteur" : "Mouvement créditeur"),
      debit, credit, valeur, soumis: true });
  const EXEMPLE = {
    parametres: {
      dateDebut: "2026-01-01", dateArrete: "2026-03-31", tauxDebiteur: "13", tauxCrediteur: "0",
      base: "360", commissionCompte: "0", tauxDecouvert: "0,05", tauxMouvement: "0,025",
      tva: "18", devise: "DT",
    },
    operations: [
      { ...mouvement("2025-12-31", "15250", "", "Solde initial"), soumis: false },
      mouvement("2026-01-01", "", "2000"), mouvement("2026-01-05", "15000", ""),
      mouvement("2026-01-20", "", "30000"), mouvement("2026-01-30", "12000", ""),
      mouvement("2026-02-15", "", "8000"), mouvement("2026-02-28", "8200", ""),
      mouvement("2026-03-01", "", "2000"), mouvement("2026-03-18", "2000", ""),
      mouvement("2026-03-30", "", "2000"),
    ],
  };

  /* Exercice 13 du TD (chiffres du corrigé : mouvement 0,025 %) */
  const op = (date, libelle, debit, credit, valeur, soumis = Boolean(debit)) =>
    ({ date: "2026-" + date, libelle, debit, credit, valeur: "2026-" + valeur, soumis });
  const EXERCICE = {
    parametres: {
      dateDebut: "2026-07-01", dateArrete: "2026-09-30", tauxDebiteur: "9", tauxCrediteur: "0",
      base: "360", commissionCompte: "0", tauxDecouvert: "0,05", tauxMouvement: "0,025",
      tva: "0", devise: "DT",
    },
    operations: [
      op("07-01", "Solde créditeur initial", "", "5000", "07-02"),
      op("07-08", "Virement effectué par la société", "8000", "", "07-07"),
      op("07-10", "Remise de chèque à l'encaissement", "", "10000", "07-11"),
      op("08-04", "Effet domicilié", "27000", "", "08-03"),
      op("08-07", "Versement chèque", "", "10000", "08-08"),
      op("08-18", "Retrait en espèces", "25000", "", "08-19", false),
      op("08-18", "Versement chèque", "", "36000", "08-19"),
      op("09-03", "Effet domicilié", "9000", "", "09-02"),
      op("09-15", "Virement ordonné par la société", "3000", "", "09-14"),
      op("09-18", "Versement en espèces", "", "10000", "09-19"),
      op("09-29", "Versement en espèces", "", "13000", "09-30"),
      op("09-30", "Effet domicilié", "6000", "", "09-29"),
    ],
  };

  const $ = (id) => document.getElementById(id);
  const lignes = $("lignes");
  let onglet = "hambourgeoise";
  let resultat = null;

  function el(balise, attributs, ...enfants) {
    const n = document.createElement(balise);
    for (const cle in attributs) n.setAttribute(cle, attributs[cle]);
    n.append(...enfants);
    return n;
  }

  /* DT : 3 décimales */
  const decimales = () => ($("devise").value === "DT" ? 3 : 2);
  const fmt = (x) => x.toLocaleString("fr-FR",
    { minimumFractionDigits: decimales(), maximumFractionDigits: decimales() });
  const montant = (x) => fmt(x) + " " + $("devise").value;
  const ouVide = (x) => (x ? fmt(x) : "");
  const dateFr = (iso) => iso.split("-").reverse().join("/");

  /* Saisie */
  function ajouterLigne(o = {}) {
    const tr = el("tr", {});
    const champ = (nom, type, etiquette, classe) => {
      const i = el("input", { type, "data-nom": nom, "aria-label": etiquette });
      if (classe) { i.className = classe; i.inputMode = "decimal"; }
      i.value = o[nom] || "";
      tr.append(el("td", {}, i));
    };
    champ("date", "date", "Date d'opération");
    champ("libelle", "text", "Libellé");
    champ("debit", "text", "Débit", "num");
    champ("credit", "text", "Crédit", "num");
    champ("valeur", "date", "Date de valeur");
    const soumis = el("input", {
      type: "checkbox", "data-nom": "soumis", "aria-label": "Soumise à la commission de mouvement",
    });
    soumis.checked = o.soumis !== false;
    tr.append(el("td", {}, soumis));
    const supprimer = el("button", { type: "button", class: "ghost", "aria-label": "Supprimer la ligne" }, "×");
    supprimer.addEventListener("click", () => { tr.remove(); actualiser(); });
    tr.append(el("td", {}, supprimer));
    lignes.append(tr);
    return tr;
  }

  function lireSaisie() {
    const parametres = {};
    CHAMPS.forEach((c) => { parametres[c] = $(c).value; });
    const operations = [...lignes.children].map((tr) => {
      const o = {};
      tr.querySelectorAll("input").forEach((i) => {
        o[i.dataset.nom] = i.type === "checkbox" ? i.checked : i.value;
      });
      return o;
    });
    return { parametres, operations };
  }

  function charger(etat) {
    CHAMPS.forEach((c) => { $(c).value = etat.parametres[c] ?? ""; });
    lignes.replaceChildren();
    etat.operations.forEach(ajouterLigne);
    actualiser();
  }

  /* Calcul (serveur Python) */
  let attenteCalcul;
  let numeroDemande = 0;

  function actualiser() {
    const saisie = lireSaisie();
    try { localStorage.setItem(CLE, JSON.stringify(saisie)); } catch (e) { /* pas de stockage */ }
    /* attend la fin de la frappe */
    clearTimeout(attenteCalcul);
    const numero = ++numeroDemande;
    attenteCalcul = setTimeout(() => calculer(saisie, numero), 120);
  }

  async function calculer(saisie, numero) {
    let recu = null, message = "";
    try {
      const reponse = await fetch("/api/calculer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saisie),
      });
      const donnees = await reponse.json();
      if (reponse.ok) recu = donnees;
      else message = donnees.erreur;
    } catch (e) {
      message = "Le serveur Python ne répond pas. Lancez « python server.py », puis rechargez la page.";
    }
    if (numero !== numeroDemande) return; /* réponse dépassée */

    resultat = recu;
    $("message").textContent = message;
    $("message").hidden = !!resultat;
    $("sortie").hidden = !resultat;
    $("statsSortie").hidden = !resultat;
    $("exporter").disabled = !resultat;
    if (resultat) { afficher(); afficherStatistiques(); }
  }

  /* Affichage */
  function carte(titre, valeur, classe) {
    return el("div", { class: "carte" }, el("span", {}, titre), el("strong", { class: classe || "" }, valeur));
  }

  const sens = (x) => (x < 0 ? "debiteur" : x > 0 ? "crediteur" : "");
  const libelleSens = (x) => (x < 0 ? " (débiteur)" : x > 0 ? " (créditeur)" : "");

  function tableau(entetes, corps, pied) {
    /* entêtes : [texte, nombre ?] */
    const cellule = (balise, texte, i) =>
      el(balise, entetes[i][1] ? { class: "num" } : {}, String(texte));
    const rangee = (balise, valeurs) => el("tr", {}, ...valeurs.map((v, i) => cellule(balise, v, i)));
    const t = el("table", {},
      el("thead", {}, rangee("th", entetes.map((e) => e[0]))),
      el("tbody", {}, ...corps.map((l) => rangee("td", l))));
    if (pied) t.append(el("tfoot", {}, ...pied.map((l) => rangee("td", l))));
    return el("div", { class: "scroll" }, t);
  }

  const entier = (x) => (x ? Math.round(x).toLocaleString("fr-FR") : "");

  function vueHambourgeoise(r) {
    return tableau(
      [["Date de valeur"], ["Libellé"], ["Débit", 1], ["Crédit", 1], ["Solde", 1],
        ["Jours", 1], ["Nombres débiteurs", 1], ["Nombres créditeurs", 1]],
      r.hambourgeoise.map((l) => [dateFr(l.valeur), l.libelle, ouVide(l.debit), ouVide(l.credit),
        fmt(l.solde), l.jours, entier(l.nombreDebiteur), entier(l.nombreCrediteur)]),
      [["Totaux", "", "", "", fmt(r.soldeAvant), "",
        entier(r.nombresDebiteurs) || "0", entier(r.nombresCrediteurs) || "0"]]);
  }

  function vueCapitaux(m, titreJours) {
    return tableau(
      [["Date de valeur"], ["Libellé"], ["Débit", 1], ["Crédit", 1], [titreJours, 1],
        ["Nombres débit", 1], ["Nombres crédit", 1]],
      m.lignes.map((l) => [dateFr(l.valeur), l.libelle, ouVide(l.debit), ouVide(l.credit),
        l.jours, entier(l.nombreDebiteur), entier(l.nombreCrediteur)]),
      [["Totaux", "", fmt(m.capitauxDebit), fmt(m.capitauxCredit), "",
        entier(m.nombresDebit) || "0", entier(m.nombresCredit) || "0"]]);
  }

  function afficherOnglet() {
    document.querySelectorAll("[data-onglet]").forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.onglet === onglet)));
    const r = resultat, zone = $("tableau");
    if (onglet === "hambourgeoise") { zone.replaceChildren(vueHambourgeoise(r)); return; }

    const m = r[onglet];
    if (!m) {
      zone.replaceChildren(el("p", { class: "callout" },
        "Cette méthode suppose des taux réciproques. Saisissez le même taux débiteur et créditeur pour l'afficher."));
      return;
    }
    const contenu = [vueCapitaux(m, onglet === "directe" ? "Jours jusqu'à l'arrêté" : "Jours depuis l'époque")];
    if (onglet === "indirecte") {
      contenu.push(el("p", { class: "hint" },
        "Époque : " + dateFr(m.epoque) + ". Nombre du solde des capitaux sur " + m.joursTotal +
        " jours : " + Math.round(m.nombreDuSolde).toLocaleString("fr-FR") + "."));
    }
    contenu.push(el("p", {}, "Solde des intérêts : ",
      el("strong", { class: sens(m.interets) }, montant(Math.abs(m.interets)) + libelleSens(m.interets))));
    zone.replaceChildren(...contenu);
  }

  function detailDecouvert(r) {
    const details = r.plusFortsDecouverts
      .map((m) => m.mois.split("-").reverse().join("/") + " : " + fmt(m.montant));
    return "Commission du plus fort découvert" + (details.length ? " (" + details.join(" ; ") + ")" : "");
  }

  function afficher() {
    const r = resultat;
    const pourcent = (x) => (x === null ? "—" : x.toLocaleString("fr-FR",
      { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + " %");
    $("cartes").replaceChildren(
      carte("Intérêts débiteurs", montant(r.interetsDebiteurs), "debiteur"),
      carte("Intérêts créditeurs", montant(r.interetsCrediteurs), "crediteur"),
      carte("Total des agios", montant(r.agios), "debiteur"),
      carte("Somme des plus forts découverts", montant(r.sommeDecouverts)),
      carte("Coût réel du découvert", pourcent(r.coutReel)),
      carte("Solde après arrêté" + libelleSens(r.soldeFinal), montant(Math.abs(r.soldeFinal)), sens(r.soldeFinal)));

    afficherOnglet();

    const signe = (x, s) => (x ? s + " " : "") + montant(x);
    const releve = [
      ["Solde avant arrêté", montant(r.soldeAvant)],
      ["Intérêts créditeurs", signe(r.interetsCrediteurs, "+")],
      ["Intérêts débiteurs", signe(r.interetsDebiteurs, "−")],
      ["Commission de tenue de compte", signe(r.commissionCompte, "−")],
      [detailDecouvert(r), signe(r.commissionDecouvert, "−")],
      ["Commission de mouvement (sur " + montant(r.mouvementsSoumis) + ")", signe(r.commissionMouvement, "−")],
      ["TVA sur commissions", signe(r.tva, "−")],
      ["Total des agios", montant(r.agios)],
      ["Solde après arrêté", montant(r.soldeFinal)],
    ];
    $("arrete").replaceChildren(el("table", { class: "releve" }, el("tbody", {},
      ...releve.map(([a, b]) => el("tr", {}, el("th", { scope: "row" }, a), el("td", { class: "num" }, b))))));
  }

  /* Statistiques */
  function afficherStatistiques() {
    const r = resultat, s = r.statistiques;
    const ouTiret = (x) => (x === null ? "—" : montant(x));
    const part = s.joursTotal ? Math.round(s.joursDecouvert / s.joursTotal * 100) : 0;
    $("tuiles").replaceChildren(
      carte("Opérations", String(s.nombreOperations)),
      carte("Total des débits", montant(s.totalDebit)),
      carte("Total des crédits", montant(s.totalCredit)),
      carte("Solde moyen" + (s.soldeMoyen === null ? "" : libelleSens(s.soldeMoyen)),
        s.soldeMoyen === null ? "—" : montant(Math.abs(s.soldeMoyen))),
      carte("Jours à découvert", s.joursDecouvert + " / " + s.joursTotal + " (" + part + " %)"),
      carte("Découvert moyen", ouTiret(s.decouvertMoyen)),
      carte("Plus fort solde débiteur", montant(s.plusFortDebiteur)),
      carte("Plus fort solde créditeur", montant(s.plusFortCrediteur)));

    /* date -> numéro de jour */
    const jour = (iso) => Date.parse(iso) / 86400000;
    Graphiques.solde($("graphSolde"),
      r.hambourgeoise.map((l) => ({ jour: jour(l.valeur), solde: l.solde })),
      jour($("dateArrete").value), montant);

    Graphiques.barres($("graphAgios"), [
      { nom: "Intérêts débiteurs", valeur: r.interetsDebiteurs },
      { nom: "Plus fort découvert", valeur: r.commissionDecouvert },
      { nom: "Mouvement", valeur: r.commissionMouvement },
      { nom: "Tenue de compte", valeur: r.commissionCompte },
      { nom: "TVA", valeur: r.tva },
    ], montant, Graphiques.CREDIT);

    Graphiques.barres($("graphMois"),
      r.plusFortsDecouverts.map((m) => ({ nom: m.mois.split("-").reverse().join("/"), valeur: m.montant })),
      montant, Graphiques.DEBIT);
  }

  /* Export CSV */
  function exporterCsv() {
    if (!resultat) return;
    const r = resultat;
    const nombre = (x) => x.toFixed(decimales()).replace(".", ",");
    const texte = (t) => {
      /* évite les formules dans Excel */
      const sur = /^[=+\-@\t\r]/.test(t) ? "'" + t : t;
      return '"' + sur.replace(/"/g, '""') + '"';
    };
    const rangees = [
      ["Date de valeur", "Libellé", "Débit", "Crédit", "Solde", "Jours", "Nombres débiteurs", "Nombres créditeurs"],
      ...r.hambourgeoise.map((l) => [dateFr(l.valeur), texte(l.libelle), nombre(l.debit), nombre(l.credit),
        nombre(l.solde), l.jours, nombre(l.nombreDebiteur), nombre(l.nombreCrediteur)]),
      [],
      ["Solde avant arrêté", nombre(r.soldeAvant)],
      ["Intérêts créditeurs", nombre(r.interetsCrediteurs)],
      ["Intérêts débiteurs", nombre(r.interetsDebiteurs)],
      ["Commission de tenue de compte", nombre(r.commissionCompte)],
      ["Commission du plus fort découvert", nombre(r.commissionDecouvert)],
      ["Commission de mouvement", nombre(r.commissionMouvement)],
      ["TVA sur commissions", nombre(r.tva)],
      ["Total des agios", nombre(r.agios)],
      ["Coût réel du découvert (%)", r.coutReel === null ? "" : r.coutReel.toFixed(3).replace(".", ",")],
      ["Solde après arrêté", nombre(r.soldeFinal)],
    ];
    /* format Excel français */
    const csv = "﻿" + rangees.map((l) => l.join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el("a", { href: url, download: "compte-courant.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* Événements */
  document.addEventListener("input", actualiser);
  $("form").addEventListener("submit", (e) => e.preventDefault());
  const nouvelleOperation = () => {
    aller("operations");
    const champ = ajouterLigne().querySelector("input");
    champ.scrollIntoView({ block: "center" });
    champ.focus({ preventScroll: true });
    actualiser();
  };
  $("ajouter").addEventListener("click", nouvelleOperation);
  $("ajouterBarre").addEventListener("click", nouvelleOperation);
  $("exporter").addEventListener("click", exporterCsv);
  $("haut").addEventListener("click", () => window.scrollTo({ top: 0 }));
  $("exemple").addEventListener("click", () => charger(EXEMPLE));
  $("exercice").addEventListener("click", () => charger(EXERCICE));
  $("vider").addEventListener("click", () => {
    if (!confirm("Effacer toutes les opérations ?")) return;
    lignes.replaceChildren();
    ajouterLigne();
    actualiser();
  });
  $("imprimer").addEventListener("click", () => window.print());
  document.querySelectorAll("[data-onglet]").forEach((b) =>
    b.addEventListener("click", () => { onglet = b.dataset.onglet; afficherOnglet(); }));

  /* Changement de page */
  const PAGES = [...document.querySelectorAll(".page")].map((p) => p.id);
  let pageActive = null;

  function montrerPage(id) {
    if (!PAGES.includes(id)) id = PAGES[0];
    if (id === pageActive) return;
    /* sens du glissement */
    const sens = pageActive === null || PAGES.indexOf(id) > PAGES.indexOf(pageActive) ? "droite" : "gauche";
    pageActive = id;
    document.querySelector("main").dataset.sens = sens;
    PAGES.forEach((p) => $(p).classList.toggle("actif", p === id));
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.getAttribute("href") === "#" + id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    window.scrollTo(0, 0);
    /* redessine la courbe */
    if (id === "statistiques" && resultat) afficherStatistiques();
  }

  function aller(id) {
    if (id !== pageActive) history.pushState(null, "", "#" + id);
    montrerPage(id);
  }

  document.addEventListener("click", (e) => {
    const lien = e.target.closest('a[href^="#"]');
    if (!lien) return;
    e.preventDefault();
    aller(lien.getAttribute("href").slice(1));
  });
  window.addEventListener("popstate", () => montrerPage(location.hash.slice(1)));

  /* Mode sombre */
  function appliquerTheme(theme) {
    document.documentElement.dataset.theme = theme;
    /* texte du bouton */
    const action = theme === "sombre" ? "Passer en mode clair" : "Passer en mode sombre";
    $("theme").setAttribute("aria-label", action);
    $("theme").title = action;
  }
  $("theme").addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "sombre" ? "clair" : "sombre";
    appliquerTheme(theme);
    try { localStorage.setItem("theme", theme); } catch (e) { /* pas de stockage */ }
  });
  appliquerTheme(document.documentElement.dataset.theme);

  /* Impression : toutes les pages */
  window.addEventListener("beforeprint", () => {
    document.body.classList.add("impression");
    if (resultat) afficherStatistiques();
  });
  window.addEventListener("afterprint", () => document.body.classList.remove("impression"));

  /* Redimensionnement */
  let attente;
  window.addEventListener("resize", () => {
    clearTimeout(attente);
    attente = setTimeout(() => { if (resultat) afficherStatistiques(); }, 150);
  });

  /* Démarrage */
  let initial = EXEMPLE;
  try {
    const sauve = JSON.parse(localStorage.getItem(CLE));
    if (sauve && sauve.parametres && Array.isArray(sauve.operations)) initial = sauve;
  } catch (e) { /* on garde l'exemple */ }
  charger(initial);
  montrerPage(location.hash.slice(1));
})();
