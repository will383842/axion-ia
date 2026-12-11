/**
 * Console V10 — tuiles « À traiter » de la liste des apporteurs (écran C-04).
 * Composant SERVEUR, zéro JavaScript. Les valeurs sont celles des anciennes cartes (mêmes
 * lectures, mêmes liens) ; l'état se dit en MOT à côté de l'icône, jamais par la couleur seule.
 */
import Link from "next/link";

export interface TuileATraiter {
  cle: string;
  libelle: string;
  valeur: string | number;
  /** L'état en mot (« À examiner », « En préparation »…). */
  mot: string;
  href: string;
  /** Tuile qui réclame une action : icône d'attention et bordure d'accent. */
  attention?: boolean;
}

const TRACES: Record<string, string> = {
  actifs: "M20 6 9 17l-5-5",
  a_verifier:
    "M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0",
  en_cours: "M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20",
  commissions: "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
};

export function TuilesATraiter({
  tuiles,
}: {
  tuiles: ReadonlyArray<TuileATraiter>;
}): React.ReactElement {
  return (
    <ul className="grid grid-cols-1 gap-[var(--space-admin-3)] min-[480px]:grid-cols-2 lg:grid-cols-4">
      {tuiles.map((t) => (
        <li key={t.cle}>
          <Link
            href={t.href}
            className={`flex min-h-[44px] flex-col gap-1 rounded-[var(--radius-admin-xl)] border bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] shadow-[var(--shadow-admin-1)] hover:shadow-[var(--shadow-admin-2)] focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none ${t.attention ? "border-[color:var(--color-admin-accent)]" : "border-[color:var(--color-admin-border)]"}`}
          >
            <span className="flex items-center gap-2 text-[length:var(--text-admin-md)] font-medium text-[color:var(--color-admin-fg-soft)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={TRACES[t.cle] ?? TRACES.actifs} />
              </svg>
              {t.libelle}
            </span>
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{t.valeur}</span>
            <span className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
              {t.mot}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
