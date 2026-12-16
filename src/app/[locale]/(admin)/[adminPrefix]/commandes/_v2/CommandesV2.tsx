"use client";
// use-client: recherche, filtre et bouton Copier (état local et presse-papiers du navigateur).

// Cartes des commandes : recherche, filtre par catégorie, bouton COPIER.
// Couleurs et rayons : jetons `--color-admin-*` / `--radius-admin-*` seulement.

import { useMemo, useState } from "react";
import { Check, Copy, Search } from "lucide-react";
import { NAV_ICONS } from "@/lib/admin-nav-icons";
import {
  CATEGORIES_COMMANDES,
  COMMANDES_CONSOLE,
  type CategorieCommande,
  type CommandeConsole,
} from "@/content/commandes-console";

const ETAPES: ReadonlyArray<string> = [
  "Ouvrez Claude Code",
  "Tapez la commande",
  "Donnez ce qu'on vous demande",
];

const FOCUS =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-admin-mocha)]";

function normaliser(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function BoutonCopier({ texte }: { texte: string }): React.ReactElement {
  const [copie, setCopie] = useState(false);
  async function copier(): Promise<void> {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie(true);
      window.setTimeout(() => setCopie(false), 2000);
    } catch {
      setCopie(false);
    }
  }
  return (
    <button
      type="button"
      onClick={() => void copier()}
      className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-accent)] px-4 text-[length:var(--text-admin-md)] font-semibold text-[color:var(--color-admin-accent-fg)] hover:bg-[color:var(--color-admin-accent-strong)] ${FOCUS}`}
    >
      {copie ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      <span aria-live="polite">{copie ? "Copié" : "Copier"}</span>
    </button>
  );
}

function Carte({ c }: { c: CommandeConsole }): React.ReactElement {
  const Icone = NAV_ICONS[c.icone];
  const bientot = c.etat === "bientôt";
  return (
    <li
      className={`flex flex-col gap-4 rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-card)] ${
        bientot ? "opacity-70" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-accent-track)] text-[color:var(--color-admin-accent-strong)]"
        >
          {Icone ? <Icone size={22} /> : null}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[length:var(--text-admin-lg)] font-bold text-[color:var(--color-admin-fg)]">
            {c.titre}
          </h3>
          <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]">
            {c.categorie}
          </p>
        </div>
        {bientot ? (
          <span className="shrink-0 rounded-full border border-[color:var(--color-admin-border-strong)] px-3 py-1 text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg-soft)]">
            Bientôt
          </span>
        ) : null}
      </div>

      <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg)]">
        {c.cequeCaFait}
      </p>

      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-mocha)] py-2 pr-2 pl-4">
        <code className="min-w-0 font-[family-name:var(--font-admin-mono)] text-[length:var(--text-admin-xl)] break-all text-[color:var(--color-admin-accent-fg)]">
          {c.nom}
        </code>
        {bientot ? null : <BoutonCopier texte={c.nom} />}
      </div>

      <details className="group">
        <summary
          className={`min-h-[44px] cursor-pointer rounded-[var(--radius-admin-sm)] py-2 text-[length:var(--text-admin-md)] font-semibold text-[color:var(--color-admin-accent-strong)] ${FOCUS}`}
        >
          Voir un exemple
        </summary>
        <div className="mt-2 flex flex-col gap-3 text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg)]">
          <p>
            <strong>Quand l&apos;utiliser : </strong>
            {c.quandLUtiliser}
          </p>
          <div>
            <p className="font-bold">Ce qu&apos;il faut donner :</p>
            <ul className="list-disc pl-5">
              {c.cequIlFautDonner.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface-hover)] py-2 pr-2 pl-3">
            <code className="min-w-0 font-[family-name:var(--font-admin-mono)] text-[length:var(--text-admin-md)] break-words">
              {c.exemple}
            </code>
            {bientot ? null : <BoutonCopier texte={c.exemple} />}
          </div>
        </div>
      </details>
    </li>
  );
}

export function CommandesV2(): React.ReactElement {
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState<CategorieCommande | "Toutes">("Toutes");

  const visibles = useMemo(() => {
    const q = normaliser(recherche.trim());
    return COMMANDES_CONSOLE.filter((c) => {
      if (categorie !== "Toutes" && c.categorie !== categorie) return false;
      if (!q) return true;
      return normaliser(`${c.nom} ${c.titre} ${c.cequeCaFait}`).includes(q);
    });
  }, [recherche, categorie]);

  const filtres: ReadonlyArray<CategorieCommande | "Toutes"> = ["Toutes", ...CATEGORIES_COMMANDES];

  return (
    <div className="flex flex-col gap-[var(--space-admin-7)]">
      <section
        aria-labelledby="titre-comment"
        className="rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface-hover)] p-[var(--space-admin-card)]"
      >
        <h2
          id="titre-comment"
          className="mb-4 text-[length:var(--text-admin-xl)] font-bold text-[color:var(--color-admin-fg)]"
        >
          Comment ça{" "}
          <em className="font-[family-name:Fraunces,Georgia,serif] text-[color:var(--color-admin-accent-strong)]">
            marche
          </em>
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {ETAPES.map((e, i) => (
            <li key={e} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-admin-accent)] text-[length:var(--text-admin-lg)] font-bold text-[color:var(--color-admin-accent-fg)]"
              >
                {i + 1}
              </span>
              <span className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg)]">
                {e}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block flex-1">
          <span className="sr-only">Chercher une commande</span>
          <Search
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[color:var(--color-admin-fg-soft)]"
          />
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Chercher une commande"
            className={`min-h-[44px] w-full rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border-strong)] bg-[color:var(--color-admin-surface)] pr-3 pl-10 text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg)] ${FOCUS}`}
          />
        </label>
        <div role="group" aria-label="Filtrer par catégorie" className="flex flex-wrap gap-2">
          {filtres.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={categorie === f}
              onClick={() => setCategorie(f)}
              className={`min-h-[44px] rounded-full border px-4 text-[length:var(--text-admin-md)] font-semibold ${FOCUS} ${
                categorie === f
                  ? "border-[color:var(--color-admin-accent)] bg-[color:var(--color-admin-accent)] text-[color:var(--color-admin-accent-fg)]"
                  : "border-[color:var(--color-admin-border-strong)] bg-[color:var(--color-admin-surface)] text-[color:var(--color-admin-fg)] hover:bg-[color:var(--color-admin-surface-hover)]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {visibles.length === 0 ? (
        <p
          role="status"
          className="rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] p-6 text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg)]"
        >
          Aucune commande ne correspond. Essayez un autre mot, ou choisissez « Toutes ».
        </p>
      ) : (
        CATEGORIES_COMMANDES.filter((cat) => visibles.some((c) => c.categorie === cat)).map(
          (cat) => (
            <section key={cat} aria-labelledby={`cat-${cat}`}>
              <h2
                id={`cat-${cat}`}
                className="mb-3 text-[length:var(--text-admin-xl)] font-bold text-[color:var(--color-admin-fg)]"
              >
                {cat}
              </h2>
              <ul className="grid gap-4 lg:grid-cols-2">
                {visibles
                  .filter((c) => c.categorie === cat)
                  .map((c) => (
                    <Carte key={c.nom} c={c} />
                  ))}
              </ul>
            </section>
          ),
        )
      )}
    </div>
  );
}
