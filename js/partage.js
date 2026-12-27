// La page d'un partage (une liste ou un restaurant) pour qui n'a pas
// l'app : `/p/?id=<id>`. Elle le demande à la fonction `partage`
// (Supabase) ; en local, `/p/demo` pose des données inventées dans la page
// (`#donnees`). Tout s'écrit par `textContent` : rien de ce qui vient de la base n'est lu comme du
// HTML (la CSP l'interdit d'ailleurs : Trusted Types).

// La page ressemble à l'app (décisions du propriétaire, 2026-12-27) : sur un
// téléphone, l'écran d'une liste, sa carte en haut ; sur un ordinateur, la
// liste à gauche et la carte à droite.

import { SUPABASE } from "./supabase.js";

const PARTAGE = `${SUPABASE}/functions/v1/partage`;
const SVG = "http://www.w3.org/2000/svg";
const FLECHE = "M20 4 3.5 10.5l7 3 3 7z";
/** Au-delà, une liste de plusieurs villes se range par ville. */
const BEAUCOUP = 12;

const contenu = document.getElementById("contenu");
const pluriel = new Intl.PluralRules("fr");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * L'id du partage : `?id=<id>`, ou `/p/<id>` (en local) ; seulement un
 * UUID, lu tel quel (rien à décoder), sinon `null`.
 */
function idDuPartage() {
  const chemin = location.pathname.match(/^\/p\/([^/]*)\/?$/);
  const brut = chemin ? chemin[1] : new URLSearchParams(location.search).get("id");
  return brut && UUID.test(brut) ? brut.toLowerCase() : null;
}

/** Ce que `scripts/site_local.py` a posé : `{partage}`, `{introuvable}` ou `{}`. */
function donneesPosees() {
  const bloc = document.getElementById("donnees");
  if (!bloc) return {};
  try {
    return JSON.parse(bloc.textContent) ?? {};
  } catch {
    return {};
  }
}

function el(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined && texte !== null) e.textContent = texte;
  return e;
}

/** « 4,5 » : la note de celui qui a partagé, sur cinq. */
function noteDe(r, pseudo) {
  if (typeof r.note !== "number") return null;
  const bloc = el("span", "note");
  bloc.append(el("span", "pour-lecteur", `Note de ${pseudo} : `),
    r.note.toLocaleString("fr", { minimumFractionDigits: 1, maximumFractionDigits: 1 }), el("small", null, "/5"));
  return bloc;
}

const nbAdresses = (n) => `${n} ${pluriel.select(n) === "one" ? "adresse" : "adresses"}`;
const detail = (r) => [r.cuisine, r.ville].filter(Boolean).join(" · ");

/** La tête de quelqu'un : sa photo, ou l'initiale de son pseudo. */
function tete(auteur) {
  const initiale = el("span", "tete tete-initiale", (auteur.pseudo || "?").slice(0, 1).toUpperCase());
  initiale.setAttribute("aria-hidden", "true");
  if (!auteur.photo) return initiale;
  const img = el("img", "tete");
  img.alt = "";
  img.width = 28;
  img.height = 28;
  img.decoding = "async";
  img.src = auteur.photo;
  img.addEventListener("error", () => img.replaceWith(initiale), { once: true });
  return img;
}

/** Les ressentis (émojis) de celui qui a partagé ; `null` s'il n'en a pas. */
function ressentis(liste, pseudo, classe) {
  if (!liste?.length) return null;
  const bloc = el("span", classe);
  bloc.append(el("span", "pour-lecteur", `Ressentis de ${pseudo} : `));
  for (const r of liste) bloc.append(el("span", "ressenti", r));
  bloc.title = `Ressentis de ${pseudo}`;
  return bloc;
}

function carte(partage) {
  if (!partage.carte) return null;
  const figure = el("figure", "carte");
  const img = el("img");
  img.src = partage.carte;
  img.width = 600;
  img.height = 315;
  img.decoding = "async";
  img.alt = partage.genre === "liste"
    ? `Carte des adresses de « ${partage.nom} »`
    : `Carte : ${partage.nom}`;
  // Jeton refusé, quota dépassé : pas de carte, plutôt qu'un cadre vide.
  img.addEventListener("error", () => {
    figure.remove();
    document.body.classList.remove("avec-carte");
  }, { once: true });
  figure.append(img);
  return figure;
}

function icone(trace, classe) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add(classe);
  const d = document.createElementNS(SVG, "path");
  d.setAttribute("d", trace);
  svg.append(d);
  return svg;
}

