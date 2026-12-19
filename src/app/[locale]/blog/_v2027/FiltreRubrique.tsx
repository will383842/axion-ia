"use client"; // use-client: filtre local de la liste rendue par le serveur (état de saisie)

import { useRef, useState } from "react";

function PictoLoupe() {
  return (
    <svg
      className="bl-ico"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

const sansAccent = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/**
 * Filtre par mot et tri (« Récents », « A → Z ») de la grille d'une rubrique (maquette).
 * Agit sur la grille rendue par le serveur (`#grille-rubrique`, items `data-t` et `data-d`) : sans JavaScript,
 * tous les articles restent visibles et la recherche part vers la page de recherche du site.
 */
export function FiltreRubrique({ grilleId }: { grilleId: string }) {
  const [q, setQ] = useState("");
  const [tri, setTri] = useState<"recent" | "alpha">("recent");
  const [n, setN] = useState<number | null>(null);
  const ref = useRef<HTMLFormElement>(null);

  const appliquer = (qq: string, tt: "recent" | "alpha") => {
    const g = document.getElementById(grilleId);
    if (!g) return;
    const items = Array.from(g.children) as HTMLElement[];
    const mot = sansAccent(qq.trim());
    let k = 0;
    for (const li of items) {
      const ok = !mot || sansAccent(li.textContent ?? "").includes(mot);
      li.hidden = !ok;
      if (ok) k++;
    }
    setN(mot ? k : null);
    items
      .slice()
      .sort((a, b) =>
        tt === "alpha"
          ? (a.dataset.t ?? "").localeCompare(b.dataset.t ?? "", "fr")
          : (b.dataset.d ?? "").localeCompare(a.dataset.d ?? ""),
      )
      .forEach((li) => g.appendChild(li));
  };

  return (
    <div className="bl-top">
      <form
        ref={ref}
        className="bl-rech bl-rech--filtre"
        role="search"
        action="/fr/recherche"
        method="get"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="bl-sr" htmlFor="bl-filtre">
          Filtrer les articles de la rubrique
        </label>
        <PictoLoupe />
        <input
          id="bl-filtre"
          name="q"
          type="search"
          placeholder="Filtrer par mot"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            appliquer(e.target.value, tri);
          }}
        />
        <output aria-live="polite" className="bl-n">
          {n === null
            ? ""
            : n === 0
              ? "Aucun article trouvé."
              : `${n} article${n > 1 ? "s" : ""} trouvé${n > 1 ? "s" : ""}`}
        </output>
      </form>
      <div className="bl-tri" role="group" aria-label="Trier">
        <button
          type="button"
          aria-pressed={tri === "recent"}
          onClick={() => {
            setTri("recent");
            appliquer(q, "recent");
          }}
        >
          Récents
        </button>
        <button
          type="button"
          aria-pressed={tri === "alpha"}
          onClick={() => {
            setTri("alpha");
            appliquer(q, "alpha");
          }}
        >
          A → Z
        </button>
      </div>
    </div>
  );
}
