"use client";
// use-client: visionneuse plein écran (zoom molette / pincement, glisser, boutons) d'une pièce.

// Lot 39 : la console ouvre la pièce EN GRAND pour la vérifier (pièce d'identité, RIB, Kbis).
// Image : zoom à la molette, au pincement (deux doigts), aux boutons + / − ; glisser pour se
// déplacer ; « Ajuster » revient à la vue d'origine. PDF : lien « Ouvrir dans un nouvel onglet » (la route des pièces porte X-Frame-Options: DENY, pas d'iframe).
// Rien ne part ailleurs : l'image vient de la route de la console (administrateurs seulement).

import { useCallback, useEffect, useRef, useState } from "react";

const ZOOM_MIN = 1;
const ZOOM_MAX = 8;

export function estImageDepuisNom(nom: string): boolean {
  return /\.(jpe?g|png|webp)$/i.test(nom.trim());
}

function borne(v: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v));
}

export function VisionneusePiece({
  lien,
  nomFichier,
  libelle,
}: {
  lien: string;
  nomFichier: string;
  libelle: string;
}) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const [vue, setVue] = useState({ zoom: 1, x: 0, y: 0 });
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const distanceInitiale = useRef<{ d: number; zoom: number } | null>(null);
  const image = estImageDepuisNom(nomFichier);

  const ajuster = useCallback(() => setVue({ zoom: 1, x: 0, y: 0 }), []);
  const changerZoom = useCallback((facteur: number) => {
    setVue((v) => {
      const zoom = borne(v.zoom * facteur);
      return zoom === 1 ? { zoom, x: 0, y: 0 } : { ...v, zoom };
    });
  }, []);

  function ouvrir() {
    ajuster();
    setOuverte(true);
    dialogue.current?.showModal();
  }
  function fermer() {
    dialogue.current?.close();
  }

  // Molette : écouteur non passif (sinon la page défile derrière).
  useEffect(() => {
    const el = scene.current;
    if (!ouverte || !el) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      changerZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener("wheel", surMolette, { passive: false });
    return () => el.removeEventListener("wheel", surMolette);
  }, [ouverte, changerZoom]);

  function bas(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.current.size === 2) {
      const [a, b] = [...pointeurs.current.values()];
      distanceInitiale.current = {
        d: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
        zoom: vue.zoom,
      };
    }
  }
  function deplace(e: React.PointerEvent) {
    const avant = pointeurs.current.get(e.pointerId);
    if (!avant) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.current.size === 2 && distanceInitiale.current) {
      const [a, b] = [...pointeurs.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const base = distanceInitiale.current;
      const zoom = borne(base.zoom * (d / base.d));
      setVue((v) => (zoom === 1 ? { zoom, x: 0, y: 0 } : { ...v, zoom }));
    } else if (pointeurs.current.size === 1) {
      const dx = e.clientX - avant.x;
      const dy = e.clientY - avant.y;
      setVue((v) => (v.zoom > 1 ? { ...v, x: v.x + dx, y: v.y + dy } : v));
    }
  }
  function haut(e: React.PointerEvent) {
    pointeurs.current.delete(e.pointerId);
    if (pointeurs.current.size < 2) distanceInitiale.current = null;
  }

  return (
    <>
      <button type="button" className="admin-button-secondary" onClick={ouvrir}>
        Agrandir
      </button>
      <dialog
        ref={dialogue}
        aria-label={`${libelle} : ${nomFichier}`}
        onClose={() => setOuverte(false)}
        className="m-0 h-dvh max-h-none w-dvw max-w-none bg-black/90 p-0 text-white backdrop:bg-black"
      >
        {ouverte ? (
          <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center gap-2 p-3">
              <strong className="mr-auto truncate text-[16px]">{libelle}</strong>
              {image ? (
                <>
                  <button
                    type="button"
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-white/15 px-3 text-[20px] font-bold"
                    onClick={() => changerZoom(1 / 1.4)}
                    aria-label="Zoom arrière"
                  >
                    −
                  </button>
                  <span className="min-w-[3.5rem] text-center tabular-nums" aria-live="polite">
                    {Math.round(vue.zoom * 100)} %
                  </span>
                  <button
                    type="button"
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-white/15 px-3 text-[20px] font-bold"
                    onClick={() => changerZoom(1.4)}
                    aria-label="Zoom avant"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] rounded-lg bg-white/15 px-3 font-semibold"
                    onClick={ajuster}
                  >
                    Ajuster
                  </button>
                </>
              ) : null}
              <a
                className="inline-flex min-h-[44px] items-center rounded-lg bg-white/15 px-3 font-semibold"
                href={lien}
                target="_blank"
                rel="noopener noreferrer"
              >
                Nouvel onglet
              </a>
              <button
                type="button"
                className="min-h-[44px] rounded-lg bg-white px-4 font-bold text-black"
                onClick={fermer}
              >
                Fermer
              </button>
            </div>
            {image ? (
              <div
                ref={scene}
                role="application"
                tabIndex={0}
                aria-label="Image à zoomer : + et − pour zoomer, 0 pour ajuster"
                onKeyDown={(e) => {
                  if (e.key === "+" || e.key === "=") changerZoom(1.4);
                  else if (e.key === "-") changerZoom(1 / 1.4);
                  else if (e.key === "0") ajuster();
                }}
                className="flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden"
                onPointerDown={bas}
                onPointerMove={deplace}
                onPointerUp={haut}
                onPointerCancel={haut}
                onDoubleClick={() => (vue.zoom > 1 ? ajuster() : changerZoom(2.5))}
                style={{ cursor: vue.zoom > 1 ? "grab" : "zoom-in" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- pièce servie par la route console, jamais optimisée */}
                <img
                  src={lien}
                  alt={`${libelle} (${nomFichier})`}
                  draggable={false}
                  className="max-h-full max-w-full object-contain select-none"
                  style={{
                    transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.zoom})`,
                  }}
                />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                <p>Ce document s&apos;ouvre dans le lecteur de votre navigateur.</p>
                <a
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-white px-4 font-bold text-black"
                  href={lien}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ouvrir dans un nouvel onglet
                </a>
              </div>
            )}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
