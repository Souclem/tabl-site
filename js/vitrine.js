// La vitrine : des téléphones qui jouent l'app (site/medias/LISEZMOI.md).
//
// Chaque <figure class="demo"> montre d'abord son image. Si sa vidéo
// existe (data-video, posé par scripts/site_langues.py), elle se charge à
// l'approche, joue quand on la voit et s'arrête quand elle sort de
// l'écran. Ses repères (data-reperes) font s'approcher l'écran d'une zone
// (zoom) et montrent le doigt qui touche ou qui glisse ; sans vidéo, ils
// jouent sur l'image, en boucle.
// Sans ce script, ou avec « Réduire les animations », tout reste fixe.
//
// Pas de redirection selon la langue : si le navigateur parle une autre
// des sept langues du site, une capsule propose « Voir en … », qu'on
// ferme pour de bon. Un choix fait (capsule ou pied de page) la fait taire.
// Aucune bibliothèque : la page n'accepte que ses propres scripts (CSP).

"use strict";

(() => {
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)");
  const econome = Boolean(navigator.connection && navigator.connection.saveData);
  const demos = new Map();

  const borne = (v, min, max) => Math.min(max, Math.max(min, v));

  function lireReperes(texte) {
    try {
      const reperes = JSON.parse(texte);
      return Array.isArray(reperes) ? reperes.filter((r) => typeof r.t === "number") : [];
    } catch (erreur) {
      console.error("Repères illisibles", erreur);
      return [];
    }
  }

  class Demo {
    constructor(figure) {
      this.figure = figure;
      this.contenu = figure.querySelector(".demo-contenu");
      this.doigt = figure.querySelector(".demo-doigt");
      this.reperes = lireReperes(figure.dataset.reperes || "[]");
      this.dureeSansVideo = this.reperes.length ? this.reperes[this.reperes.length - 1].t + 2 : 0;
      this.video = null;
      this.echec = false;
      this.glisse = null;
      this.vue = false;
      this.enJeu = false;
      this.ecoule = 0;
      this.repere = 0;
      this.precedent = -1;
      this.image = this.image.bind(this);
    }

    // À l'approche : la vidéo commence à se charger.
    charger() {
      const source = this.figure.dataset.video;
      if (!source || this.video || this.echec || econome) return;
      const v = document.createElement("video");
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = "auto";
      v.disablePictureInPicture = true;
      for (const attribut of ["muted", "playsinline", "disableremoteplayback"]) v.setAttribute(attribut, "");
      v.setAttribute("aria-hidden", "true");
      v.tabIndex = -1;
      v.addEventListener("error", () => this.sansVideo());
      v.addEventListener("playing", () => this.figure.classList.add("joue"));
      v.src = source;
      this.contenu.insertBefore(v, this.doigt);
      this.video = v;
      if (this.enJeu) this.lire();
    }

    lire() {
      const lecture = this.video.play();
      if (lecture) lecture.catch(() => this.sansVideo());
    }

    // La vidéo manque ou refuse de jouer (économie d'énergie de l'iPhone) :
    // l'image reste, et les repères jouent dessus.
    sansVideo() {
      this.echec = true;
      if (!this.video) return;
      this.video.remove();
      this.video = null;
      this.figure.classList.remove("joue");
      this.precedent = -1;
    }

    demarrer() {
      if (this.enJeu || calme.matches || document.hidden) return;
      this.enJeu = true;
      this.repere = performance.now();
      // Vue avant d'être approchée (les deux observateurs n'ont pas d'ordre).
      if (!this.video) this.charger();
      if (this.video) this.lire();
      if (this.reperes.length) this.raf = requestAnimationFrame(this.image);
    }

    arreter() {
      if (!this.enJeu) return;
      this.enJeu = false;
      cancelAnimationFrame(this.raf);
      this.ecoule += (performance.now() - this.repere) / 1000;
      if (this.video) this.video.pause();
    }

    // Le temps de la scène : celui de la vidéo, sinon une horloge à elle.
    temps() {
      if (this.video) {
        return this.video.readyState >= 2 && !this.video.paused ? this.video.currentTime : null;
      }
      if (!this.dureeSansVideo) return null;
      const t = this.ecoule + (performance.now() - this.repere) / 1000;
      return t % this.dureeSansVideo;
    }

    image() {
      if (!this.enJeu) return;
      const t = this.temps();
      if (t !== null) {
        if (t < this.precedent) {
          // La boucle recommence : l'écran entier, puis les repères du début.
          this.zoomer(null);
          this.precedent = -1;
        }
        for (const r of this.reperes) {
          if (r.t > this.precedent && r.t <= t) this.jouer(r);
        }
        this.precedent = t;
      }
      this.raf = requestAnimationFrame(this.image);
    }

    jouer(r) {
      if ("zoom" in r) this.zoomer(r.zoom);
      if (r.toucher) this.toucher(r.toucher);
      if (r.glisser) this.glisser(r.glisser);
    }

    // L'écran s'approche de (x, y), sans jamais montrer ses bords.
    zoomer(z) {
      const e = z && z.echelle > 1 ? Math.min(z.echelle, 2.5) : 1;
      const x = e > 1 ? borne(0.5 - e * z.x, 1 - e, 0) : 0;
      const y = e > 1 ? borne(0.5 - e * z.y, 1 - e, 0) : 0;
      const s = this.contenu.style;
      s.setProperty("--zx", x.toFixed(4));
      s.setProperty("--zy", y.toFixed(4));
      s.setProperty("--ze", e.toFixed(3));
      this.figure.classList.toggle("zoome", e > 1);
    }

    toucher(p) {
      const d = this.doigt;
      if (this.glisse) this.glisse.cancel();
      d.style.setProperty("--dx", p.x);
      d.style.setProperty("--dy", p.y);
      d.classList.remove("touche");
      void d.offsetWidth; // relance l'animation
      d.classList.add("touche");
    }

    glisser(g) {
      const d = this.doigt;
      d.classList.remove("touche");
      if (this.glisse) this.glisse.cancel();
      const de = { left: `${g.x * 100}%`, top: `${g.y * 100}%` };
      const a = { left: `${g.x2 * 100}%`, top: `${g.y2 * 100}%` };
      this.glisse = d.animate(
        [
          { ...de, opacity: 0 },
          { ...de, opacity: 1, offset: 0.15 },
          { ...a, opacity: 1, offset: 0.85 },
          { ...a, opacity: 0 },
        ],
        { duration: (g.duree || 0.4) * 1000 + 300, easing: "ease-in-out" },
      );
    }

    // « Réduire les animations » choisi pendant la visite : retour à l'image.
    figer() {
      this.arreter();
      this.zoomer(null);
      if (this.video) {
        this.video.remove();
        this.video = null;
      }
      this.figure.classList.remove("joue");
    }
  }

  function preparerDemos() {
    const figures = document.querySelectorAll(".demo[data-video], .demo[data-reperes]");
    if (!figures.length || !("IntersectionObserver" in window)) return;

    const approche = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          if (!e.isIntersecting) continue;
          demos.get(e.target).charger();
          approche.unobserve(e.target);
        }
      },
      { rootMargin: "60% 0px" },
    );
    const vue = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          const d = demos.get(e.target);
          d.vue = e.isIntersecting;
          if (d.vue) d.demarrer();
          else d.arreter();
        }
      },
      { threshold: 0.3 },
    );

    for (const f of figures) {
      demos.set(f, new Demo(f));
      approche.observe(f);
      vue.observe(f);
    }

    document.addEventListener("visibilitychange", () => {
      for (const d of demos.values()) {
        if (document.hidden) d.arreter();
        else if (d.vue) d.demarrer();
      }
    });
    calme.addEventListener("change", () => {
      for (const d of demos.values()) {
        if (calme.matches) d.figer();
        else if (d.vue) {
          d.charger();
          d.demarrer();
        }
      }
    });
  }

  // Le film de présentation : chargé seulement quand on le demande.
  function preparerFilm() {
    for (const lien of document.querySelectorAll(".film-lancer[data-film]")) {
      lien.addEventListener("click", (evenement) => {
        evenement.preventDefault();
        const cadre = lien.parentElement;
        const image = cadre.querySelector(".film-image");
        const v = document.createElement("video");
        v.controls = true;
        v.muted = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "");
        v.setAttribute("aria-labelledby", "titre-film");
        v.poster = image.getAttribute("src");
        v.setAttribute("width", image.getAttribute("width"));
        v.setAttribute("height", image.getAttribute("height"));
        v.src = lien.dataset.film;
        image.replaceWith(v);
        lien.remove();
        v.focus();
        const lecture = v.play();
        if (lecture) lecture.catch(() => {});
      });
    }
  }

  // ── Voir en … ─────────────────────────────────────────────────────
  const MEMOIRE = "tabl.langue";

  function retenir(valeur) {
    try {
      localStorage.setItem(MEMOIRE, valeur);
    } catch (e) {
      // Stockage refusé (navigation privée) : la capsule reviendra.
    }
  }

  function dejaChoisi() {
    try {
      return localStorage.getItem(MEMOIRE) !== null;
    } catch (e) {
      return false;
    }
  }

  /** La première langue du navigateur que le site parle, sinon l'anglais. */
  function langueDuNavigateur(proposables) {
    const voulues = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ""];
    for (const etiquette of voulues) {
      const base = String(etiquette).slice(0, 2).toLowerCase();
      if (proposables.has(base)) return base;
    }
    return "en";
  }

  function proposerLangue() {
    const liens = new Map();
    for (const a of document.querySelectorAll(".v-langues a[hreflang]")) {
      liens.set(a.getAttribute("hreflang"), a);
      a.addEventListener("click", () => retenir(a.getAttribute("hreflang")));
    }
    if (!liens.size || dejaChoisi()) return;
    const ici = document.documentElement.lang.slice(0, 2);
    const voulue = langueDuNavigateur(liens);
    if (voulue === ici) return;
    const source = liens.get(voulue);

    const capsule = document.createElement("aside");
    capsule.className = "v-bandeau";
    capsule.lang = voulue;
    capsule.setAttribute("aria-label", source.dataset.voir);
    const lien = document.createElement("a");
    lien.href = source.getAttribute("href");
    lien.hreflang = voulue;
    lien.textContent = source.dataset.voir;
    lien.addEventListener("click", () => retenir(voulue));
    const fermer = document.createElement("button");
    fermer.type = "button";
    fermer.className = "v-bandeau-fermer";
    fermer.setAttribute("aria-label", source.dataset.fermer);
    fermer.textContent = "×";
    fermer.addEventListener("click", () => {
      retenir(ici);
      capsule.remove();
    });
    capsule.append(lien, fermer);
    // Juste après « Aller au contenu » : atteinte tôt au clavier.
    const passer = document.querySelector(".v-passer");
    if (passer) passer.after(capsule);
    else document.body.prepend(capsule);
  }

  preparerDemos();
  preparerFilm();
  proposerLangue();
})();
