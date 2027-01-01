// Recherche et pages précédente / suivante, communes à Mots-clés et Connaissances (GET seul).

export const PAR_PAGE = 50;

/** Numéro de page lu dans l'adresse : 1 si absent ou invalide. */
export function lirePage(brut: string | undefined): number {
  const n = Number(brut);
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}

export function lireRecherche(brut: string | undefined): string {
  return (brut ?? "").trim().slice(0, 100);
}

export function Recherche({ action, q, libelle }: { action: string; q: string; libelle: string }) {
  return (
    <form method="get" action={action} role="search" className="cc-rech">
      <label htmlFor="cc-rech-q" className="cc-sr">
        {libelle}
      </label>
      <input id="cc-rech-q" name="q" type="search" defaultValue={q} placeholder={libelle} />
      <button type="submit" className="cc-btn cc-btn-s cc-sm">
        Chercher
      </button>
    </form>
  );
}

export function Pages({
  page,
  total,
  lien,
}: {
  page: number;
  total: number;
  lien: (page: number) => string;
}) {
  const derniere = Math.max(1, Math.ceil(total / PAR_PAGE));
  if (derniere === 1) return null;
  return (
    <nav className="cc-rech-pages" aria-label="Pages">
      {page > 1 ? (
        <a className="cc-btn cc-btn-s cc-sm" href={lien(Math.min(page - 1, derniere))}>
          ← Précédent
        </a>
      ) : null}
      <span className="cc-info">
        Page {page} sur {derniere}
      </span>
      {page < derniere ? (
        <a className="cc-btn cc-btn-s cc-sm" href={lien(page + 1)}>
          Suivant →
        </a>
      ) : null}
    </nav>
  );
}
