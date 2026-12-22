"use client";
// use-client: zoom de la carte (molette, pincement, glissement, clavier, animation par requestAnimationFrame).
/**
 * Îlot de zoom de la carte de référence. Chargé à la demande par `ChargeurZoom` (jamais dans le premier chargement).
 *
 * Principe : UN calque (`[data-cadre-carte]` : le tracé et les points du serveur) est déplacé par
 * `transform: translate() scale()`, écrit directement à chaque image, sans passer par React. Le zoom est aussi
 * écrit dans `--z` : la feuille de la carte contre-met à l'échelle tout ce qui doit garder sa taille à l'écran
 * (contour, trame, points, pastilles, noms). React ne rend que ce qui change par PALIER : groupes, noms de villes,
 * boutons, indicateur. La vue d'ensemble est le rendu du serveur, intact : `transform` retiré, points remis.
 *
 * Gestes : boutons + / − / Recentrer, paliers ×1 ×2 ×4 ×8 ; Ctrl ou ⌘ + molette (sans touche, la page défile et un
 * voile le dit) ; pincement du pavé tactile et à deux doigts ; un doigt fait défiler la page ; double-clic et
 * double-toucher ; glisser avec inertie ; clavier + − 0 et flèches. `prefers-reduced-motion` : sans animation.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { PropsZoomCarte } from "./ChargeurZoom";
import {
  DUREE_ANIMATION_MS,
  REPERE,
  VUE_ENSEMBLE,
  ZOOM_MAX,
  ZOOM_MIN,
  amorti,
  assouplir,
  bornerVue,
  cadrer,
  centreDe,
  deplacer,
  emprise,
  estVueEnsemble,
  etiquettesDuNiveau,
  interpoler,
  largeurEstimee,
  libellePastille,
  libelleZoom,
  niveauDe,
  palierPrecedent,
  palierSuivant,
  pastilleEstLien,
  pastilleSansPoint,
  placerEtiquettes,
  pxParUnite,
  ralentir,
  regrouper,
  trameDe,
  transformDe,
  versEcran,
  zoomerAutour,
  type Boite,
  type EtiquetteVille,
  type Geometrie,
  type Groupe,
  type Obstacle,
  type PointZoom,
  type Regroupement,
  type Vue,
} from "./zoom-logique";

const GEO_VIDE: Geometrie = { l: 0, h: 0, x0: 0, y0: 0, L: 0, H: 0 };

/** Ce qui entoure la carte dans sa zone (pixels de la zone) : les noms de villes ne s'y écrivent pas. */
interface Entours {
  /** Largeur prise à gauche par la colonne de texte (format large), 0 sinon. */
  colonne: number;
  /** Les commandes du zoom. */
  commandes: Boite | null;
  /** Police des noms, pour les mesurer. */
  police: string;
}
const ENTOURS_VIDES: Entours = { colonne: 0, commandes: null, police: "800 12px sans-serif" };
const INTERACTIF = "a, button, label, input, select, textarea, summary";
const sansAccent = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const reduit = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const surMac = (): boolean =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform ?? "");

/** Position d'un point du serveur, lue dans son style (`left` et `top` en pour cent du calque). */
function positionServeur(el: HTMLElement): { x: number; y: number } | null {
  const gauche = Number.parseFloat(el.style.left);
  const haut = Number.parseFloat(el.style.top);
  if (!Number.isFinite(gauche) || !Number.isFinite(haut)) return null;
  return { x: (gauche / 100) * REPERE.l, y: (haut / 100) * REPERE.h };
}

let toile: CanvasRenderingContext2D | null | undefined;
/** Largeur réelle d'un nom à l'écran (police de la page) ; estimation si le navigateur ne sait pas mesurer. */
function largeurNom(nom: string, police: string): number {
  if (toile === undefined) {
    try {
      // jsdom (tests) n'a pas de toile : l'estimation suffit, sans message d'erreur.
      toile = /jsdom/i.test(navigator.userAgent)
        ? null
        : document.createElement("canvas").getContext("2d");
    } catch {
      toile = null;
    }
  }
  if (!toile) return largeurEstimee(nom);
  toile.font = police;
  const l = toile.measureText(nom).width;
  return l > 0 ? Math.ceil(l + 18) : largeurEstimee(nom);
}

interface Repos {
  el: HTMLElement;
  gauche: string;
  haut: string;
  classe: string;
  /** Position rendue par le serveur (couronne comprise), en unités du tracé. */
  serveur: { x: number; y: number };
}

interface Sortant {
  cle: string;
  groupe: Groupe;
  dex: number;
  dey: number;
}

const cleDe = (g: Groupe): string => `${g.forme}:${g.cle}:${g.ids.length}`;