/** Le restaurant, cherché par son nom dans l'app de cartes du téléphone. */
function versLePlan(r, classe) {
  const lien = el("a", classe);
  const ou = [r.nom, r.adresse || r.ville].filter(Boolean).join(", ");
  lien.href = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: ou })}`;
  lien.target = "_blank";
  lien.rel = "noopener noreferrer";
  return lien;
}

const villesDe = (partage) => {
  const nombres = new Map();
  for (const r of partage.restaurants) if (r.ville) nombres.set(r.ville, (nombres.get(r.ville) ?? 0) + 1);
  return [...nombres].sort((a, b) => b[1] - a[1]);
};

/** Le nom, qui partage, combien d'adresses. */
function titre(partage) {
  const liste = partage.genre === "liste";
  const bloc = el("header", "titre-partage");
  // Un nom long garde une taille qui tient sur l'écran d'un téléphone.
  bloc.append(el("h1", partage.nom.length > 48 ? "long" : null, partage.nom));
  const d = liste ? "" : detail(partage.restaurants[0]);
  if (d) bloc.append(el("p", "sous-titre", d));
  const par = el("p", "par");
  const phrase = el("span");
  if (partage.auteur?.pseudo) {
    phrase.append(liste ? "Liste de " : "Partagé par ", el("b", null, partage.auteur.pseudo));
    par.append(tete(partage.auteur));
  }
  if (liste) {
    const villes = villesDe(partage).length;
    phrase.append(phrase.childNodes.length ? " · " : "", nbAdresses(partage.nombre) +
      (villes > 1 && partage.nombre > BEAUCOUP ? ` dans ${villes} villes` : ""));
  }
  if (phrase.childNodes.length) {
    par.append(phrase);
    bloc.append(par);
  }
  return bloc;
}

/** Une adresse, comme la carte d'une adresse dans l'app. */
function adresse(partage, r, rang) {
  const pseudo = partage.auteur?.pseudo ?? "";
  const ligne = el("li");
  const tuile = versLePlan(r, "adresse");
  const vignette = el("span", "vignette");
  vignette.setAttribute("aria-hidden", "true");
  const numero = el("span", "numero", String(rang));
  vignette.append(numero);
  if (r.photo) {
    const img = el("img");
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.src = r.photo;
    // Retirée entre-temps : le numéro seul.
    img.addEventListener("error", () => img.remove(), { once: true });
    vignette.prepend(img);
  }
  const texte = el("span", "adresse-texte");
  texte.append(el("span", "nom", r.nom));
  const d = detail(r);
  if (d) texte.append(el("span", "detail", d));
  const avis = ressentis((r.ressentis ?? []).slice(0, 3), pseudo, "ressentis");
  if (avis || r.mot) {
    const mot = el("span", "mot");
    if (avis) mot.append(avis);
    if (r.mot) mot.append(avis ? " " : "", `«\u00a0${r.mot}\u00a0»`);
    texte.append(mot);
  }
  tuile.append(vignette, texte);
  const note = noteDe(r, pseudo);
  if (note) tuile.append(note);
  ligne.append(tuile);
  return ligne;
}

/** Les adresses ; beaucoup, dans plusieurs villes : rangées par ville. */
function adresses(partage) {
  const lignes = partage.restaurants.map((r, i) => ({ r, ligne: adresse(partage, r, i + 1) }));
  const listeDe = (choisies) => {
    const ol = el("ol", "adresses");
    ol.append(...choisies.map((x) => x.ligne));
    return ol;
  };
  const villes = villesDe(partage);
  if (villes.length < 2 || partage.nombre <= BEAUCOUP) return [listeDe(lignes)];

  const groupes = villes.map(([ville, nombre]) => {
    const section = el("section", "ville");
    const nom = el("h2", null, `${ville} `);
    nom.append(el("span", null, String(nombre)));
    section.append(nom, listeDe(lignes.filter((x) => x.r.ville === ville)));
    return { ville, section };
  });
  const sansVille = lignes.filter((x) => !x.r.ville);
  if (sansVille.length) {
    const section = el("section", "ville");
    section.append(listeDe(sansVille));
    groupes.push({ ville: null, section });
  }
  const puces = el("div", "puces");
  puces.setAttribute("role", "group");
  puces.setAttribute("aria-label", "Villes");
  const puce = (libelle, nombre, ville) => {
    const b = el("button", "puce", `${libelle} ${nombre}`);
    b.type = "button";
    b.setAttribute("aria-pressed", String(ville === undefined));
    b.addEventListener("click", () => {
      for (const autre of puces.children) autre.setAttribute("aria-pressed", String(autre === b));
      for (const g of groupes) g.section.hidden = ville !== undefined && g.ville !== ville;
    });
    return b;
  };
  puces.append(puce("Tout", partage.restaurants.length), ...villes.map(([v, n]) => puce(v, n, v)));
  return [puces, ...groupes.map((g) => g.section)];
}

/** Un restaurant partagé seul : son adresse, ce qu'on en dit, y aller. */
function restaurant(partage) {
  const r = partage.restaurants[0];
  const pseudo = partage.auteur?.pseudo ?? "";
  const fiche = el("section", "fiche");
  if (r.adresse) {
    const lieu = el("p", "lieu");
    lieu.append(el("span", "pour-lecteur", "Adresse : "), r.adresse);
    fiche.append(lieu);
  }
  const avis = ressentis(r.ressentis, pseudo, "ressentis ressentis-grands");
  const note = noteDe(r, pseudo);
  if (avis || note) {
    const ligne = el("div", "avis");
    ligne.append(...[avis, note].filter(Boolean));
    fiche.append(ligne);
  }
  if (r.mot) fiche.append(el("p", "mot", `«\u00a0${r.mot}\u00a0»`));
  const aller = versLePlan(r, "bouton bouton-sombre aller");
  aller.append(icone(FLECHE, "icone-aller"), "Y aller");
  return [...(fiche.childNodes.length ? [fiche] : []), aller];
}

/** Montrer un partage ; une réponse qu'on ne sait pas lire : « plus visible ». */
function montrerOuIntrouvable(partage, id) {
  try {
    montrer(partage, id);
    compter(partage, id);
  } catch {
    montrerIntrouvable();
  }
}

function montrer(partage, id) {
  document.title = `${partage.nom} · Tabl`;
  const feuille = el("section", "feuille");
  feuille.append(titre(partage), ...(partage.genre === "liste" ? adresses(partage) : restaurant(partage)));
  const plan = carte(partage);
  document.body.classList.toggle("avec-carte", plan !== null);
  contenu.replaceChildren(...[plan, feuille].filter(Boolean));
  contenu.setAttribute("aria-busy", "false");
  proposerLApp(id);
}

/**
 * « Ouvrir dans Tabl » : depuis une story ou une messagerie qui garde le
 * lien dans son propre navigateur, l'app ne s'ouvre pas d'elle-même.
 */
function proposerLApp(id) {
  const bouton = document.getElementById("ouvrir");
  if (!id || !bouton) return;
  bouton.href = `tabl://p/${id}`;
  document.body.classList.add("ouvrable");
}

