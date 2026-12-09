/**
 * Encart « Déduction Journée IA » de la fiche d'un devis (PR D5, CGV art. 47.7) : l'état, le montant,
 * le motif et la date limite. Lecture seule ; rien ne s'affiche quand aucune déduction n'existe.
 */
export interface LigneDeductionFiche {
  id: string;
  statut: string;
  montantRetenuCents: number;
  montantProposeCents: number;
  dateJournee: Date | null;
  dateLimite: Date | null;
  motif: string | null;
  conditionnelle: boolean;
  acquiseLe: Date | null;
  repriseMotif: string | null;
  journeeNumero: string;
}

const ETATS: Readonly<Record<string, string>> = {
  proposee: "Proposée",
  modifiee: "Proposée, montant ou conditions modifiés",
  retiree: "Retirée",
  acquise: "Acquise à la signature",
  remplacee: "Remplacée par une révision",
  reprise: "Reprise",
};

const eur = (c: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC" }).format(d) : "inconnue";

export function EncartDeductionJourneeIa({
  lignes,
  className,
}: {
  lignes: readonly LigneDeductionFiche[];
  className?: string;
}): React.ReactElement | null {
  // On montre la ligne vivante ; les lignes remplacées ne sont que de l'historique.
  const visibles = lignes.filter((l) => l.statut !== "remplacee");
  if (visibles.length === 0) return null;
  return (
    <section aria-labelledby="encart-deduction-titre" className={className}>
      <h2
        id="encart-deduction-titre"
        className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]"
      >
        Déduction Journée IA
      </h2>
      {visibles.map((l) => (
        <dl
          key={l.id}
          className="grid grid-cols-2 gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] text-[length:var(--text-admin-sm)] sm:grid-cols-4"
        >
          <div>
            <dt className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              État
            </dt>
            <dd>{ETATS[l.statut] ?? l.statut}</dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Montant déduit
            </dt>
            <dd className="tabular-nums">
              {l.conditionnelle && l.statut !== "acquise" ? "jusqu'à " : ""}
              {eur(l.montantRetenuCents)} HT
              {l.montantRetenuCents !== l.montantProposeCents
                ? ` (proposé : ${eur(l.montantProposeCents)})`
                : ""}
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Journée
            </dt>
            <dd>
              {l.journeeNumero}, le {jour(l.dateJournee)}
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Signature au plus tard le
            </dt>
            <dd>{l.dateLimite ? jour(l.dateLimite) : "aucune date imposée"}</dd>
          </div>
          {l.conditionnelle && l.statut !== "acquise" ? (
            <p className="col-span-2 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)] sm:col-span-4">
              Devis à formules : le seuil s&apos;apprécie à la signature, sur la formule choisie.
            </p>
          ) : null}
          {l.motif ? (
            <p className="col-span-2 sm:col-span-4">
              <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                Motif :{" "}
              </span>
              {l.motif}
            </p>
          ) : null}
          {l.statut === "reprise" ? (
            <p className="col-span-2 sm:col-span-4">
              Reprise : {l.repriseMotif ?? "motif non précisé"}.
            </p>
          ) : null}
        </dl>
      ))}
    </section>
  );
}
