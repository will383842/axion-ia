"use client";
// use-client: zoom, molette, pincement, glisser et clavier de la carte (écouteurs du navigateur, images d'animation).
/**
 * Îlot de zoom de LA carte de référence. Chargé à la demande par `ChargeurZoom` (jamais dans le premier
 * chargement) ; il ne déplace rien à son arrivée (calque en superposition, CLS 0).
 *
 * Zoom NET : seul le calque (`[data-calque]` : dessin + points) est transformé, par `translate() scale()` écrit
 * directement à chaque image (`requestAnimationFrame`), sans passer par React. La scène porte `--zk` : la feuille
 * (`scene-css.ts`) s'en sert pour garder à taille constante le contour, la trame, les points, les noms et les
 * pastilles. React ne rend que ce qui change par PALIER (×1, ×2, ×4, ×8) : groupes, boutons, annonce.
 *
 * Gestes : boutons + / − / Recentrer, double-clic et double-toucher (palier suivant, sous le point), Ctrl ou ⌘ +
 * molette et pincement du pavé (la molette seule fait défiler la page ; un voile le dit, une fois par passage du
 * curseur et seulement s'il s'arrête sur la carte : jamais pendant un simple défilement de la page), deux doigts pour
 * déplacer et pincer (un doigt fait défiler la page), glisser à la souris avec une légère inertie, clavier
 * (+ − 0 et flèches). `prefers-reduced-motion` : aucune animation.
 * Démontage : tout est remis comme le serveur l'a rendu.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import {
  DUREE_MS,
  IDENTITE,
  PALIERS,
  RAYON_MARQUE_PX,
  RAYON_PASTILLE_PX,
  SEUIL_RETOUR,
  ZOOM_MAX,
  amorti,
  bornerVue,
  decalagesCouronne,
  deplacer,
  diametreCouronne,
  ecarter,
  estIdentite,
  enPixels,
  figureDe,
  foyer,
  interpoler,
  libelleNiveau,
  libellePastille,
  niveauDe,
  ordonnerEtiquettes,
  palierEtiquette,
  palierPrecedent,
  palierSuivant,
  placeLibre,
  pxParUnite,
  rayonCouronne,
  regrouper,
  vueElastique,
  vueSurPoints,
  zoomerSur,
  type Calque,
  type CandidatEtiquette,
  type Groupe,
  type Palier,
  type PointZoom,
  type Rect,
  type Vue,
} from "./zoom-logique";

const INTERACTIF = "a, button, input, label, select, textarea, summary";
const GRANDES_VILLES = 10;
const POIDS_SIEGE = 1e6;
const DUREE_VOILE_MS = 1500;
/** Le voile de la molette n'apparaît que si la molette s'est tue ce temps-là, le curseur encore sur la carte. */
const DELAI_VOILE_MOLETTE_MS = 300;
/** Sous cette largeur de scène, au doigt, la petite fiche s'ouvre en feuille au bas de l'écran. */
const LARGEUR_FEUILLE = 480;
/** Places d'un nom après celle d'origine : à droite, à gauche, au-dessus, au-dessous, puis en haut à droite. */
const COTES = ["d", "g", "h", "b", "hd"] as const;

const auDoigt = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(hover: none)").matches;

const reduit = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const surMac = (): boolean =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform ?? "");

const gauche = (x: number): string => `${((x / LARGEUR_CARTE) * 100).toFixed(3)}%`;
const haut = (y: number): string => `${((y / HAUTEUR_CARTE) * 100).toFixed(3)}%`;

interface Moteur {
  zoomer: (sens: 1 | -1) => void;
  recentrer: () => void;
  ranger: () => void;
}

interface GroupeRendu extends Groupe {
  figure: "couronne" | "pastille";
}

