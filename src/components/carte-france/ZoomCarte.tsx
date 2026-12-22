"use client";
// use-client: zoom, molette, pincement et clavier de la carte (état React et écouteurs du navigateur).
/**
 * Îlot de zoom de la carte de France : boutons + / − / vue d'ensemble, molette, pincement, déplacement à la main,
 * pastilles de regroupement. Chargé à la demande par `ChargeurZoom` (jamais dans le premier chargement).
 *
 * Zoom par `viewBox` du SVG du cadre ; les points HTML du serveur (`.pt[data-point]`) sont repositionnés en pour
 * cent de la vue, et ceux d'un groupe sont masqués au profit d'une pastille. Aucune bibliothèque, aucune requête.
 * Démontage : tout est remis comme le serveur l'a rendu.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import {
  VUE_ENSEMBLE,
  ZOOM_MAX,
  ZOOM_MIN,
  bornerVue,
  deplacer,
  enPourCent,
  libellePastille,
  pastilleEstLien,
  regrouper,
  viewBoxDe,
  visible,
  vueSurGroupe,
  zoomerPar,
  type PointZoom,
  type Vue,
} from "./zoom-logique";

const BOUTON =
  "pointer-events-auto grid h-11 w-11 place-items-center rounded-full border-2 border-[var(--color-mocha-fg)] bg-[var(--color-ink)] text-xl leading-none font-extrabold text-[var(--color-paper)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--color-pep-safran)] disabled:opacity-40";

const reduit = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function ZoomCarte({
  points,
  ancreListes,
}: {
  points: ReadonlyArray<PointZoom>;
  /** Ancre de la section qui contient les listes : repli d'une pastille de plusieurs villes. */
  ancreListes?: string | undefined;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const [vue, setVue] = useState<Vue>(VUE_ENSEMBLE);
  const [largeur, setLargeur] = useState(0);
  const vueRef = useRef(vue);
  useEffect(() => {
    vueRef.current = vue;
  }, [vue]);
  const touche = useRef(false);
  const anim = useRef(0);
  const parId = useMemo(() => new Map(points.map((p) => [p.id, p] as const)), [points]);

  const cadre = useCallback((): HTMLElement | null => racine.current?.parentElement ?? null, []);

  // Aller vers une vue : immédiat si l'animation est réduite, sinon court fondu (200 ms).
  const aller = useCallback((cible: Vue) => {
    cancelAnimationFrame(anim.current);
    const fin = bornerVue(cible);
    if (reduit()) {
      setVue(fin);
      return;
    }
    const debut = vueRef.current;
    const t0 = performance.now();
    const pas = (t: number) => {
      const k = Math.min(1, (t - t0) / 200);
      const e = 1 - (1 - k) * (1 - k);
      setVue({
        zoom: debut.zoom + (fin.zoom - debut.zoom) * e,
        cx: debut.cx + (fin.cx - debut.cx) * e,
        cy: debut.cy + (fin.cy - debut.cy) * e,
      });
      if (k < 1) anim.current = requestAnimationFrame(pas);
    };
    anim.current = requestAnimationFrame(pas);
  }, []);

  // Largeur du cadre en pixels (le regroupement se calcule à l'écran).
  useEffect(() => {
    const c = cadre();
    if (!c) return;
    const lire = () => setLargeur(c.clientWidth);
    lire();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(lire);
    ro.observe(c);
    return () => ro.disconnect();
  }, [cadre]);

  // Les personnes sans point dans le DOM serveur (ville au-delà de la couronne : seul un « +N » existe) ne peuvent
  // pas être « affichées » : elles sont rendues par un lien vers la liste de leur ville, jamais masquées.
  const [absents, setAbsents] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const c = cadre();
    if (!c) return;
    const lire = () =>
      setAbsents(
        new Set(
          points
            .filter((p) => !c.querySelector(`[data-point="${CSS.escape(p.id)}"]`))
            .map((p) => p.id),
        ),
      );
    lire();
  }, [points, cadre]);
  const presents = useMemo(() => points.filter((p) => !absents.has(p.id)), [points, absents]);
  const liensVilles = useMemo(() => {
    const parAncre = new Map<string, { p: PointZoom; n: number }>();
    for (const p of points) {
      if (!absents.has(p.id) || !p.ancre) continue;
      const e = parAncre.get(p.ancre);
      if (e) e.n += 1;
      else parAncre.set(p.ancre, { p, n: 1 });
    }
    return [...parAncre].map(([ancre, { p, n }]) => ({ ancre, p, n }));
  }, [points, absents]);

  const groupes = useMemo(
    () => regrouper(presents, vue.zoom, largeur),
    [presents, vue.zoom, largeur],
  );

  // Applique la vue : viewBox du dessin, position des points, masquage des groupes.
  useEffect(() => {
    const c = cadre();
    if (!c) return;
    const svg = c.querySelector<SVGSVGElement>(":scope > svg");
    svg?.setAttribute("viewBox", viewBoxDe(vue));
    c.style.touchAction = vue.zoom > ZOOM_MIN ? "none" : "pan-y";
    const vus = new Set<string>();
    for (const g of groupes) {
      if (g.ids.length === 1) vus.add(g.ids[0]!);
    }
    // Position d'un point isolé : celle (éventuellement écartée) du regroupement.
    for (const g of groupes) {
      if (g.ids.length !== 1) continue;
      const el = c.querySelector<HTMLElement>(`[data-point="${CSS.escape(g.ids[0]!)}"]`);
      if (!el) continue;
      const pc = enPourCent(g.x, g.y, vue);
      el.style.left = `${pc.left.toFixed(2)}%`;
      el.style.top = `${pc.top.toFixed(2)}%`;
      el.style.display = visible(pc) ? "" : "none";
    }
    for (const p of presents) {
      if (vus.has(p.id)) continue;
      const el = c.querySelector<HTMLElement>(`[data-point="${CSS.escape(p.id)}"]`);
      if (el) el.style.display = "none";
    }
    // Le siège reste visible et repéré ; les couronnes serveur cèdent la place aux pastilles.
    const siege = c.querySelector<HTMLElement>("[data-siege]");
    if (siege) {
      const x = Number(siege.dataset.x);
      const y = Number(siege.dataset.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const pc = enPourCent(x, y, vue);
        siege.style.left = `${pc.left.toFixed(2)}%`;
        siege.style.top = `${pc.top.toFixed(2)}%`;
        siege.style.display = visible(pc) ? "" : "none";
      }
    }
    // Les couronnes, « +N » et liens serveur cèdent la place aux points, pastilles et liens de ville ci-dessous.
    c.querySelectorAll<HTMLElement>(
      ".couronne, .bulle2, .pt[data-role='all']:not([data-siege])",
    ).forEach((e) => (e.style.display = "none"));
    // Les étiquettes de ville restent visibles à ×1 ; elles ne se masquent qu'une fois zoomé.
    const zoome = vue.zoom > ZOOM_MIN + 0.001;
    c.querySelectorAll<HTMLElement>(".lyl").forEach((e) => (e.style.display = zoome ? "none" : ""));
    // Les flèches remontent des boutons et liens de la carte jusqu'au cadre : il n'a pas besoin de focus propre.
  }, [vue, groupes, presents, cadre]);

  // Démontage : retour au rendu du serveur.
  useEffect(() => {
    const c = cadre();
    return () => {
      cancelAnimationFrame(anim.current);
      if (!c) return;
      c.style.touchAction = "";
      c.querySelector(":scope > svg")?.setAttribute(
        "viewBox",
        `0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`,
      );
      c.querySelectorAll<HTMLElement>(".pt, .couronne, .lyl, .bulle2").forEach(
        (e) => (e.style.display = ""),
      );
    };
  }, [cadre]);

  // Molette (Ctrl/⌘, ou après un appui sur la carte), pincement et déplacement.
  useEffect(() => {
    const c = cadre();
    if (!c) return;
    const fraction = (x: number, y: number) => {
      const r = c.getBoundingClientRect();
      return { fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
    };
    const relacher = () => {
      touche.current = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (vueRef.current.zoom <= ZOOM_MIN + 0.001) return;
      if ((e.target as Element).closest("input, select, textarea")) return;
      const pas = LARGEUR_CARTE / vueRef.current.zoom / 4;
      const sens: Record<string, [number, number]> = {
        ArrowLeft: [-pas, 0],
        ArrowRight: [pas, 0],
        ArrowUp: [0, -pas],
        ArrowDown: [0, pas],
      };
      const d = sens[e.key];
      if (!d) return; // Tab et le reste : rien n'est capté.
      e.preventDefault();
      setVue((v) => deplacer(v, d[0], d[1]));
    };
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || touche.current)) return;
      e.preventDefault();
      aller(zoomerPar(vueRef.current, Math.exp(-e.deltaY / 300), fraction(e.clientX, e.clientY)));
    };
    const doigts = new Map<number, { x: number; y: number }>();
    let distance = 0;
    let deplace = 0;
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest("button, a, label, input")) return;
      touche.current = true;
      try {
        c.setPointerCapture?.(e.pointerId);
      } catch {
        // Pointeur déjà relâché : sans capture, le glissement fonctionne quand même dans le cadre.
      }
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      deplace = 0;
      if (doigts.size === 2) {
        const [a, b] = [...doigts.values()];
        distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const avant = doigts.get(e.pointerId);
      if (!avant) return;
      const maintenant = { x: e.clientX, y: e.clientY };
      doigts.set(e.pointerId, maintenant);
      if (doigts.size === 2) {
        const [a, b] = [...doigts.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (distance > 0 && d > 0) {
          const milieu = fraction((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
          // Facteur figé ici : la mise à jour s'exécute plus tard, quand `distance` a déjà changé.
          const facteur = d / distance;
          setVue((v) => zoomerPar(v, facteur, milieu));
        }
        distance = d;
        deplace += 10;
      } else if (vueRef.current.zoom > ZOOM_MIN) {
        const r = c.getBoundingClientRect();
        const dx = maintenant.x - avant.x;
        const dy = maintenant.y - avant.y;
        deplace += Math.abs(dx) + Math.abs(dy);
        const u = LARGEUR_CARTE / vueRef.current.zoom / r.width;
        setVue((v) => deplacer(v, -dx * u, -dy * u));
      }
    };
    const onUp = (e: PointerEvent) => {
      // Le doigt levé sort de la table (reconstruite : le garde RGPD compte tout appel de suppression).
      const restants = [...doigts].filter(([id]) => id !== e.pointerId);
      doigts.clear();
      for (const [id, pos] of restants) doigts.set(id, pos);
      distance = 0;
    };
    // Un glissement n'ouvre pas la fiche sous le doigt.
    const onClic = (e: MouseEvent) => {
      if (deplace > 6) {
        e.preventDefault();
        e.stopPropagation();
        deplace = 0;
      }
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    c.addEventListener("pointerdown", onDown);
    c.addEventListener("pointermove", onMove);
    c.addEventListener("pointerup", onUp);
    c.addEventListener("pointercancel", onUp);
    c.addEventListener("lostpointercapture", onUp);
    c.addEventListener("pointerleave", relacher);
    c.addEventListener("blur", relacher, true);
    c.addEventListener("keydown", onKey);
    c.addEventListener("click", onClic, true);
    return () => {
      c.removeEventListener("wheel", onWheel);
      c.removeEventListener("pointerdown", onDown);
      c.removeEventListener("pointermove", onMove);
      c.removeEventListener("pointerup", onUp);
      c.removeEventListener("pointercancel", onUp);
      c.removeEventListener("lostpointercapture", onUp);
      c.removeEventListener("pointerleave", relacher);
      c.removeEventListener("blur", relacher, true);
      c.removeEventListener("keydown", onKey);
      c.removeEventListener("click", onClic, true);
    };
  }, [cadre, aller]);

  const zoomer = (f: number) => aller(zoomerPar(vueRef.current, f));
  const pastilles = groupes.filter((g) => g.ids.length > 1);

  return (
    <div ref={racine} className="pointer-events-none absolute inset-0 z-20" data-zoom-carte="">
      <div
        role="group"
        aria-label="Zoom de la carte"
        className="absolute top-2 right-2 flex flex-col gap-2"
      >
        <button
          type="button"
          className={BOUTON}
          aria-label="Zoomer"
          disabled={vue.zoom >= ZOOM_MAX - 0.001}
          onClick={() => zoomer(1.8)}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className={BOUTON}
          aria-label="Dézoomer"
          disabled={vue.zoom <= ZOOM_MIN + 0.001}
          onClick={() => zoomer(1 / 1.8)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className={BOUTON}
          aria-label="Vue d'ensemble"
          disabled={vue.zoom <= ZOOM_MIN + 0.001}
          onClick={() => aller(VUE_ENSEMBLE)}
        >
          <span aria-hidden="true">⤢</span>
        </button>
      </div>
      {pastilles.map((g) => {
        const pc = enPourCent(g.x, g.y, vue);
        if (!visible(pc)) return null;
        const membres = g.ids.map((i) => parId.get(i)).filter((p): p is PointZoom => Boolean(p));
        const classe =
          "pointer-events-auto absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--color-mocha-fg)] bg-[var(--color-ink)] text-base font-extrabold text-[var(--color-paper)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--color-pep-safran)]";
        const style = { left: `${pc.left.toFixed(2)}%`, top: `${pc.top.toFixed(2)}%` };
        // Plus de scission possible : la pastille mène à la liste de la ville.
        const villes = new Set(membres.map((m) => m.ancre ?? m.lieu));
        const cible = villes.size <= 1 ? g.ancre : ancreListes;
        if (cible && pastilleEstLien(membres, vue.zoom)) {
          return (
            <a
              key={g.cle}
              href={`#${cible}`}
              data-pastille={g.ids.length}
              aria-label={`${libellePastille(g.ids.length, g.lieu)} : voir la liste`}
              className={classe}
              style={style}
            >
              {g.ids.length}
            </a>
          );
        }
        return (
          <button
            key={g.cle}
            type="button"
            data-pastille={g.ids.length}
            aria-label={libellePastille(g.ids.length, g.lieu)}
            className="pointer-events-auto absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--color-mocha-fg)] bg-[var(--color-ink)] text-base font-extrabold text-[var(--color-paper)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--color-pep-safran)]"
            style={{ left: `${pc.left.toFixed(2)}%`, top: `${pc.top.toFixed(2)}%` }}
            onClick={() => aller(vueSurGroupe(membres))}
          >
            {g.ids.length}
          </button>
        );
      })}
      {liensVilles.map(({ ancre, p, n }) => {
        const pc = enPourCent(p.x, p.y, vue);
        if (!visible(pc)) return null;
        return (
          <a
            key={ancre}
            href={`#${ancre}`}
            data-pastille={n}
            aria-label={`${libellePastille(n, p.lieu)} : voir la liste`}
            className="pointer-events-auto absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--color-mocha-fg)] bg-[var(--color-ink)] text-base font-extrabold text-[var(--color-paper)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--color-pep-safran)]"
            style={{ left: `${pc.left.toFixed(2)}%`, top: `${pc.top.toFixed(2)}%` }}
          >
            {`+${n}`}
          </a>
        );
      })}
      <p className="sr-only" role="status" aria-live="polite">
        {vue.zoom <= ZOOM_MIN + 0.001 ? "Vue d'ensemble" : `Zoom ×${vue.zoom.toFixed(1)}`}
      </p>
    </div>
  );
}
