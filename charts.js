/* Les graphiques */
(function (root) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const JOUR = 86400000;
  const CREDIT = "var(--g-credit)";
  const DEBIT = "var(--g-debit)";

  function svg(balise, attributs, texte) {
    const n = document.createElementNS(NS, balise);
    for (const cle in attributs) n.setAttribute(cle, attributs[cle]);
    if (texte !== undefined) n.textContent = texte;
    return n;
  }

  const dateCourte = (j) => new Date(j * JOUR).toISOString().slice(0, 10).split("-").reverse().slice(0, 2).join("/");
  const compact = (x) => x.toLocaleString("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

  /* Graduations */
  function pas(etendue) {
    const brut = etendue / 4, p = 10 ** Math.floor(Math.log10(brut));
    return p * [1, 2, 5, 10].find((m) => m * p >= brut);
  }

  /* Courbe du solde */
  function solde(zone, points, fin, format) {
    const L = Math.max(zone.clientWidth, 280), H = 260;
    const g = { gauche: 52, droite: 12, haut: 12, bas: 26 };
    const debut = points[0].jour;
    const dernier = Math.max(fin, debut + 1);
    const valeurs = points.map((p) => p.solde);
    let min = Math.min(0, ...valeurs), max = Math.max(0, ...valeurs);
    if (min === max) max = 1;
    const p = pas(max - min);
    min = Math.floor(min / p) * p;
    max = Math.ceil(max / p) * p;

    const x = (j) => g.gauche + (j - debut) / (dernier - debut) * (L - g.gauche - g.droite);
    const y = (v) => g.haut + (max - v) / (max - min) * (H - g.haut - g.bas);
    const s = svg("svg", {
      viewBox: `0 0 ${L} ${H}`, width: "100%", height: H, role: "img", tabindex: "0",
      "aria-label": "Évolution du solde par date de valeur. Le détail figure dans le tableau hambourgeois.",
    });

    for (let v = min; v <= max + p / 2; v += p) {
      s.append(svg("line", { x1: g.gauche, x2: L - g.droite, y1: y(v), y2: y(v), class: v === 0 ? "axe" : "grille" }));
      s.append(svg("text", { x: g.gauche - 6, y: y(v) + 4, "text-anchor": "end" }, compact(v)));
    }
    const graduations = Math.max(2, Math.floor((L - g.gauche) / 110));
    for (let k = 0; k <= graduations; k++) {
      const j = Math.round(debut + (dernier - debut) * k / graduations);
      const ancre = k === 0 ? "start" : k === graduations ? "end" : "middle";
      s.append(svg("text", { x: x(j), y: H - 8, "text-anchor": ancre }, dateCourte(j)));
    }

    /* Courbe en escalier */
    let trace = "";
    points.forEach((pt, i) => {
      const suivant = i + 1 < points.length ? points[i + 1].jour : dernier;
      trace += `${i ? "V" : `M${x(pt.jour)} `}${y(pt.solde)}H${x(suivant)}`;
    });
    const aire = trace + `V${y(0)}H${x(debut)}Z`;

    /* Couleurs crédit / débit */
    [["credit", CREDIT, 0, y(0)], ["debit", DEBIT, y(0), H - y(0)]].forEach(([nom, couleur, haut, hauteur]) => {
      const id = "zone-" + nom;
      const decoupe = svg("clipPath", { id });
      decoupe.append(svg("rect", { x: 0, y: haut, width: L, height: Math.max(0, hauteur) }));
      s.append(decoupe,
        svg("path", { d: aire, style: `fill:${couleur}`, "fill-opacity": 0.15, "clip-path": `url(#${id})` }),
        svg("path", { d: trace, fill: "none", style: `stroke:${couleur}`, "stroke-width": 2, "clip-path": `url(#${id})` }));
    });

    /* Infobulle */
    const repere = svg("line", { y1: g.haut, y2: H - g.bas, class: "reticule", visibility: "hidden" });
    const marque = svg("circle", { r: 4.5, "stroke-width": 2, visibility: "hidden" });
    const bulle = document.createElement("div");
    bulle.className = "bulle";
    bulle.hidden = true;
    s.append(repere, marque);

    let courant = 0;
    function montrer(i) {
      courant = Math.max(0, Math.min(points.length - 1, i));
      const pt = points[courant], px = x(pt.jour);
      repere.setAttribute("x1", px);
      repere.setAttribute("x2", px);
      marque.setAttribute("cx", px);
      marque.setAttribute("cy", y(pt.solde));
      marque.style.fill = pt.solde < 0 ? DEBIT : CREDIT;
      repere.setAttribute("visibility", "visible");
      marque.setAttribute("visibility", "visible");
      bulle.textContent = dateCourte(pt.jour) + " · " + format(Math.abs(pt.solde)) +
        (pt.solde < 0 ? " débiteur" : pt.solde > 0 ? " créditeur" : "");
      bulle.hidden = false;
      const echelle = s.getBoundingClientRect().width / L;
      bulle.style.left = Math.max(0, Math.min(px * echelle - bulle.offsetWidth / 2,
        zone.clientWidth - bulle.offsetWidth)) + "px";
    }
    const cacher = () => {
      bulle.hidden = true;
      repere.setAttribute("visibility", "hidden");
      marque.setAttribute("visibility", "hidden");
    };
    s.addEventListener("pointermove", (e) => {
      const cadre = s.getBoundingClientRect();
      const px = (e.clientX - cadre.left) * L / cadre.width;
      let i = 0;
      while (i + 1 < points.length && x(points[i + 1].jour) <= px) i++;
      montrer(i);
    });
    s.addEventListener("pointerleave", cacher);
    s.addEventListener("focus", () => montrer(courant));
    s.addEventListener("blur", cacher);
    s.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      montrer(courant + (e.key === "ArrowRight" ? 1 : -1));
    });

    zone.replaceChildren(s, bulle);
  }

  /* Barres horizontales */
  function barres(zone, lignes, format, couleur) {
    if (!lignes.some((l) => l.valeur > 0)) {
      const vide = document.createElement("p");
      vide.className = "vide";
      vide.textContent = "Rien à représenter pour cette période.";
      zone.replaceChildren(vide);
      return;
    }
    const max = Math.max(...lignes.map((l) => l.valeur));
    zone.replaceChildren(...lignes.map((l) => {
      const rangee = document.createElement("div");
      rangee.className = "barre-h";
      rangee.title = l.nom + " : " + format(l.valeur);
      const nom = document.createElement("span");
      nom.textContent = l.nom;
      const montant = document.createElement("strong");
      montant.textContent = format(l.valeur);
      const piste = document.createElement("div");
      const remplissage = document.createElement("i");
      remplissage.style.width = (l.valeur / max * 100) + "%";
      remplissage.style.background = couleur;
      if (l.valeur === 0) remplissage.style.minWidth = "0";
      piste.append(remplissage);
      rangee.append(nom, montant, piste);
      return rangee;
    }));
  }

  root.Graphiques = { solde, barres, CREDIT, DEBIT };
})(this);
