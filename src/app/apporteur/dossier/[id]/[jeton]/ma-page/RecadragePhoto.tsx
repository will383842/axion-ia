"use client";
// use-client: glisser, zoomer et valider le cadrage de la photo dans le navigateur

// Recadrage à la main de la photo de « Ma page web » : un cadre 4:5 au masque d'arche de la page publique
// (PortraitCollaborateur), un aperçu rond (carte de France), glisser / zoom / flèches. Aucun import hors React.

import { useEffect, useRef, useState } from "react";

import type { Cadre } from "./reduire-photo";

export const TEXTES_RECADRAGE = {
  consigne: "Déplacez la photo pour bien cadrer votre visage",
  cadre: "Cadre de la photo : glissez ou utilisez les flèches du clavier",
  zoom: "Zoom",
  plus: "Agrandir",
  moins: "Réduire",
  rond: "Sur la carte de France",
  valider: "Valider ce cadrage",
  petite: "Cette photo est petite : elle risque d'être floue.",
};

const ZOOM_MAX = 3;
const PAS = 0.02;

/** Plus grand cadre 4:5 contenu dans l'image, en fractions. */
export function cadreMax(largeur: number, hauteur: number): { l: number; h: number } {
  const l = Math.min(1, (4 * hauteur) / (5 * largeur));
  return { l, h: (l * largeur * 5) / (4 * hauteur) };
}

function borner(v: number, max: number) {
  return Math.min(Math.max(v, 0), Math.max(max, 0));
}

/** Cadre de départ : centré, haut à 4 % de la hauteur, hauteur maximale ; centré sur le visage s'il est connu. */
export function cadreParDefaut(
  largeur: number,
  hauteur: number,
  visage?: { cx: number; cy: number } | null,
  zoom = 1,
): Cadre {
  const m = cadreMax(largeur, hauteur);
  const l = m.l / zoom;
  const h = m.h / zoom;
  if (visage)
    return { x: borner(visage.cx - l / 2, 1 - l), y: borner(visage.cy - h * 0.35, 1 - h), l, h };
  return { x: borner((1 - l) / 2, 1 - l), y: borner(0.04, 1 - h), l, h };
}

/** Phrase annoncée aux lecteurs d'écran après chaque déplacement ou zoom. */
export function libelleCadrage(cadre: Cadre, zoom: number): string {
  const cx = Math.round((cadre.x + cadre.l / 2) * 100);
  const cy = Math.round((cadre.y + cadre.h / 2) * 100);
  return `Zoom ${Math.round(zoom * 100)} %. Centre du cadre à ${cx} % depuis la gauche et ${cy} % depuis le haut de la photo.`;
}