export default function ZoomCarte({
  points,
  ancreListes,
  pageListes = "",
}: {
  points: ReadonlyArray<PointZoom>;
  /** Ancre de la section qui contient les listes : repli d'une pastille de plusieurs villes. */
  ancreListes?: string | undefined;
  /** Page qui porte les listes par ville ; absente : la page courante (ancre locale). */
  pageListes?: string | undefined;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const indicateur = useRef<HTMLSpanElement>(null);
  const moteur = useRef<Moteur | null>(null);
  const [niveau, setNiveau] = useState<Palier>(1);
  const [zoome, setZoome] = useState(false);
  const [auMax, setAuMax] = useState(false);
  const [voile, setVoile] = useState<"molette" | "doigts" | null>(null);
  const [largeur, setLargeur] = useState(0);
  const [filtre, setFiltre] = useState("tous");
  const [hote, setHote] = useState<HTMLElement | null>(null);
  const [absents, setAbsents] = useState<ReadonlySet<string>>(new Set());
  const [roles, setRoles] = useState<ReadonlyMap<string, string>>(new Map());
  /** Le siège (repère du tracé), quand la carte le montre : rien ne le recouvre. */
  const [siege, setSiege] = useState<{ x: number; y: number } | null>(null);

  const parId = useMemo(() => new Map(points.map((p) => [p.id, p] as const)), [points]);

  // Personnes prises en compte : celles du filtre de rôle de la page (hub), toutes sinon.
  const presents = useMemo(
    () => points.filter((p) => filtre === "tous" || roles.get(p.id) === filtre),
    [points, filtre, roles],
  );

  // Les groupes de chaque palier zoomé (à ×1, le rendu du serveur fait foi : rien n'est recalculé).
  const parPalier = useMemo(() => {
    const m = new Map<Palier, Groupe[]>();
    if (largeur <= 0) return m;
    const unite = pxParUnite({ l: largeur, h: 0 });
    for (const p of PALIERS) if (p > 1) m.set(p, regrouper(presents, p, unite));
    return m;
  }, [presents, largeur]);

  const actifs = useMemo(() => parPalier.get(niveau) ?? [], [parPalier, niveau]);

  // Un groupe dont un membre n'a pas de point dans la page (ville au-delà de la couronne) reste une pastille.
  const figure = useCallback(
    (g: Groupe, palier: Palier): "point" | "couronne" | "pastille" => {
      const f = figureDe(g, palier);
      return f !== "pastille" && g.ids.some((i) => absents.has(i)) ? "pastille" : f;
    },
    [absents],
  );

  // Décalages (pixels) de chaque groupe du palier : le siège dégagé, aucun dessin sur un autre.
  const ecarts = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    const u = pxParUnite({ l: largeur, h: 0 }) * niveau;
    const res = ecarter(
      actifs.map((g) => {
        const f = figure(g, niveau);
        return {
          x: g.x * u,
          y: g.y * u,
          r:
            f === "point"
              ? RAYON_MARQUE_PX
              : f === "pastille"
                ? RAYON_PASTILLE_PX
                : diametreCouronne(g.ids.length) / 2,
        };
      }),
      siege ? { x: siege.x * u, y: siege.y * u } : null,
    );
    actifs.forEach((g, i) => m.set(g.cle, res[i]!));
    return m;
  }, [actifs, figure, niveau, largeur, siege]);

  // Tous les groupes à dessiner, tous paliers confondus : ceux du palier courant sont actifs, les autres en fondu.
  const rendus = useMemo(() => {
    const vus = new Map<string, GroupeRendu>();
    for (const [palier, groupes] of parPalier) {
      for (const g of groupes) {
        const f = figure(g, palier);
        if (f === "point") continue;
        const cle = `${f}:${g.cle}`;
        if (!vus.has(cle)) vus.set(cle, { ...g, figure: f });
      }
    }
    return [...vus.entries()].map(([cle, g]) => ({ cle, g }));
  }, [parPalier, figure]);

  // Nombre de personnes par lieu : les lieux les plus fournis sont les « grandes villes » des étiquettes.
  const poidsLieu = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of points) m.set(p.lieu, (m.get(p.lieu) ?? 0) + 1);
    return m;
  }, [points]);
  const grandes = useMemo(
    () =>
      new Set(
        [...poidsLieu.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, GRANDES_VILLES)
          .map(([lieu]) => lieu),
      ),
    [poidsLieu],
  );

  const donnees = useRef({ niveau, actifs, figure, parId, poidsLieu, grandes, siege });
  useEffect(() => {
    donnees.current = { niveau, actifs, figure, parId, poidsLieu, grandes, siege };
  }, [niveau, actifs, figure, parId, poidsLieu, grandes, siege]);

  // ── Moteur : vue, animation, gestes. Tout est écrit dans le DOM, sans état React par image. ──────────────────
  // Effet de mise en page : le moteur est posé AVANT que les boutons soient peints. En effet passif, un clic fait
  // entre l'affichage et la pose était perdu.
  useLayoutEffect(() => {
    const ui = racine.current;
    const scene = ui?.parentElement;
    const calque = scene?.querySelector<HTMLElement>("[data-calque]");
    if (!ui || !scene || !calque) return;
    const zone = scene.closest<HTMLElement>("[data-zone-zoom]") ?? scene;
    const section = scene.closest<HTMLElement>(".carte-sec");

    let vue: Vue = IDENTITE;
    /** Vue « demandée » pendant un geste continu, avant bornes et élasticité. */
    let brut: Vue = IDENTITE;
    let image = 0;
    let anime = false;
    /** Vue où l'animation en cours se terminera (lue seulement quand `anime` est vrai). */
    let arrivee: Vue = IDENTITE;
    let niveauImpose: Palier | null = null;
    let cibleK = 1;
    let dernierNiveau: Palier = 1;
    let dernierZoome = false;
    let dernierMax = false;
    let minuteurRangement = 0;
    let minuteurVoile = 0;
    let minuteurPince = 0;
    let minuteurMolette = 0;
    let minuteurAvale = 0;
    /** Le voile de la molette a déjà été montré pendant ce passage du curseur sur la carte. */
    let voileMoletteVu = false;

    const taille = (): Calque => ({ l: calque.offsetWidth, h: calque.offsetHeight });
    const centre = (): { x: number; y: number } => {
      const c = taille();
      return { x: c.l / 2, y: c.h / 2 };
    };
    /** Position d'un pointeur, en pixels depuis le coin du calque au repos. */
    const ancre = (x: number, y: number): { x: number; y: number } => {
      const r = scene.getBoundingClientRect();
      return { x: x - r.left - calque.offsetLeft, y: y - r.top - calque.offsetTop };
    };

    const poser = (v: Vue) => {
      vue = v;
      if (estIdentite(v)) {
        calque.style.transform = "";
        scene.style.removeProperty("--zk");
      } else {
        calque.style.transform = `translate(${v.tx.toFixed(2)}px, ${v.ty.toFixed(2)}px) scale(${v.k.toFixed(4)})`;
        scene.style.setProperty("--zk", v.k.toFixed(4));
      }
      if (indicateur.current) indicateur.current.textContent = libelleNiveau(v.k);
      const n = niveauImpose ?? niveauDe(v.k);
      if (n !== dernierNiveau) {
        dernierNiveau = n;
        scene.dataset.niveau = String(n);
        setNiveau(n);
      }
      const z = v.k > 1.001;
      if (z !== dernierZoome) {
        dernierZoome = z;
        scene.toggleAttribute("data-zoome", z);
        zone.toggleAttribute("data-zoome", z);
        setZoome(z);
      }
      const max = v.k >= ZOOM_MAX - 0.01;
      if (max !== dernierMax) {
        dernierMax = max;
        setAuMax(max);
      }
    };

    const enGeste = (oui: boolean) => {
      // `will-change` seulement pendant le geste : retiré ensuite, le navigateur redessine le calque net.
      calque.style.willChange = oui ? "transform" : "";
    };

    /** Fin d'un mouvement : vue arrondie au pixel, retour à la vue d'ensemble sous ×1,05, noms et fiches rangés. */
    const finir = () => {
      niveauImpose = null;
      anime = false;
      enGeste(false);
      const b = bornerVue(vue, taille());
      if (b.k < SEUIL_RETOUR && !estIdentite(vue)) {
        animer(IDENTITE);
        return;
      }
      poser(estIdentite(b) ? IDENTITE : { k: b.k, tx: Math.round(b.tx), ty: Math.round(b.ty) });
      brut = vue;
      cibleK = vue.k;
      planifierRangement();
    };

    const animer = (cible: Vue, duree: number = DUREE_MS) => {
      cancelAnimationFrame(image);
      cibleK = cible.k;
      arrivee = cible;
      niveauImpose = niveauDe(cible.k);
      if (reduit() || duree <= 0) {
        poser(cible);
        finir();
        return;
      }
      const depart = vue;
      const t0 = performance.now();
      anime = true;
      enGeste(true);
      const pas = (t: number) => {
        const e = amorti((t - t0) / duree);
        poser(interpoler(depart, cible, e));
        if (e < 1) image = requestAnimationFrame(pas);
        else finir();
      };
      image = requestAnimationFrame(pas);
    };

    /** Geste continu (pincement, glisser) : la carte suit, avec résistance au-delà des bornes. */
    const suivre = (v: Vue) => {
      cancelAnimationFrame(image);
      anime = false;
      niveauImpose = null;
      brut = v;
      enGeste(true);
      poser(vueElastique(v, taille()));
    };

    /** Relâchement d'un geste continu : retour animé dans les bornes (ou à la vue d'ensemble). */
    const relacher = (elan?: { x: number; y: number }) => {
      const c = taille();
      let cible = bornerVue(elan ? deplacer(brut, elan.x, elan.y) : brut, c);
      if (cible.k < SEUIL_RETOUR) cible = IDENTITE;
      const ecart =
        Math.abs(cible.k - vue.k) + Math.abs(cible.tx - vue.tx) + Math.abs(cible.ty - vue.ty);
      if (ecart < 0.5) finir();
      else animer(cible, elan ? 320 : DUREE_MS);
    };

    const zoomerVers = (k: number, point: { x: number; y: number }) => {
      const c = taille();
      animer(k <= 1 ? IDENTITE : bornerVue(zoomerSur(vue, k, point), c));
    };

    /** Un point éteint par le palier, un fondu ou le filtre de rôle ne gêne personne. */
    const visible = (el: Element): boolean => {
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0.5;
    };

    // ── Noms sans chevauchement et petites fiches tenues dans la scène ──────────────────────────────────────
    const classesInitiales = new Map<HTMLElement, string>();
    const ranger = () => {
      const d = donnees.current;
      const cadre = scene.getBoundingClientRect();
      const etroit = cadre.width < 480;
      // Chaque nom revient à sa place de départ AVANT d'être mesuré (un passage précédent a pu le basculer).
      for (const el of calque.querySelectorAll<HTMLElement>(".vl, [data-nom]")) {
        if (!el.hasAttribute("data-toujours")) el.removeAttribute("data-vu");
        el.removeAttribute("data-cote");
      }
      const repereDe = new Map(
        [...calque.querySelectorAll<SVGElement>("[data-repere]")].map(
          (el) => [el.dataset["repere"] ?? "", el] as const,
        ),
      );
      const candidats: (CandidatEtiquette & { el: HTMLElement; porteur: Element | null })[] = [];
      let rang = 0;
      const ajouter = (el: HTMLElement, poids: number, o: { siege?: boolean; grande: boolean }) => {
        // Un point ou un groupe sorti de la scène n'est pas nommé : son nom flotterait seul au bord.
        const a = el.closest(".pt, .cfu-groupe, .lyl, .cfu-fixe")?.getBoundingClientRect();
        if (
          a &&
          (a.left < cadre.left || a.left > cadre.right || a.top < cadre.top || a.top > cadre.bottom)
        )
          return;
        const r = el.getBoundingClientRect();
        candidats.push({
          id: String(rang++),
          el,
          porteur: el.closest(".pt") ?? repereDe.get(el.dataset["nomDe"] ?? "") ?? null,
          poids,
          palier: el.hasAttribute("data-toujours") ? 1 : palierEtiquette({ ...o, etroit }),
          rect: { x: r.left, y: r.top, l: r.width, h: r.height },
        });
      };
      for (const el of calque.querySelectorAll<HTMLElement>(".vl, [data-nom]")) {
        const pt = el.closest<HTMLElement>(".pt");
        const groupe = el.closest<HTMLElement>(".cfu-groupe");
        if (pt?.hasAttribute("data-siege")) ajouter(el, POIDS_SIEGE, { siege: true, grande: true });
        else if (pt) {
          // Point d'une personne : nommé quand il est seul (les couronnes et pastilles portent le nom du groupe).
          const id = pt.dataset.point ?? "";
          const seul =
            d.niveau === 1
              ? !pt.classList.contains("ly")
              : d.actifs.some((g) => g.ids.length === 1 && g.ids[0] === id);
          const lieu = d.parId.get(id)?.lieu ?? "";
          if (seul && !pt.hasAttribute("data-fondu") && getComputedStyle(pt).opacity !== "0")
            ajouter(el, d.poidsLieu.get(lieu) ?? 1, { grande: !etroit || d.grandes.has(lieu) });
        } else if (groupe) {
          if (!groupe.hasAttribute("data-inactif"))
            ajouter(el, 100 + Number(el.dataset.poids ?? 0), { grande: true });
        } else if (el.closest(".lyl")) {
          if (d.niveau === 1) ajouter(el, 100, { grande: true });
        } else {
          const poids = Number(el.dataset.poids ?? 0);
          ajouter(el, poids, { grande: poids >= 1 });
        }
      }
      const cmd = ui.querySelector(".cfu-cmd")?.getBoundingClientRect();
      const zoneLibre: Rect = { x: cadre.left, y: cadre.top, l: cadre.width, h: cadre.height };
      const prises: Rect[] = cmd ? [{ x: cmd.left, y: cmd.top, l: cmd.width, h: cmd.height }] : [];
      // Grand format : la colonne de texte recouvre la gauche de la scène ; aucun nom ne s'affiche dessous.
      const panneau = scene.closest<HTMLElement>(".cfu-grille") ?? scene;
      for (const bloc of panneau.querySelectorAll<HTMLElement>(".cfu-tete, .cfu-infos, .cfu-om")) {
        const b = bloc.getBoundingClientRect();
        if (b.bottom > cadre.top + 1 && b.top < cadre.bottom - 1)
          prises.push({ x: b.left, y: cadre.top, l: b.width * 1.06, h: cadre.height });
      }
      // Aucun nom ne recouvre une couronne, une pastille, ni la marque d'une autre personne.
      const disques =
        d.niveau === 1
          ? ".couronne, .plus"
          : ".cfu-groupe:not([data-inactif]) :is(.cfu-anneau, .cfu-pastille)";
      for (const disque of calque.querySelectorAll<HTMLElement>(disques)) {
        const b = disque.getBoundingClientRect();
        if (b.width > 0) prises.push({ x: b.left, y: b.top, l: b.width, h: b.height });
      }
      const marques: { porteur: Element | null; rect: Rect }[] = [];
      for (const mk of calque.querySelectorAll<Element>(".pt .mk")) {
        const porteur = mk.closest(".pt");
        const b = mk.getBoundingClientRect();
        if (b.width > 0 && !mk.closest(".fiche") && porteur && visible(porteur))
          marques.push({ porteur, rect: { x: b.left, y: b.top, l: b.width, h: b.height } });
      }
      for (const [, el] of repereDe) {
        const b = el.getBoundingClientRect();
        if (b.width > 0)
          marques.push({ porteur: el, rect: { x: b.left, y: b.top, l: b.width, h: b.height } });
      }
      // Du plus important au moins important ; un nom gêné essaie les autres côtés de son point ou de son groupe
      // avant d'être masqué : il reste toujours collé à ce qu'il nomme.
      for (const c of ordonnerEtiquettes(candidats, d.niveau)) {
        const autres = marques.filter((m) => m.porteur !== c.porteur).map((m) => m.rect);
        const libre = (r: Rect) =>
          placeLibre(r, prises, zoneLibre) && placeLibre(r, autres, zoneLibre, 1);
        let r: Rect | null = libre(c.rect) ? c.rect : null;
        for (const cote of COTES) {
          if (r) break;
          c.el.setAttribute("data-cote", cote);
          const b = c.el.getBoundingClientRect();
          const essai = { x: b.left, y: b.top, l: b.width, h: b.height };
          if (libre(essai)) r = essai;
        }
        if (!r) {
          c.el.removeAttribute("data-cote");
          // Le siège est toujours nommé, même quand tout est serré autour de lui.
          if (c.poids >= POIDS_SIEGE) {
            prises.push(c.rect);
            c.el.setAttribute("data-vu", "");
            continue;
          }
          c.el.removeAttribute("data-vu");
          continue;
        }
        prises.push(r);
        c.el.setAttribute("data-vu", "");
      }
      // Petites fiches : ouvertes vers l'intérieur de la scène, quelle que soit la vue.
      scene.style.setProperty("--lv", `${cadre.width.toFixed(0)}px`);
      for (const pt of calque.querySelectorAll<HTMLElement>(".pt")) {
        if (!pt.querySelector(".fiche")) continue;
        if (!classesInitiales.has(pt)) classesInitiales.set(pt, pt.className);
        const r = pt.getBoundingClientRect();
        const x = r.left - cadre.left;
        const y = r.top - cadre.top;
        pt.style.setProperty("--xe", `${x.toFixed(1)}px`);
        orienter(pt, y > cadre.height * 0.55);
        pt.classList.toggle("g", x > cadre.width * 0.45);
        pt.classList.toggle("d", x <= cadre.width * 0.45);
      }
    };
    const orienter = (pt: HTMLElement, versLeHaut: boolean) => {
      pt.classList.toggle("up", versLeHaut);
      pt.classList.toggle("dn", !versLeHaut);
    };

    // ── Petite fiche ouverte : toujours entière dans l'écran ─────────────────────────────────────────────────
    let feuille: HTMLElement | null = null;
    let fermer: HTMLButtonElement | null = null;
    /** Referme la feuille du bas de l'écran ; le point garde le focus au clavier. */
    const fermerFeuille = () => {
      const f = feuille;
      if (!f) return;
      feuille = null;
      fermer?.remove();
      fermer = null;
      f.removeEventListener("toggle", onFeuille);
      f.removeAttribute("popover");
      const radio = f.closest(".pt")?.querySelector<HTMLInputElement>(".tact-r");
      if (radio) radio.checked = false;
    };
    const onFeuille = (e: Event) => {
      // Toucher ailleurs, ou Échap : le navigateur referme, le point se libère.
      if ((e as Event & { newState?: string }).newState === "closed") fermerFeuille();
    };
    const ouvrirFeuille = (pt: HTMLElement) => {
      const f = pt.querySelector<HTMLElement>(".fiche");
      if (!f || f === feuille) return;
      fermerFeuille();
      if (typeof f.showPopover !== "function") return; // Navigateur ancien : la fiche reste tenue dans la carte.
      f.setAttribute("popover", "auto");
      fermer = document.createElement("button");
      fermer.type = "button";
      fermer.className = "cfu-fermer";
      fermer.setAttribute("aria-label", "Fermer la fiche");
      fermer.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      fermer.addEventListener("click", fermerFeuille);
      f.append(fermer);
      feuille = f;
      f.showPopover();
      f.addEventListener("toggle", onFeuille);
    };
    const onOuvrir = (e: Event) => {
      const cible = e.target as Element;
      const pt = cible.closest<HTMLElement>(".pt[data-fiche]");
      if (!pt || cible.closest(".fiche")) return;
      const cadre = scene.getBoundingClientRect();
      if (e.type === "change" && auDoigt() && cadre.width < LARGEUR_FEUILLE) {
        ouvrirFeuille(pt);
        return;
      }
      // Au-dessus ou au-dessous du point : là où elle tient dans la partie de la carte que l'écran montre.
      const h = pt.querySelector<HTMLElement>(".fiche")?.offsetHeight ?? 0;
      if (h <= 0) return;
      const y = pt.getBoundingClientRect().top;
      const dessus = y - Math.max(0, cadre.top) - 28;
      const dessous = Math.min(window.innerHeight, cadre.bottom) - y - 28;
      const haut = pt.classList.contains("up");
      if (haut ? dessus < h && dessous > dessus : dessous < h && dessus > dessous)
        orienter(pt, !haut);
    };

    const planifierRangement = () => {
      ranger();
      // Les points qui se déplacent (scission, regroupement) arrivent à leur place 250 ms plus tard.
      window.clearTimeout(minuteurRangement);
      minuteurRangement = window.setTimeout(ranger, DUREE_MS + 40);
    };

    /**
     * « + » : le palier suivant, centré sur la zone la plus fournie parmi les points que l'on voit. Pendant une
     * animation, ce sont les points de la vue d'ARRIVÉE qui comptent, pas ceux de la vue en mouvement.
     */
    const zoomerSurFoyer = () => {
      const c = taille();
      const d = donnees.current;
      const depart = anime ? arrivee : vue;
      const vus = [...d.parId.values()].filter((p) => {
        const e = enPixels(p, c);
        const [x, y] = [e.x * depart.k + depart.tx, e.y * depart.k + depart.ty];
        return x >= 0 && x <= c.l && y >= 0 && y <= c.h;
      });
      const f = foyer(vus, estIdentite(depart) ? d.siege : null);
      const k = palierSuivant(cibleK);
      if (!f) {
        zoomerVers(k, centre());
        return;
      }
      const e = enPixels(f, c);
      animer(bornerVue({ k, tx: c.l / 2 - e.x * k, ty: c.h / 2 - e.y * k }, c));
    };

    moteur.current = {
      zoomer: (sens) =>
        sens > 0 ? zoomerSurFoyer() : zoomerVers(palierPrecedent(cibleK), centre()),
      recentrer: () => animer(IDENTITE),
      ranger: planifierRangement,
    };

    const montrerVoile = (lequel: "molette" | "doigts") => {
      setVoile(lequel);
      window.clearTimeout(minuteurVoile);
      minuteurVoile = window.setTimeout(() => setVoile(null), DUREE_VOILE_MS);
    };

    // ── Molette et pincement du pavé tactile ─────────────────────────────────────────────────────────────────
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        // La page défile normalement. On dit comment zoomer, mais jamais pendant un défilement qui ne fait que
        // traverser la carte : seulement quand la molette s'est tue, si le curseur est encore sur la carte, et
        // une seule fois par passage.
        window.clearTimeout(minuteurMolette);
        if (voileMoletteVu) return;
        const { clientX: x, clientY: y } = e;
        minuteurMolette = window.setTimeout(() => {
          const r = zone.getBoundingClientRect();
          if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
          voileMoletteVu = true;
          montrerVoile("molette");
        }, DELAI_VOILE_MOLETTE_MS);
        return;
      }
      e.preventDefault();
      window.clearTimeout(minuteurMolette);
      setVoile(null);
      const point = ancre(e.clientX, e.clientY);
      const cran = e.deltaMode !== 0 || (Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      if (cran) {
        zoomerVers(e.deltaY < 0 ? palierSuivant(cibleK) : palierPrecedent(cibleK), point);
        return;
      }
      // Pincement du pavé : zoom continu sous le curseur, rangé quand les doigts s'arrêtent.
      const base = anime ? vue : brut;
      suivre(zoomerSur(base, base.k * Math.exp(-e.deltaY / 100), point));
      window.clearTimeout(minuteurPince);
      minuteurPince = window.setTimeout(() => relacher(), 160);
    };
    const onPointerLeave = () => {
      // Fin du passage : le voile pourra être montré de nouveau au prochain.
      window.clearTimeout(minuteurMolette);
      voileMoletteVu = false;
    };
    // Safari : pincement du pavé par événements `gesture*`. iOS les envoie AUSSI pendant un pincement tactile, en
    // plus des `touch*` : dès qu'un doigt a touché la carte, seul le suivi tactile agit (jamais deux à la fois).
    let tactile = false;
    let geste = false;
    let kGeste = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      if (tactile) return;
      geste = true;
      kGeste = vue.k;
      brut = vue;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      if (tactile || !geste) return;
      const g = e as Event & { scale?: number; clientX?: number; clientY?: number };
      const point = ancre(g.clientX ?? 0, g.clientY ?? 0);
      suivre(zoomerSur(brut, kGeste * (g.scale ?? 1), point));
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      if (tactile || !geste) return;
      geste = false;
      relacher();
    };

    // ── Souris : glisser pour déplacer la carte zoomée, avec une légère inertie ──────────────────────────────
    let glisse: { id: number; x: number; y: number; parcouru: number } | null = null;
    let traces: { t: number; x: number; y: number }[] = [];
    let avale = false;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0 || vue.k <= 1.001) return;
      if ((e.target as Element).closest(INTERACTIF)) return;
      glisse = { id: e.pointerId, x: e.clientX, y: e.clientY, parcouru: 0 };
      traces = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
      cancelAnimationFrame(image);
      brut = vue;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!glisse || e.pointerId !== glisse.id) return;
      const dx = e.clientX - glisse.x;
      const dy = e.clientY - glisse.y;
      glisse.x = e.clientX;
      glisse.y = e.clientY;
      glisse.parcouru += Math.abs(dx) + Math.abs(dy);
      if (glisse.parcouru < 4) return;
      if (!zone.hasAttribute("data-glisse")) {
        zone.setAttribute("data-glisse", "");
        try {
          zone.setPointerCapture?.(e.pointerId);
        } catch {
          // Pointeur déjà relâché : sans capture, le glissement fonctionne quand même dans la zone.
        }
      }
      traces = [
        ...traces.filter((p) => e.timeStamp - p.t < 120),
        { t: e.timeStamp, x: e.clientX, y: e.clientY },
      ];
      suivre(deplacer(brut, dx, dy));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!glisse || e.pointerId !== glisse.id) return;
      const aGlisse = glisse.parcouru >= 4;
      glisse = null;
      if (zone.hasAttribute("data-glisse")) {
        zone.removeAttribute("data-glisse");
        try {
          if (zone.hasPointerCapture?.(e.pointerId)) zone.releasePointerCapture(e.pointerId);
        } catch {
          // Capture déjà rendue par le navigateur.
        }
      }
      if (!aGlisse) return;
      avale = true;
      window.clearTimeout(minuteurAvale);
      minuteurAvale = window.setTimeout(() => (avale = false), 0);
      const debut = traces[0];
      const duree = debut ? e.timeStamp - debut.t : 0;
      const vx = debut && duree > 0 ? (e.clientX - debut.x) / duree : 0;
      const vy = debut && duree > 0 ? (e.clientY - debut.y) / duree : 0;
      // Inertie légère : la carte continue 180 ms à la vitesse du lâcher, puis s'arrête dans ses bornes.
      relacher(Math.hypot(vx, vy) > 0.25 && !reduit() ? { x: vx * 180, y: vy * 180 } : undefined);
    };
    // Un glissement n'ouvre pas la fiche sous le curseur.
    const onClic = (e: MouseEvent) => {
      if (!avale) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onDblClick = (e: MouseEvent) => {
      if ((e.target as Element).closest(INTERACTIF)) return;
      e.preventDefault();
      if (cibleK >= ZOOM_MAX - 0.01) return;
      zoomerVers(palierSuivant(cibleK), ancre(e.clientX, e.clientY));
    };

    // Clic sur une pastille : la vue cadre ses membres, avec une marge.
    const onCadrer = (e: MouseEvent) => {
      const bouton = (e.target as Element).closest<HTMLElement>("[data-cadrer]");
      if (!bouton) return;
      const pts = (bouton.dataset.cadrer ?? "")
        .split("|")
        .map((id) => donnees.current.parId.get(id))
        .filter((p): p is PointZoom => Boolean(p));
      animer(vueSurPoints(pts, taille(), palierSuivant(vue.k)));
    };

    // ── Tactile : un doigt fait défiler la page, deux doigts déplacent et pincent, double-toucher = palier suivant ──
    let pince: { d: number; x: number; y: number; depart: Vue } | null = null;
    let appui: { t: number; x: number; y: number } | null = null;
    let dernierAppui: { t: number; x: number; y: number } | null = null;
    const milieu = (t: TouchList) => {
      const [a, b] = [t[0]!, t[1]!];
      return {
        d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
      };
    };
    const onTouchStart = (e: TouchEvent) => {
      tactile = true;
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        cancelAnimationFrame(image);
        pince = { ...milieu(e.touches), depart: vue };
        appui = null;
        setVoile(null);
      } else if (e.touches.length === 1) {
        const t = e.touches[0]!;
        appui = { t: e.timeStamp, x: t.clientX, y: t.clientY };
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2 && pince) {
        if (e.cancelable) e.preventDefault();
        const m = milieu(e.touches);
        const k = pince.d > 0 ? pince.depart.k * (m.d / pince.d) : pince.depart.k;
        const v = zoomerSur(pince.depart, k, ancre(pince.x, pince.y));
        suivre(deplacer(v, m.x - pince.x, m.y - pince.y));
        return;
      }
      const t = e.touches[0];
      if (
        t &&
        appui &&
        vue.k > 1.001 &&
        Math.hypot(t.clientX - appui.x, t.clientY - appui.y) > 12
      ) {
        // Un doigt sur la carte zoomée : la page défile (jamais de piège), on dit comment déplacer la carte.
        montrerVoile("doigts");
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (pince) {
        if (e.touches.length < 2) {
          pince = null;
          relacher();
        }
        return;
      }
      const t = e.changedTouches[0];
      if (!t || !appui || e.touches.length > 0) return;
      const bref =
        e.timeStamp - appui.t < 300 && Math.hypot(t.clientX - appui.x, t.clientY - appui.y) < 10;
      appui = null;
      if (!bref || (e.target as Element).closest(INTERACTIF)) {
        dernierAppui = null;
        return;
      }
      if (
        dernierAppui &&
        e.timeStamp - dernierAppui.t < 320 &&
        Math.hypot(t.clientX - dernierAppui.x, t.clientY - dernierAppui.y) < 32
      ) {
        dernierAppui = null;
        if (e.cancelable) e.preventDefault();
        if (cibleK < ZOOM_MAX - 0.01)
          zoomerVers(palierSuivant(cibleK), ancre(t.clientX, t.clientY));
        return;
      }
      dernierAppui = { t: e.timeStamp, x: t.clientX, y: t.clientY };
    };

    // ── Clavier : + − 0 et flèches ───────────────────────────────────────────────────────────────────────────
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as Element).closest("input, select, textarea")) return;
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        moteur.current?.zoomer(1);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        moteur.current?.zoomer(-1);
      } else if (e.key === "0") {
        e.preventDefault();
        animer(IDENTITE);
      } else if (vue.k > 1.001) {
        const c = taille();
        const sens: Record<string, [number, number]> = {
          ArrowLeft: [c.l / 4, 0],
          ArrowRight: [-c.l / 4, 0],
          ArrowUp: [0, c.h / 4],
          ArrowDown: [0, -c.h / 4],
        };
        const d = sens[e.key];
        if (!d) return; // Tab et le reste : rien n'est capté.
        e.preventDefault();
        animer(bornerVue(deplacer(bornerVue(vue, c), d[0], d[1]), c), 160);
      }
    };

    // ── Filtre de rôle de la page (hub) et taille de la scène ────────────────────────────────────────────────
    const lireFiltre = () =>
      setFiltre(
        section?.querySelector<HTMLInputElement>("input[data-f]:checked")?.dataset.f ?? "tous",
      );
    const lireTaille = () => {
      setLargeur(calque.offsetWidth);
      if (!estIdentite(vue)) poser(bornerVue(vue, taille()));
      planifierRangement();
    };
    const elements = [...calque.querySelectorAll<HTMLElement>("[data-point]")];
    setAbsents(
      new Set(
        points.filter((p) => !elements.some((el) => el.dataset.point === p.id)).map((p) => p.id),
      ),
    );
    setRoles(
      new Map(elements.map((el) => [el.dataset.point ?? "", el.dataset.role ?? ""] as const)),
    );
    const elSiege = calque.querySelector<HTMLElement>("[data-siege]");
    setSiege(elSiege ? { x: Number(elSiege.dataset["x"]), y: Number(elSiege.dataset["y"]) } : null);
    setHote(calque.querySelector<HTMLElement>("[data-pastilles]"));
    lireFiltre();
    lireTaille();
    scene.dataset.niveau = "1";
    scene.setAttribute("data-zoom-pret", "");
    // Le clavier (+ − 0, flèches) remonte des boutons et liens de la carte jusqu'à la scène : pas de focus propre.
    ranger();

    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(lireTaille);
    ro?.observe(scene);
    section?.addEventListener("change", lireFiltre);
    zone.addEventListener("wheel", onWheel, { passive: false });
    zone.addEventListener("pointerleave", onPointerLeave);
    zone.addEventListener("gesturestart", onGestureStart);
    zone.addEventListener("gesturechange", onGestureChange);
    zone.addEventListener("gestureend", onGestureEnd);
    zone.addEventListener("pointerdown", onPointerDown);
    zone.addEventListener("pointermove", onPointerMove);
    zone.addEventListener("pointerup", onPointerUp);
    zone.addEventListener("pointercancel", onPointerUp);
    zone.addEventListener("click", onClic, true);
    zone.addEventListener("dblclick", onDblClick);
    calque.addEventListener("click", onCadrer);
    for (const t of ["change", "focusin", "pointerover"]) calque.addEventListener(t, onOuvrir);
    zone.addEventListener("touchstart", onTouchStart, { passive: false });
    zone.addEventListener("touchmove", onTouchMove, { passive: false });
    zone.addEventListener("touchend", onTouchEnd, { passive: false });
    zone.addEventListener("touchcancel", onTouchEnd);
    scene.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(minuteurRangement);
      window.clearTimeout(minuteurVoile);
      window.clearTimeout(minuteurPince);
      window.clearTimeout(minuteurMolette);
      window.clearTimeout(minuteurAvale);
      moteur.current = null;
      ro?.disconnect();
      section?.removeEventListener("change", lireFiltre);
      zone.removeEventListener("wheel", onWheel);
      zone.removeEventListener("pointerleave", onPointerLeave);
      zone.removeEventListener("gesturestart", onGestureStart);
      zone.removeEventListener("gesturechange", onGestureChange);
      zone.removeEventListener("gestureend", onGestureEnd);
      zone.removeEventListener("pointerdown", onPointerDown);
      zone.removeEventListener("pointermove", onPointerMove);
      zone.removeEventListener("pointerup", onPointerUp);
      zone.removeEventListener("pointercancel", onPointerUp);
      zone.removeEventListener("click", onClic, true);
      zone.removeEventListener("dblclick", onDblClick);
      calque.removeEventListener("click", onCadrer);
      for (const t of ["change", "focusin", "pointerover"]) calque.removeEventListener(t, onOuvrir);
      fermerFeuille();
      zone.removeEventListener("touchstart", onTouchStart);
      zone.removeEventListener("touchmove", onTouchMove);
      zone.removeEventListener("touchend", onTouchEnd);
      zone.removeEventListener("touchcancel", onTouchEnd);
      scene.removeEventListener("keydown", onKey);
      // Retour au rendu du serveur.
      calque.style.transform = "";
      calque.style.willChange = "";
      scene.style.removeProperty("--zk");
      scene.style.removeProperty("--lv");
      for (const a of ["data-niveau", "data-zoom-pret", "data-zoome"]) scene.removeAttribute(a);
      zone.removeAttribute("data-zoome");
      zone.removeAttribute("data-glisse");
      for (const el of calque.querySelectorAll<HTMLElement>("[data-vu]:not([data-toujours])"))
        el.removeAttribute("data-vu");
      for (const el of calque.querySelectorAll<HTMLElement>("[data-cote]"))
        el.removeAttribute("data-cote");
      for (const [pt, classe] of classesInitiales) {
        pt.className = classe;
        pt.style.removeProperty("--xe");
      }
    };
  }, [points]);

  // ── Place des points à chaque palier : ×1 = le rendu du serveur ; au-delà, seul, en couronne ou fondu ──────
  const origines = useRef(
    new Map<HTMLElement, { left: string; top: string; ex: string; ey: string }>(),
  );
  const decalages = useRef(new Map<HTMLElement, { dx: string; dy: string }>());
  useLayoutEffect(() => {
    const calque = racine.current?.parentElement?.querySelector<HTMLElement>("[data-calque]");
    if (!calque) return;
    const memo = origines.current;
    const memoDx = decalages.current;
    const placer = (el: HTMLElement, x: string, y: string, ex = 0, ey = 0, fondu = false) => {
      if (!memo.has(el))
        memo.set(el, {
          left: el.style.left,
          top: el.style.top,
          ex: el.style.getPropertyValue("--ex"),
          ey: el.style.getPropertyValue("--ey"),
        });
      el.style.left = x;
      el.style.top = y;
      if (ex || ey) {
        el.style.setProperty("--ex", `${ex}px`);
        el.style.setProperty("--ey", `${ey}px`);
      } else {
        el.style.removeProperty("--ex");
        el.style.removeProperty("--ey");
      }
      el.toggleAttribute("data-fondu", fondu);
    };
    const remettre = (el: HTMLElement) => {
      const o = memo.get(el);
      if (o) placer(el, o.left, o.top, parseFloat(o.ex) || 0, parseFloat(o.ey) || 0);
    };
    const parPoint = new Map<string, HTMLElement>();
    for (const el of calque.querySelectorAll<HTMLElement>("[data-point]"))
      parPoint.set(el.dataset.point ?? "", el);
    if (niveau === 1) {
      for (const el of parPoint.values()) remettre(el);
    } else {
      const places = new Set<string>();
      for (const g of actifs) {
        const f = figure(g, niveau);
        const decalages = f === "couronne" ? decalagesCouronne(g.ids.length) : [];
        g.ids.forEach((id, i) => {
          const el = parPoint.get(id);
          const p = parId.get(id);
          if (!el || !p) return;
          places.add(id);
          if (f === "pastille") placer(el, gauche(g.x), haut(g.y), 0, 0, true);
          else if (f === "couronne")
            placer(el, gauche(g.x), haut(g.y), decalages[i]?.x ?? 0, decalages[i]?.y ?? 0);
          else placer(el, gauche(p.x), haut(p.y));
        });
      }
      // Hors filtre de rôle : la page les masque déjà ; ils restent à leur vraie place.
      for (const [id, el] of parPoint) {
        const p = parId.get(id);
        if (!places.has(id) && p) placer(el, gauche(p.x), haut(p.y));
      }
    }
    // Léger décalage de chaque dessin : le siège dégagé, rien sur rien (`ecarter`).
    const decaler = (el: HTMLElement, e: { x: number; y: number } | undefined) => {
      if (!memoDx.has(el))
        memoDx.set(el, {
          dx: el.style.getPropertyValue("--dx"),
          dy: el.style.getPropertyValue("--dy"),
        });
      el.style.setProperty("--dx", `${e?.x ?? 0}px`);
      el.style.setProperty("--dy", `${e?.y ?? 0}px`);
    };
    if (niveau === 1) {
      const amas = [...calque.querySelectorAll<HTMLElement>("[data-amas]")];
      const u = pxParUnite({ l: largeur, h: 0 });
      const res =
        largeur > 0
          ? ecarter(
              amas.map((a) => ({
                x: Number(a.dataset["x"]) * u,
                y: Number(a.dataset["y"]) * u,
                r: Number(a.dataset["rayon"]),
              })),
              siege ? { x: siege.x * u, y: siege.y * u } : null,
            )
          : [];
      if (largeur > 0)
        amas.forEach((a, i) => {
          for (const el of a.querySelectorAll<HTMLElement>(":scope > :is(.pt, .couronne, .lyl)"))
            decaler(el, res[i]);
        });
    } else {
      for (const g of actifs)
        for (const id of g.ids) {
          const el = parPoint.get(id);
          if (el) decaler(el, ecarts.get(g.cle));
        }
    }
    moteur.current?.ranger();
  }, [niveau, actifs, figure, parId, ecarts, largeur, siege]);
  useEffect(() => {
    const memo = origines.current;
    const memoDx = decalages.current;
    return () => {
      for (const [el, o] of memoDx) {
        for (const [nom, v] of [
          ["--dx", o.dx],
          ["--dy", o.dy],
        ] as const) {
          if (v) el.style.setProperty(nom, v);
          else el.style.removeProperty(nom);
        }
      }
      memoDx.clear();
      for (const [el, o] of memo) {
        el.style.left = o.left;
        el.style.top = o.top;
        if (o.ex) el.style.setProperty("--ex", o.ex);
        else el.style.removeProperty("--ex");
        if (o.ey) el.style.setProperty("--ey", o.ey);
        else el.style.removeProperty("--ey");
        el.removeAttribute("data-fondu");
      }
      memo.clear();
    };
  }, []);

  const cleActive = useMemo(
    () => new Set(niveau === 1 ? [] : actifs.map((g) => `${figure(g, niveau)}:${g.cle}`)),
    [niveau, actifs, figure],
  );
  /** Un groupe en fondu rejoint le groupe actif qui contient ses membres (regroupement), sinon reste sur place. */
  const placeDe = (g: Groupe, actif: boolean): Groupe => {
    if (actif || niveau === 1) return g;
    const parent = actifs.find((a) => a.ids.length > g.ids.length && a.ids.includes(g.ids[0]!));
    return parent ?? g;
  };

  return (
    <div ref={racine} className="cfu-ui" data-zoom-carte="">
      <p
        className="cfu-voile"
        aria-hidden="true"
        {...(voile ? { "data-vu": "" } : {})}
        data-voile=""
      >
        {voile === "doigts"
          ? "Deux doigts pour déplacer la carte"
          : `${surMac() ? "⌘" : "Ctrl"} + molette pour zoomer`}
      </p>
      {/* `aria-disabled`, jamais `disabled` : un bouton qui a le focus et devient `disabled` le perd (il part sur
          <body>), et les touches + − 0 et flèches, écoutées sur la scène, ne répondent plus (WCAG 2.4.3). */}
      <div role="group" aria-label="Zoom de la carte" className="cfu-cmd">
        <span ref={indicateur} className="cfu-niv" data-niveau-affiche="" aria-hidden="true">
          ×1
        </span>
        <button
          type="button"
          className="cfu-btn"
          data-action="plus"
          aria-label="Zoomer"
          aria-disabled={auMax}
          onClick={() => {
            if (!auMax) moteur.current?.zoomer(1);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="cfu-bulle" aria-hidden="true">
            Zoomer
          </span>
        </button>
        <button
          type="button"
          className="cfu-btn"
          data-action="moins"
          aria-label="Dézoomer"
          aria-disabled={!zoome}
          onClick={() => {
            if (zoome) moteur.current?.zoomer(-1);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M5 12h14" />
          </svg>
          <span className="cfu-bulle" aria-hidden="true">
            Dézoomer
          </span>
        </button>
        <button
          type="button"
          className="cfu-btn"
          data-action="recentrer"
          aria-label="Recentrer : revenir à la vue d'ensemble"
          aria-disabled={!zoome}
          onClick={() => {
            if (zoome) moteur.current?.recentrer();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="6" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" />
          </svg>
          <span className="cfu-bulle" aria-hidden="true">
            Recentrer
          </span>
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {zoome ? `Zoom ×${niveau}` : "Vue d'ensemble"}
      </p>
      {hote
        ? createPortal(
            rendus.map(({ cle, g }) => {
              const actif = cleActive.has(cle);
              const place = placeDe(g, actif);
              const n = g.ids.length;
              const rayon = rayonCouronne(n);
              // Une seule ville : sa liste. Plusieurs villes : la section des listes, si la page en a une.
              const villes = new Set(
                g.ids.map((id) => parId.get(id)?.ancre ?? parId.get(id)?.lieu),
              );
              const cible = villes.size <= 1 ? g.ancre : ancreListes;
              return (
                <div
                  key={cle}
                  className="cfu-fixe cfu-groupe"
                  data-groupe={g.figure}
                  {...(actif ? {} : { "data-inactif": "" })}
                  style={{
                    left: gauche(place.x),
                    top: haut(place.y),
                    ["--dx" as string]: `${ecarts.get(place.cle)?.x ?? 0}px`,
                    ["--dy" as string]: `${ecarts.get(place.cle)?.y ?? 0}px`,
                  }}
                >
                  {g.figure === "couronne" ? (
                    <span
                      className="cfu-anneau"
                      aria-hidden="true"
                      style={{ width: diametreCouronne(n), height: diametreCouronne(n) }}
                    >
                      <b>{n}</b>
                    </span>
                  ) : cible && (g.confondus || niveau === ZOOM_MAX) ? (
                    // Plus de scission possible : la pastille ouvre la liste de la ville (ou des villes).
                    <a
                      href={`${pageListes}#${cible}`}
                      className="cfu-pastille"
                      data-pastille={n}
                      tabIndex={actif ? undefined : -1}
                      aria-label={`${libellePastille(n, g.lieu)} : voir la liste`}
                    >
                      {n}
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="cfu-pastille"
                      data-pastille={n}
                      tabIndex={actif ? undefined : -1}
                      aria-label={`${libellePastille(n, g.lieu)} : zoomer sur ce groupe`}
                      data-cadrer={g.ids.join("|")}
                    >
                      {n}
                    </button>
                  )}
                  {g.lieu ? (
                    <span
                      className="cfu-nom"
                      data-nom=""
                      data-poids={n}
                      aria-hidden="true"
                      style={{
                        ["--dn" as string]: `${(g.figure === "couronne" ? rayon + 18 : 22) + 5}px`,
                      }}
                    >
                      {g.lieu}
                    </span>
                  ) : null}
                </div>
              );
            }),
            hote,
          )
        : null}
    </div>
  );
}
