"use client";
// use-client: compteur de secteurs, et questions qui n'apparaissent qu'une fois un secteur coché.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Enveloppe les cases (puces) et les questions des secteurs. Rien n'est démonté : une question sans secteur coché
 * est seulement masquée (`hidden`), et garde sa valeur. Le titre de chaque question prend le nom du secteur coché
 * au même rang (dans l'ordre de la liste), comme le fait le serveur à l'ouverture.
 */
export function ChampsSecteurs({
  compteur,
  sansNom,
  choix,
  suite,
}: {
  /** Ex. « {n} sur 5 choisis (de 2 à 5) ». */
  compteur: string;
  sansNom: string;
  /** Le titre et les puces. */
  choix: ReactNode;
  /** « Autre », puis les questions d'un secteur. */
  suite: ReactNode;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);

  const maj = useCallback(() => {
    const r = racine.current;
    if (!r) return;
    const coches = Array.from(
      r.querySelectorAll<HTMLInputElement>('input[name="q_secteurs_choix"]'),
    )
      .filter((i) => i.checked)
      .map((i) => i.value);
    setN(coches.length);
    const autre = r.querySelector<HTMLInputElement>('[name="q_secteur_autre"]')?.value.trim() ?? "";
    for (const rang of [1, 2, 3]) {
      const nom = coches[rang - 1];
      const bloc = r.querySelector<HTMLElement>(`[data-phrase-secteur="${rang}"]`);
      const lib = r.querySelector<HTMLElement>(`[data-nom-secteur="${rang}"]`);
      if (bloc) bloc.hidden = !nom;
      if (lib && nom) lib.textContent = nom === "Autre" ? autre || sansNom : nom;
    }
    const blocAutre = r.querySelector<HTMLElement>("[data-secteur-autre]");
    if (blocAutre) blocAutre.hidden = !coches.includes("Autre");
  }, [sansNom]);

  useEffect(maj, [maj]);

  return (
    <div ref={racine} onInput={maj} onChange={maj} className="grid gap-5">
      {choix}
      <p
        aria-live="polite"
        className={`text-[18px] font-bold ${n >= 2 && n <= 5 ? "text-sage" : "text-fg-soft"}`}
      >
        {compteur.replace("{n}", String(n))}
      </p>
      {suite}
    </div>
  );
}