export function RecadragePhoto({
  src,
  largeur,
  hauteur,
  onValider,
  textes = TEXTES_RECADRAGE,
}: {
  src: string;
  largeur: number;
  hauteur: number;
  onValider: (cadre: Cadre) => void;
  textes?: typeof TEXTES_RECADRAGE;
}) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState(() => {
    const c = cadreParDefaut(largeur, hauteur);
    return { x: c.x, y: c.y };
  });
  // L'apporteuse a déjà bougé ou zoomé : une détection de visage tardive ne doit plus rien écraser.
  const touche = useRef(false);
  const [bouge, setBouge] = useState(false);
  const cadreRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const prise = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const max = cadreMax(largeur, hauteur);
  const l = max.l / zoom;
  const h = max.h / zoom;
  const cadre: Cadre = { x: borner(pos.x, 1 - l), y: borner(pos.y, 1 - h), l, h };
  const petite = l * largeur < 400;

  // Amélioration progressive : le détecteur de visages du navigateur, s'il existe.
  useEffect(() => {
    const Detecteur = (
      window as unknown as {
        FaceDetector?: new (o: object) => {
          detect: (i: HTMLImageElement) => Promise<{ boundingBox: DOMRectReadOnly }[]>;
        };
      }
    ).FaceDetector;
    const img = imgRef.current;
    if (!Detecteur || !img) return;
    let vivant = true;
    const lancer = () => {
      new Detecteur({ fastMode: true, maxDetectedFaces: 1 })
        .detect(img)
        .then((v) => {
          const b = v[0]?.boundingBox;
          if (!vivant || touche.current || !b || !img.naturalWidth) return;
          const c = cadreParDefaut(largeur, hauteur, {
            cx: (b.x + b.width / 2) / img.naturalWidth,
            cy: (b.y + b.height / 2) / img.naturalHeight,
          });
          setPos({ x: c.x, y: c.y });
        })
        .catch(() => undefined);
    };
    if (img.complete) lancer();
    else img.addEventListener("load", lancer, { once: true });
    return () => {
      vivant = false;
    };
  }, [largeur, hauteur]);

  function deplacer(dx: number, dy: number) {
    touche.current = true;
    setBouge(true);
    setPos({ x: borner(cadre.x + dx, 1 - l), y: borner(cadre.y + dy, 1 - h) });
  }
  function changerZoom(z: number) {
    touche.current = true;
    setBouge(true);
    const nz = Math.min(ZOOM_MAX, Math.max(1, z));
    const n = { l: max.l / nz, h: max.h / nz };
    setPos({
      x: borner(cadre.x + l / 2 - n.l / 2, 1 - n.l),
      y: borner(cadre.y + h / 2 - n.h / 2, 1 - n.h),
    });
    setZoom(nz);
  }

  function auClavier(e: React.KeyboardEvent) {
    const gestes: Record<string, () => void> = {
      ArrowLeft: () => deplacer(-PAS * l, 0),
      ArrowRight: () => deplacer(PAS * l, 0),
      ArrowUp: () => deplacer(0, -PAS * h),
      ArrowDown: () => deplacer(0, PAS * h),
      "+": () => changerZoom(zoom + 0.1),
      "=": () => changerZoom(zoom + 0.1),
      "-": () => changerZoom(zoom - 0.1),
    };
    const geste = gestes[e.key];
    if (!geste) return;
    e.preventDefault();
    geste();
  }

  function auGlisser(e: React.PointerEvent<HTMLDivElement>) {
    const p = prise.current;
    const r = cadreRef.current?.getBoundingClientRect();
    if (!p || !r || !r.width || !r.height) return;
    touche.current = true;
    setBouge(true);
    setPos({
      x: borner(p.x - ((e.clientX - p.px) / r.width) * l, 1 - l),
      y: borner(p.y - ((e.clientY - p.py) / r.height) * h, 1 - h),
    });
  }

  const bouton =
    "border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-[22px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2";

  return (
    <div className="mt-4">
      <p className="text-[18px] font-semibold">{textes.consigne}</p>
      <div className="mt-3 flex flex-wrap items-end gap-6">
        <div
          ref={cadreRef}
          role="group"
          tabIndex={0}
          aria-label={textes.cadre}
          onKeyDown={auClavier}
          onPointerDown={(e) => {
            prise.current = { px: e.clientX, py: e.clientY, x: cadre.x, y: cadre.y };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={auGlisser}
          onPointerUp={() => (prise.current = null)}
          onPointerCancel={() => (prise.current = null)}
          className="border-border focus-visible:outline-terracotta relative aspect-[4/5] w-full max-w-[260px] cursor-grab touch-none overflow-hidden rounded-[999px_999px_2rem_2rem] border select-none focus-visible:outline-3 focus-visible:outline-offset-2"
          data-testid="cadre-photo"
          data-cadre={JSON.stringify(cadre)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
          <img
            ref={imgRef}
            src={src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{
              width: `${100 / l}%`,
              height: `${100 / h}%`,
              left: `${(-cadre.x / l) * 100}%`,
              top: `${(-cadre.y / h) * 100}%`,
            }}
          />
        </div>
        <div className="text-center" aria-hidden="true">
          <div className="border-border relative mx-auto h-20 w-20 overflow-hidden rounded-full border">
            {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
            <img
              src={src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: `${100 / l}%`,
                height: `${(hauteur * 100) / (l * largeur)}%`,
                left: `${(-cadre.x / l) * 100}%`,
                top: `${-((cadre.y * hauteur) / (l * largeur) + 0.125) * 100}%`,
              }}
            />
          </div>
          <p className="mt-1 text-[14px]" data-legende-carte="">
            {textes.rond}
          </p>
        </div>
      </div>
      <p role="status" aria-live="polite" className="sr-only" data-testid="annonce-cadre">
        {bouge ? libelleCadrage(cadre, zoom) : ""}
      </p>
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          className={bouton}
          aria-label={textes.moins}
          onClick={() => changerZoom(zoom - 0.25)}
        >
          −
        </button>
        <input
          type="range"
          min={1}
          max={ZOOM_MAX}
          step={0.05}
          value={zoom}
          aria-label={textes.zoom}
          onChange={(e) => changerZoom(Number(e.target.value))}
          className="accent-terracotta h-11 min-w-0 flex-1"
        />
        <button
          type="button"
          className={bouton}
          aria-label={textes.plus}
          onClick={() => changerZoom(zoom + 0.25)}
        >
          +
        </button>
      </div>
      {petite ? (
        <p role="status" className="text-error mt-2 text-[16px] font-semibold">
          {textes.petite}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => onValider(cadre)}
        className="bg-terracotta focus-visible:outline-terracotta text-paper mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-xl px-4 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2"
      >
        {textes.valider}
      </button>
    </div>
  );
}
