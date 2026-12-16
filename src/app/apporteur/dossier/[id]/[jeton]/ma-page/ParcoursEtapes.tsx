"use client";
// use-client: « + Ajouter une étape » (les étapes restent dans le formulaire, seulement masquées).

import { useState, type ReactNode } from "react";

/** Affiche les `visibles` premières étapes ; les autres restent dans le formulaire, masquées, avec leur valeur. */
export function ParcoursEtapes({
  blocs,
  visibles,
  ajouter,
}: {
  blocs: ReactNode[];
  visibles: number;
  ajouter: string;
}) {
  const [n, setN] = useState(Math.min(Math.max(visibles, 1), blocs.length));
  return (
    <div className="grid gap-5">
      {blocs.map((b, i) => (
        <div
          key={i}
          hidden={i >= n}
          className="bg-paper border-border grid gap-5 rounded-2xl border p-4"
        >
          {b}
        </div>
      ))}
      {n < blocs.length ? (
        <button
          type="button"
          onClick={() => setN(n + 1)}
          className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-dashed px-6 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {ajouter}
        </button>
      ) : null}
    </div>
  );
}