export default function ZoomCarte({ points, etiquettes, ancreListes }: PropsZoomCarte) {
  const racine = useRef<HTMLDivElement>(null);
  const [calque, setCalque] = useState<HTMLElement | null>(null);
  /** Vue visée ou posée : ce que React rend (groupes, noms, boutons). La vue en cours d'animation est dans `vue`. */
  const [cible, setCible] = useState<Vue>(VUE_ENSEMBLE);
  const [geo, setGeo] = useState<Geometrie>(GEO_VIDE);
  const [entours, setEntours] = useState<Entours>(ENTOURS_VIDES);
  const [indice, setIndice] = useState<string | null>(null);
  const [sortants, setSortants] = useState<ReadonlyArray<Sortant>>([]);
  /** D'où vient chaque groupe qui apparaît (clé → décalage d'entrée en pixels). */
  const [origines, setOrigines] = useState<ReadonlyMap<string, { dex: number; dey: number }>>(
    new Map(),
  );
  const [absents, setAbsents] = useState<ReadonlySet<string>>(new Set());

  const vue = useRef<Vue>(VUE_ENSEMBLE);
  const cibleRef = useRef<Vue>(VUE_ENSEMBLE);
  const geoRef = useRef<Geometrie>(GEO_VIDE);
  const anim = useRef(0);
  const minuteurIndice = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const minuteurSortants = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const repos = useRef<Map<string, Repos>>(new Map());
  const enMode = useRef(false);
  const pasTrame = useRef(0);
  const precedent = useRef<Regroupement | null>(null);

  const parId = useMemo(() => new Map(points.map((p) => [p.id, p] as const)), [points]);
  const zone = useCallback((): HTMLElement | null => racine.current?.parentElement ?? null, []);

  // ───────── Mesures : le calque au repos dans la zone (jamais touchées par `transform`). ─────────
  const mesurer = useCallback((): Geometrie => {
    const z = zone();
    const c = z?.querySelector<HTMLElement>("[data-cadre-carte]") ?? null;
    if (!z || !c) return GEO_VIDE;
    // Au sous-pixel près (`offsetLeft` arrondit) : une erreur d'un demi-pixel sur l'origine du calque déplace
    // l'ancre de plusieurs pixels à ×8. La boîte lue à l'écran est ramenée à la boîte au repos.
    const rz = z.getBoundingClientRect();
    const rc = c.getBoundingClientRect();
    const v = vue.current;
    const g = {
      l: rc.width / v.z,
      h: rc.height / v.z,
      x0: rc.left - rz.left - v.tx,
      y0: rc.top - rz.top - v.ty,
      L: z.clientWidth,
      H: z.clientHeight,
    };
    geoRef.current = g;
    // Autour de la carte : la colonne de texte posée sur la zone (format large) et les commandes.
    let colonne = 0;
    for (const el of z.parentElement?.querySelectorAll<HTMLElement>(".cfu-haut, .cfu-bas") ?? []) {
      const re = el.getBoundingClientRect();
      if (re.bottom > rz.top && re.top < rz.bottom && re.width < rz.width * 0.6)
        colonne = Math.max(colonne, re.right - rz.left);
    }
    const cmd = z.querySelector<HTMLElement>(".cfu-cmd")?.getBoundingClientRect();
    setEntours({
      colonne,
      commandes: cmd
        ? { x: cmd.left - rz.left, y: cmd.top - rz.top, l: cmd.width, h: cmd.height }
        : null,
      police: `800 12px ${getComputedStyle(c).fontFamily || "sans-serif"}`,
    });
    return g;
  }, [zone]);

  // ───────── Écriture directe de la vue : une transformation, deux variables, la trame au changement de pas. ─────────
  const ecrire = useCallback(
    (v: Vue) => {
      vue.current = v;
      const z = zone();
      const c = z?.querySelector<HTMLElement>("[data-cadre-carte]");
      if (!z || !c) return;
      const identite = estVueEnsemble(v);
      c.style.transform = identite ? "" : transformDe(v);
      if (identite) {
        c.style.removeProperty("--z");
        c.style.removeProperty("--kz");
      } else {
        c.style.setProperty("--z", v.z.toFixed(4));
        c.style.setProperty("--kz", (pxParUnite(geoRef.current) * v.z).toFixed(4));
      }
      const trame = trameDe(identite ? 1 : v.z);
      if (trame.pas !== pasTrame.current) {
        pasTrame.current = trame.pas;
        c.querySelectorAll<SVGPatternElement>("pattern[data-trame]").forEach((m) => {
          m.setAttribute("x", String(-trame.pas / 2));
          m.setAttribute("y", String(-trame.pas / 2));
          m.setAttribute("width", String(trame.pas));
          m.setAttribute("height", String(trame.pas));
          const grain = m.querySelector("circle");
          grain?.setAttribute("cx", String(trame.pas / 2));
          grain?.setAttribute("cy", String(trame.pas / 2));
        });
      }
      z.dataset["zoom"] = (identite ? 1 : v.z).toFixed(3);
    },
    [zone],
  );

  // ───────── Entrée et sortie du mode zoom : les points passent à la position de leur ville, puis reviennent. ─────────
  const entrer = useCallback(() => {
    const z = zone();
    if (!z || enMode.current) return;
    enMode.current = true;
    for (const [id, r] of repos.current) {
      const p = parId.get(id);
      if (!p) continue;
      r.el.style.left = `${((p.x / REPERE.l) * 100).toFixed(3)}%`;
      r.el.style.top = `${((p.y / REPERE.h) * 100).toFixed(3)}%`;
    }
    z.setAttribute("data-zoome", "");
  }, [zone, parId]);

  /** Les points à la place exacte que le serveur leur a donnée (couronnes comprises), exprimée dans le mode zoom. */
  const versRepos = useCallback(() => {
    for (const [id, r] of repos.current) {
      const p = parId.get(id);
      if (!p) continue;
      r.el.style.setProperty("--gx", (r.serveur.x - p.x).toFixed(2));
      r.el.style.setProperty("--gy", (r.serveur.y - p.y).toFixed(2));
      r.el.style.setProperty("--ox", "0px");
      r.el.style.setProperty("--oy", "0px");
      r.el.removeAttribute("data-fondu");
    }
  }, [parId]);

  const sortir = useCallback(() => {
    const z = zone();
    if (!z || !enMode.current) return;
    enMode.current = false;
    z.removeAttribute("data-zoome");
    z.removeAttribute("data-retour");
    for (const r of repos.current.values()) {
      r.el.style.left = r.gauche;
      r.el.style.top = r.haut;
      r.el.className = r.classe;
      r.el.style.removeProperty("--fx");
      r.el.style.removeProperty("--fl");
      r.el.removeAttribute("data-fondu");
    }
    precedent.current = null;
  }, [zone]);

  /** Fin d'un mouvement : la vue est posée, le calque redevient net, les petites fiches savent où elles sont. */
  const poser = useCallback(
    (fin: Vue) => {
      cancelAnimationFrame(anim.current);
      ecrire(fin);
      const z = zone();
      const c = z?.querySelector<HTMLElement>("[data-cadre-carte]");
      if (c) c.style.willChange = "";
      const trame = trameDe(fin.z);
      c?.querySelectorAll("pattern[data-trame] circle").forEach((g) => {
        g.setAttribute("r", String(Math.round(trame.rayon * 1000) / 1000));
      });
      if (estVueEnsemble(fin)) sortir();
      z?.removeAttribute("data-glisse");
      if (z) z.dataset["zoomEtat"] = "repos";
      cibleRef.current = fin;
      setCible(fin);
    },
    [ecrire, sortir, zone],
  );

  /** Aller vers une vue : 250 ms avec amorti ; immédiat si l'animation est réduite. */
  const aller = useCallback(
    (visee: Vue, duree = DUREE_ANIMATION_MS) => {
      cancelAnimationFrame(anim.current);
      const g = geoRef.current;
      const fin = bornerVue(visee, g);
      const depart = vue.current;
      const z = zone();
      if (!z) return;
      if (!estVueEnsemble(fin) || !estVueEnsemble(depart)) entrer();
      if (estVueEnsemble(fin) && !estVueEnsemble(depart)) {
        z.setAttribute("data-retour", "");
        versRepos();
      } else z.removeAttribute("data-retour");
      cibleRef.current = fin;
      setCible(fin);
      const immobile =
        Math.abs(fin.z - depart.z) < 0.001 &&
        Math.abs(fin.tx - depart.tx) < 0.5 &&
        Math.abs(fin.ty - depart.ty) < 0.5;
      if (reduit() || duree <= 0 || immobile || typeof requestAnimationFrame !== "function") {
        poser(fin);
        return;
      }
      z.dataset["zoomEtat"] = "mouvement";
      const c = z.querySelector<HTMLElement>("[data-cadre-carte]");
      if (c) c.style.willChange = "transform";
      const t0 = performance.now();
      const pas = (t: number) => {
        const k = Math.min(1, (t - t0) / duree);
        if (k >= 1) {
          poser(fin);
          return;
        }
        ecrire(interpoler(depart, fin, amorti(k)));
        anim.current = requestAnimationFrame(pas);
      };
      anim.current = requestAnimationFrame(pas);
    },
    [entrer, poser, ecrire, versRepos, zone],
  );

  /** Pendant un geste continu : la vue suit les doigts, sans animation ; React n'est prévenu qu'aux changements nets. */
  const suivre = useCallback(
    (brute: Vue) => {
      cancelAnimationFrame(anim.current);
      const z = zone();
      if (!z) return;
      const v = assouplir(brute, geoRef.current);
      if (!estVueEnsemble(v)) entrer();
      z.removeAttribute("data-retour");
      z.dataset["zoomEtat"] = "mouvement";
      const c = z.querySelector<HTMLElement>("[data-cadre-carte]");
      if (c) c.style.willChange = "transform";
      ecrire(v);
      const connue = cibleRef.current;
      if (Math.abs(v.z - connue.z) / connue.z > 0.12) {
        const net = { ...v, z: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.z)) };
        cibleRef.current = net;
        setCible(net);
      }
    },
    [entrer, ecrire, zone],
  );

  /**
   * Vue d'ensemble : deux noms de villes du serveur qui se recouvrent (villes voisines) ne sont pas lisibles ;
   * le second est masqué. Le siège passe d'abord, puis l'ordre de la page. Refait à chaque redimensionnement.
   */
  const demelerNoms = useCallback(() => {
    const c = zone()?.querySelector<HTMLElement>("[data-cadre-carte]");
    if (!c || enMode.current) return;
    const noms = [...c.querySelectorAll<HTMLElement>(".pt .vl, .lyl .vl, .cfu-ici")];
    for (const el of noms) el.removeAttribute("data-nom-masque");
    const gardes: DOMRect[] = [];
    const rang = (el: HTMLElement) =>
      el.closest("[data-siege]") || el.matches(".cfu-ici") ? 0 : 1;
    for (const el of noms.sort((a, b) => rang(a) - rang(b))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue; // nom non affiché (téléphone)
      const recouvre = gardes.some(
        (g) =>
          r.left < g.right - 1 &&
          g.left < r.right - 1 &&
          r.top < g.bottom - 1 &&
          g.top < r.bottom - 1,
      );
      if (recouvre) el.setAttribute("data-nom-masque", "");
      else gardes.push(r);
    }
  }, [zone]);

  const montrerIndice = useCallback((texte: string) => {
    setIndice(texte);
    clearTimeout(minuteurIndice.current);
    minuteurIndice.current = setTimeout(() => setIndice(null), 1500);
  }, []);

  // ───────── Montage : repérer le calque et les points du serveur ; démontage : tout remettre. ─────────
  useLayoutEffect(() => {
    const z = zone();
    const c = z?.querySelector<HTMLElement>("[data-cadre-carte]") ?? null;
    if (!z || !c) return;
    const table = new Map<string, Repos>();
    const manquants = new Set<string>();
    for (const p of points) {
      const el = c.querySelector<HTMLElement>(`[data-point="${CSS.escape(p.id)}"]`);
      if (!el) {
        manquants.add(p.id);
        continue;
      }
      table.set(p.id, {
        el,
        gauche: el.style.left,
        haut: el.style.top,
        classe: el.className,
        serveur: positionServeur(el) ?? { x: p.x, y: p.y },
      });
    }
    repos.current = table;
    // Dès le montage (hors mode zoom, donc sans effet à l'écran) : au premier zoom, les points partent de la
    // place que le serveur leur a donnée, sans transition parasite.
    for (const [id, r] of table) {
      const p = points.find((q) => q.id === id)!;
      r.el.style.setProperty("--gx", (r.serveur.x - p.x).toFixed(2));
      r.el.style.setProperty("--gy", (r.serveur.y - p.y).toFixed(2));
    }
    // Ce que React doit connaître du DOM du serveur : le calque (cible du portail), les absents, les mesures.
    const declarer = () => {
      setAbsents(manquants);
      setCalque(c);
      setGeo(mesurer());
    };
    declarer();
    demelerNoms();
    z.dataset["zoom"] = "1.000";
    z.dataset["zoomEtat"] = "repos";
    return () => {
      cancelAnimationFrame(anim.current);
      clearTimeout(minuteurIndice.current);
      clearTimeout(minuteurSortants.current);
      ecrire(VUE_ENSEMBLE);
      sortir();
      c.style.willChange = "";
      z.removeAttribute("data-glisse");
      delete z.dataset["zoom"];
      delete z.dataset["zoomEtat"];
      for (const r of table.values()) {
        for (const v of ["--gx", "--gy", "--ox", "--oy"]) r.el.style.removeProperty(v);
      }
      c.querySelectorAll("[data-nom-masque]").forEach((el) =>
        el.removeAttribute("data-nom-masque"),
      );
    };
    // Le calque et ses points sont ceux du serveur : ils ne changent pas pendant la vie de l'îlot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redimensionnement : mêmes bornes, mêmes mesures ; une carte zoomée reste dans ses bornes.
  useEffect(() => {
    const z = zone();
    if (!z || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const g = mesurer();
      setGeo(g);
      if (!estVueEnsemble(vue.current)) poser(bornerVue(vue.current, g));
      else demelerNoms();
    });
    ro.observe(z);
    return () => ro.disconnect();
  }, [zone, mesurer, poser, demelerNoms]);

  // ───────── Groupes et noms de villes : calculés pour la vue visée, donc une fois par palier. ─────────
  const zoome = !estVueEnsemble(cible);
  const echelle = pxParUnite(geo) * cible.z;
  const regroupement = useMemo<Regroupement | null>(
    () => (zoome ? regrouper(points, echelle, absents) : null),
    [zoome, points, echelle, absents],
  );

  // Les points du serveur rejoignent leur groupe (centre du groupe + place dans la couronne), ou se fondent
  // dans leur pastille. Les quatre variables sont animées par la feuille (fondu + déplacement).
  useLayoutEffect(() => {
    if (!regroupement || !enMode.current) return;
    const z = zone();
    if (z?.hasAttribute("data-retour")) return;
    const parCle = new Map(regroupement.groupes.map((g) => [g.cle, g] as const));
    for (const [id, r] of repos.current) {
      const p = parId.get(id);
      const place = regroupement.places.get(id);
      const g = place ? parCle.get(place.groupe) : undefined;
      if (!p || !place || !g) continue;
      r.el.style.setProperty("--gx", (g.x - p.x).toFixed(2));
      r.el.style.setProperty("--gy", (g.y - p.y).toFixed(2));
      r.el.style.setProperty("--ox", `${place.dx}px`);
      r.el.style.setProperty("--oy", `${place.dy}px`);
      if (place.visible) r.el.removeAttribute("data-fondu");
      else r.el.setAttribute("data-fondu", "");
    }
  }, [regroupement, parId, zone]);

  // Transitions entre deux regroupements. Un groupe qui disparaît est gardé le temps d'un fondu, en glissant vers
  // le groupe qui le remplace ; un groupe qui apparaît part du groupe qui contenait son premier membre.
  useLayoutEffect(() => {
    const avant = precedent.current;
    precedent.current = regroupement;
    if (!avant) return;
    const e = pxParUnite(geoRef.current) * cibleRef.current.z;
    const maintenant = new Set((regroupement?.groupes ?? []).map(cleDe));
    const anciens = new Set(avant.groupes.map(cleDe));
    const partis: Sortant[] = avant.groupes
      .filter((g) => g.forme !== "point" && !maintenant.has(cleDe(g)))
      .map((g) => {
        const suivant = regroupement?.groupes.find((n) => n.ids.includes(g.ids[0]!));
        return {
          cle: `s:${cleDe(g)}`,
          groupe: g,
          dex: suivant ? (suivant.x - g.x) * e : 0,
          dey: suivant ? (suivant.y - g.y) * e : 0,
        };
      });
    const arrives = new Map<string, { dex: number; dey: number }>();
    for (const g of regroupement?.groupes ?? []) {
      if (g.forme === "point" || anciens.has(cleDe(g))) continue;
      const source = avant.groupes.find((a) => a.ids.includes(g.ids[0]!));
      if (source) arrives.set(cleDe(g), { dex: (source.x - g.x) * e, dey: (source.y - g.y) * e });
    }
    const declarer = () => {
      setOrigines(arrives);
      setSortants(partis);
    };
    declarer();
    clearTimeout(minuteurSortants.current);
    if (partis.length > 0) minuteurSortants.current = setTimeout(() => setSortants([]), 260);
  }, [regroupement]);

  const noms = useMemo(() => {
    if (!zoome || !regroupement || !calque) return [];
    const grandes = new Map(
      (etiquettes ?? [])
        .filter((e) => e.genre === "grande")
        .map((e) => [sansAccent(e.nom), e] as const),
    );
    const siege = (etiquettes ?? []).filter((e) => e.genre === "siege");
    const deGroupes: EtiquetteVille[] = regroupement.groupes
      .filter((g) => g.lieu)
      .map((g) => ({
        id: `g:${g.cle}`,
        nom: g.lieu,
        x: g.x,
        y: g.y,
        genre: grandes.has(sansAccent(g.lieu)) ? ("grande" as const) : ("ville" as const),
        avecPoint: true,
        poids: g.ids.length * 1e8 + (grandes.get(sansAccent(g.lieu))?.poids ?? 0),
      }));
    const dejaNommees = new Set(deGroupes.map((e) => sansAccent(e.nom)));
    const autres = (etiquettes ?? []).filter(
      (e) => e.genre !== "siege" && !dejaNommees.has(sansAccent(e.nom)),
    );
    // Une personne dans la ville du siège : un seul nom, celui du siège.
    const sansSiege = deGroupes.filter(
      (e) =>
        !siege.some(
          (v) =>
            sansAccent(v.nom).includes(sansAccent(e.nom)) && Math.hypot(v.x - e.x, v.y - e.y) < 12,
        ),
    );
    const obstacles: Obstacle[] = [
      ...regroupement.groupes.map((g) => ({ x: g.x, y: g.y, rayon: emprise(g.ids.length) })),
      ...siege.map((s) => ({ x: s.x, y: s.y, rayon: 18 })),
      ...autres.filter((e) => !e.avecPoint).map((e) => ({ x: e.x, y: e.y, rayon: 6 })),
    ];
    // Zone lisible, dans le repère « pixels du calque zoomé » : toute la zone, moins la colonne de texte.
    const ox = geo.x0 + cible.tx;
    const oy = geo.y0 + cible.ty;
    const dedans = {
      x: entours.colonne - ox + 4,
      y: -oy + 4,
      l: Math.max(0, geo.L - entours.colonne - 8),
      h: Math.max(0, geo.H - 8),
    };
    const interdits = entours.commandes
      ? [{ ...entours.commandes, x: entours.commandes.x - ox, y: entours.commandes.y - oy }]
      : [];
    return placerEtiquettes(
      etiquettesDuNiveau([...siege, ...sansSiege, ...autres], niveauDe(cible.z)),
      obstacles,
      echelle,
      (nom) => largeurNom(nom, entours.police),
      geo.L > 0 ? dedans : undefined,
      interdits,
    );
  }, [zoome, regroupement, calque, etiquettes, geo, entours, cible, echelle]);

  // Petites fiches (survol d'un point) : quand la vue est posée, chaque point sait où il est dans la zone.
  useEffect(() => {
    const z = zone();
    if (!z || !regroupement || !enMode.current || z.dataset["zoomEtat"] !== "repos") return;
    const parCle = new Map(regroupement.groupes.map((g) => [g.cle, g] as const));
    for (const [id, r] of repos.current) {
      const place = regroupement.places.get(id);
      const g = place ? parCle.get(place.groupe) : undefined;
      if (!place || !g) continue;
      const e = versEcran(g.x, g.y, cible, geo);
      const x = e.x + place.dx;
      const y = e.y + place.dy;
      r.el.style.setProperty("--fx", `${x.toFixed(1)}px`);
      r.el.style.setProperty("--fl", `${geo.L}px`);
      if (/\b(up|dn)\b/.test(r.classe)) {
        r.el.classList.toggle("up", y > geo.H * 0.55);
        r.el.classList.toggle("dn", y <= geo.H * 0.55);
      }
    }
  }, [regroupement, cible, geo, zone]);

  // ───────── Gestes ─────────
  useEffect(() => {
    const z = zone();
    if (!z) return;
    const ancreDe = (clientX: number, clientY: number) => {
      const r = z.getBoundingClientRect();
      const g = geoRef.current;
      return { x: clientX - r.left - g.x0, y: clientY - r.top - g.y0 };
    };
    const estInteractif = (cibleEvt: EventTarget | null) =>
      cibleEvt instanceof Element && cibleEvt.closest(INTERACTIF) !== null;
    const palier = (sens: 1 | -1, ancre: { x: number; y: number }) => {
      const base = cibleRef.current.z;
      const suivant = sens > 0 ? palierSuivant(base) : palierPrecedent(base);
      if (Math.abs(suivant - base) < 0.001) return;
      aller(zoomerAutour(vue.current, suivant, ancre));
    };

    // Molette : la page défile, sauf avec Ctrl ou ⌘ (le pincement du pavé tactile arrive aussi avec Ctrl).
    let dernierCran = 0;
    let finContinu: ReturnType<typeof setTimeout> | undefined;
    let brute: Vue | null = null;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        montrerIndice(surMac() ? "⌘ + molette pour zoomer" : "Ctrl + molette pour zoomer");
        return;
      }
      e.preventDefault();
      const ancre = ancreDe(e.clientX, e.clientY);
      const cran = e.deltaMode !== 0 || (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50);
      if (cran) {
        const t = performance.now();
        if (t - dernierCran < 160) return;
        dernierCran = t;
        palier(e.deltaY < 0 ? 1 : -1, ancre);
        return;
      }
      const depart = brute ?? vue.current;
      brute = zoomerAutour(depart, depart.z * Math.exp(-e.deltaY / 100), ancre);
      suivre(brute);
      clearTimeout(finContinu);
      finContinu = setTimeout(() => {
        brute = null;
        aller(vue.current);
      }, 140);
    };

    // Souris et stylet : glisser la carte zoomée (main ouverte, main fermée), avec une inertie légère.
    let glisse: { id: number; x: number; y: number; brute: Vue; parcouru: number } | null = null;
    let traces: { t: number; x: number; y: number }[] = [];
    let aGlisse = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      if (estInteractif(e.target) || estVueEnsemble(vue.current)) return;
      cancelAnimationFrame(anim.current);
      glisse = { id: e.pointerId, x: e.clientX, y: e.clientY, brute: vue.current, parcouru: 0 };
      traces = [{ t: performance.now(), x: e.clientX, y: e.clientY }];
      aGlisse = false;
      try {
        z.setPointerCapture?.(e.pointerId);
      } catch {
        // Pointeur déjà relâché : sans capture, le glissement fonctionne quand même dans la zone.
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!glisse || e.pointerId !== glisse.id) return;
      const dx = e.clientX - glisse.x;
      const dy = e.clientY - glisse.y;
      glisse.x = e.clientX;
      glisse.y = e.clientY;
      glisse.parcouru += Math.abs(dx) + Math.abs(dy);
      if (glisse.parcouru < 4) return;
      aGlisse = true;
      z.setAttribute("data-glisse", "");
      glisse.brute = deplacer(glisse.brute, dx, dy);
      suivre(glisse.brute);
      const t = performance.now();
      traces.push({ t, x: e.clientX, y: e.clientY });
      traces = traces.filter((p) => t - p.t < 100);
    };
    const onUp = (e: PointerEvent) => {
      if (!glisse || e.pointerId !== glisse.id) return;
      glisse = null;
      z.removeAttribute("data-glisse");
      if (!aGlisse) return;
      const g = geoRef.current;
      const premier = traces[0];
      const dernier = traces[traces.length - 1];
      const dt = premier && dernier ? dernier.t - premier.t : 0;
      let vitesse =
        premier && dernier && dt > 16
          ? { x: (dernier.x - premier.x) / dt, y: (dernier.y - premier.y) / dt }
          : null;
      const dansLesBornes = bornerVue(vue.current, g);
      const sorti =
        Math.abs(dansLesBornes.tx - vue.current.tx) > 1 ||
        Math.abs(dansLesBornes.ty - vue.current.ty) > 1;
      if (sorti || !vitesse || Math.hypot(vitesse.x, vitesse.y) < 0.25 || reduit()) {
        aller(vue.current, sorti ? 200 : 0);
        return;
      }
      let avant = performance.now();
      const pas = (t: number) => {
        const d = Math.min(48, t - avant);
        avant = t;
        vitesse = vitesse ? ralentir(vitesse, d) : null;
        if (!vitesse) {
          poser(bornerVue(vue.current, g));
          return;
        }
        const voulue = deplacer(vue.current, vitesse.x * d, vitesse.y * d);
        const bornee = bornerVue(voulue, g);
        ecrire(bornee);
        if (Math.abs(bornee.tx - voulue.tx) > 0.5 && Math.abs(bornee.ty - voulue.ty) > 0.5) {
          poser(bornee);
          return;
        }
        anim.current = requestAnimationFrame(pas);
      };
      anim.current = requestAnimationFrame(pas);
    };
    // Un glissement n'ouvre pas la fiche sous le curseur.
    const onClic = (e: MouseEvent) => {
      if (!aGlisse) return;
      aGlisse = false;
      e.preventDefault();
      e.stopPropagation();
    };

    // Double-clic : palier suivant, sur le point visé.
    let dernierDoubleToucher = 0;
    const onDouble = (e: MouseEvent) => {
      if (estInteractif(e.target) || performance.now() - dernierDoubleToucher < 600) return;
      e.preventDefault();
      palier(1, ancreDe(e.clientX, e.clientY));
    };

    // Tactile : un doigt laisse défiler la page ; deux doigts déplacent et pincent ; double-toucher : palier suivant.
    let pince: { d: number; mx: number; my: number; depart: Vue; brute: Vue } | null = null;
    let toucher: { t: number; x: number; y: number; bouge: boolean } | null = null;
    let dernierToucher = { t: 0, x: 0, y: 0 };
    const deuxDoigts = (e: TouchEvent) => {
      const a = e.touches[0]!;
      const b = e.touches[1]!;
      return {
        d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        mx: (a.clientX + b.clientX) / 2,
        my: (a.clientY + b.clientY) / 2,
      };
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        cancelAnimationFrame(anim.current);
        toucher = null;
        pince = { ...deuxDoigts(e), depart: vue.current, brute: vue.current };
      } else if (e.touches.length === 1) {
        const t = e.touches[0]!;
        toucher = { t: performance.now(), x: t.clientX, y: t.clientY, bouge: false };
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (pince && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const m = deuxDoigts(e);
        if (pince.d <= 0 || m.d <= 0) return;
        const zoomee = zoomerAutour(
          pince.depart,
          pince.depart.z * (m.d / pince.d),
          ancreDe(pince.mx, pince.my),
        );
        pince.brute = deplacer(zoomee, m.mx - pince.mx, m.my - pince.my);
        suivre(pince.brute);
        return;
      }
      if (toucher && e.touches.length === 1) {
        const t = e.touches[0]!;
        if (Math.hypot(t.clientX - toucher.x, t.clientY - toucher.y) > 10) {
          if (!toucher.bouge && !estVueEnsemble(vue.current))
            montrerIndice("Deux doigts pour déplacer la carte");
          toucher.bouge = true;
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (pince && e.touches.length < 2) {
        pince = null;
        aller(vue.current);
        return;
      }
      if (!toucher || e.touches.length > 0) return;
      const fin = toucher;
      toucher = null;
      const t = performance.now();
      if (fin.bouge || t - fin.t > 300 || estInteractif(e.target)) return;
      const proche =
        t - dernierToucher.t < 320 &&
        Math.hypot(fin.x - dernierToucher.x, fin.y - dernierToucher.y) < 32;
      if (proche) {
        if (e.cancelable) e.preventDefault();
        dernierDoubleToucher = t;
        dernierToucher = { t: 0, x: 0, y: 0 };
        palier(1, ancreDe(fin.x, fin.y));
      } else dernierToucher = { t, x: fin.x, y: fin.y };
    };
    const onTouchCancel = () => {
      toucher = null;
      if (pince) {
        pince = null;
        aller(vue.current);
      }
    };

    // Clavier (le focus est dans la carte : un bouton, un point) : + − 0 et les flèches.
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof Element && e.target.closest("input, select, textarea")) return;
      const g = geoRef.current;
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        palier(1, centreDe(g));
        return;
      }
      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        palier(-1, centreDe(g));
        return;
      }
      if (e.key === "0") {
        e.preventDefault();
        aller(VUE_ENSEMBLE);
        return;
      }
      if (estVueEnsemble(cibleRef.current)) return; // vue d'ensemble : la page garde les flèches
      const pas = Math.max(48, Math.min(g.l || 240, g.L || 240) / 4);
      const sens: Record<string, [number, number]> = {
        ArrowLeft: [pas, 0],
        ArrowRight: [-pas, 0],
        ArrowUp: [0, pas],
        ArrowDown: [0, -pas],
      };
      const d = sens[e.key];
      if (!d) return; // Tab et le reste : rien n'est capté.
      e.preventDefault();
      aller(deplacer(cibleRef.current, d[0], d[1]), 160);
    };

    z.addEventListener("wheel", onWheel, { passive: false });
    z.addEventListener("pointerdown", onDown);
    z.addEventListener("pointermove", onMove);
    z.addEventListener("pointerup", onUp);
    z.addEventListener("pointercancel", onUp);
    z.addEventListener("click", onClic, true);
    z.addEventListener("dblclick", onDouble);
    z.addEventListener("touchstart", onTouchStart, { passive: false });
    z.addEventListener("touchmove", onTouchMove, { passive: false });
    z.addEventListener("touchend", onTouchEnd, { passive: false });
    z.addEventListener("touchcancel", onTouchCancel);
    z.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(finContinu);
      z.removeEventListener("wheel", onWheel);
      z.removeEventListener("pointerdown", onDown);
      z.removeEventListener("pointermove", onMove);
      z.removeEventListener("pointerup", onUp);
      z.removeEventListener("pointercancel", onUp);
      z.removeEventListener("click", onClic, true);
      z.removeEventListener("dblclick", onDouble);
      z.removeEventListener("touchstart", onTouchStart);
      z.removeEventListener("touchmove", onTouchMove);
      z.removeEventListener("touchend", onTouchEnd);
      z.removeEventListener("touchcancel", onTouchCancel);
      z.removeEventListener("keydown", onKey);
    };
  }, [zone, aller, suivre, poser, ecrire, montrerIndice]);

  // ───────── Rendu : commandes, voile, et dans le calque les groupes et les noms. ─────────
  const auMax = cible.z >= ZOOM_MAX - 0.001;
  const boutonPalier = (sens: 1 | -1) => {
    const base = cibleRef.current.z;
    const suivant = sens > 0 ? palierSuivant(base) : palierPrecedent(base);
    aller(zoomerAutour(vue.current, suivant, centreDe(geoRef.current)));
  };
  const ouvrirListe = (ancre: string) => {
    const el = document.getElementById(ancre);
    const volet = el?.closest("details") ?? (el instanceof HTMLDetailsElement ? el : null);
    if (volet) volet.open = true;
  };
  const pct = (x: number, y: number) => ({
    left: `${((x / REPERE.l) * 100).toFixed(3)}%`,
    top: `${((y / REPERE.h) * 100).toFixed(3)}%`,
  });

  const rendreGroupe = (g: Groupe, sortant?: Sortant) => {
    const n = g.ids.length;
    const depl = sortant ?? origines.get(cleDe(g)) ?? { dex: 0, dey: 0 };
    const style = {
      ["--dex" as string]: `${depl.dex.toFixed(1)}px`,
      ["--dey" as string]: `${depl.dey.toFixed(1)}px`,
    };
    const classeSortie = sortant ? " cfu-sortant" : "";
    if (g.forme === "couronne") {
      return (
        <span key={sortant?.cle ?? cleDe(g)} className="cfu-ancre" style={pct(g.x, g.y)}>
          <span
            className={`cfu-disque${classeSortie}`}
            aria-hidden="true"
            data-couronne={n}
            style={{ ...style, ["--d" as string]: `${2 * (g.rayon + 18)}px` }}
          >
            <b>{n}</b>
          </span>
        </span>
      );
    }
    if (g.forme !== "pastille") return null;
    const membres = g.ids.map((i) => parId.get(i)).filter((p): p is PointZoom => Boolean(p));
    const visee = g.ancre ?? ancreListes;
    const lien = pastilleEstLien(g, cible.z) || pastilleSansPoint(g);
    return (
      <span key={sortant?.cle ?? cleDe(g)} className="cfu-ancre" style={pct(g.x, g.y)}>
        {lien && visee ? (
          <a
            href={`#${visee}`}
            className={`cfu-pastille${classeSortie}`}
            data-pastille={n}
            aria-label={`${libellePastille(n, g.lieu)} : voir la liste`}
            style={style}
            tabIndex={sortant ? -1 : undefined}
            onClick={() => ouvrirListe(visee)}
          >
            {n}
          </a>
        ) : (
          <button
            type="button"
            className={`cfu-pastille${classeSortie}`}
            data-pastille={n}
            aria-label={libellePastille(n, g.lieu)}
            style={style}
            tabIndex={sortant ? -1 : undefined}
            onClick={() => aller(cadrer(membres, geoRef.current))}
          >
            {n}
          </button>
        )}
      </span>
    );
  };

  return (
    <div ref={racine} data-zoom-carte="" style={{ display: "contents" }}>
      <div className="cfu-voile" data-visible={indice ? "" : undefined} aria-hidden="true">
        <span>{indice ?? ""}</span>
      </div>
      <div className="cfu-cmd" role="group" aria-label="Zoom de la carte">
        <span className="cfu-niv" aria-hidden="true" data-niveau-zoom="">
          {libelleZoom(cible.z)}
        </span>
        <button
          type="button"
          className="cfu-btn"
          aria-label="Zoomer"
          data-bulle="Zoomer"
          disabled={auMax}
          onClick={() => boutonPalier(1)}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className="cfu-btn"
          aria-label="Dézoomer"
          data-bulle="Dézoomer"
          disabled={!zoome}
          onClick={() => boutonPalier(-1)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className="cfu-btn"
          aria-label="Recentrer"
          data-bulle="Recentrer"
          disabled={!zoome}
          onClick={() => aller(VUE_ENSEMBLE)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="6.5" />
            <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
            <path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4" />
          </svg>
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {zoome ? `Zoom ${libelleZoom(cible.z)}` : "Vue d'ensemble"}
      </p>
      {calque && zoome
        ? createPortal(
            <div className="cfu-plan" data-plan-zoom="">
              {(regroupement?.groupes ?? []).map((g) => rendreGroupe(g))}
              {sortants.map((s) => rendreGroupe(s.groupe, s))}
              {noms.map((e) => (
                <span key={e.id} className="cfu-ancre" style={pct(e.x, e.y)} aria-hidden="true">
                  {e.genre === "grande" && !e.avecPoint ? (
                    <span className="cfu-repere-ville" />
                  ) : null}
                  <span
                    className="cfu-nom"
                    data-nom-ville={e.nom}
                    data-cote={e.cote}
                    data-genre={e.genre}
                    style={{ ["--e" as string]: `${e.ecart}px` }}
                  >
                    {e.nom}
                  </span>
                </span>
              ))}
            </div>,
            calque,
          )
        : null}
    </div>
  );
}