/** Une ouverture de plus, pour l'auteur : un nombre, rien sur la personne. */
function compter(partage, id) {
  if (partage.compter !== true) return;
  // Du texte simple : pas de demande de plus avant celle-ci.
  fetch(PARTAGE, {
    method: "POST",
    body: JSON.stringify({ id, ouverte: true }),
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  }).catch(() => {});
}

/** Introuvable, privé, retiré : la même page, sans rien en dire de plus. */
function montrerIntrouvable() {
  document.title = "Tabl.";
  const bloc = el("section", "vide");
  bloc.append(iconeLienCoupe(), el("h1", null, "Ce partage n’est plus visible"),
    el("p", null, "Il a peut-être été retiré, ou rendu privé."));
  contenu.replaceChildren(bloc);
  contenu.setAttribute("aria-busy", "false");
}

function montrerErreur(id) {
  const bloc = el("section", "vide");
  const bouton = el("button", "bouton bouton-sombre", "Réessayer");
  bouton.type = "button";
  bouton.addEventListener("click", () => demander(id));
  bloc.append(el("h1", null, "Ce partage n’a pas pu être chargé"),
    el("p", null, "Vérifiez votre connexion."), bouton);
  contenu.replaceChildren(bloc);
  contenu.setAttribute("aria-busy", "false");
  bouton.focus();
}

const iconeLienCoupe = () =>
  icone("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16", "icone-vide");

async function demander(id) {
  contenu.setAttribute("aria-busy", "true");
  let reponse;
  try {
    reponse = await fetch(`${PARTAGE}?id=${id}`, { credentials: "omit", referrerPolicy: "no-referrer" });
  } catch {
    return montrerErreur(id);
  }
  if (reponse.status === 404) return montrerIntrouvable();
  const donnees = reponse.ok ? await reponse.json().catch(() => null) : null;
  if (donnees?.partage) montrerOuIntrouvable(donnees.partage, id);
  else montrerErreur(id);
}

const id = idDuPartage();
const posees = donneesPosees();
if (posees.partage) montrerOuIntrouvable(posees.partage, id);
else if (!id || posees.introuvable) montrerIntrouvable();
else demander(id);
