// Fiche apporteur — bloc « Rendez-vous Calendly » : l'échange apporteur est-il rattaché ?
import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import type {
  RendezVousCalendlyDeLaFiche,
  RendezVousDeLaFiche,
  StatutRendezVousFiche,
} from "@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche";

const LIBELLE_STATUT: Record<StatutRendezVousFiche, string> = {
  a_venir: "À venir",
  passe: "Passé",
  annule: "Annulé",
};

const dateHeureParis = (d: Date | null): string =>
  d
    ? `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`
    : "Date inconnue";

function Liste({ rdv, hrefBase }: { rdv: RendezVousDeLaFiche[]; hrefBase: string }) {
  return (
    <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
      {rdv.map((r) => (
        <li key={r.id} className="flex flex-wrap items-baseline gap-x-[var(--space-admin-3)]">
          <span>{dateHeureParis(r.debut)}</span>
          <span>{LIBELLE_STATUT[r.statut]}</span>
          <span className="text-[color:var(--color-admin-fg-muted)]">{r.typeNom}</span>
          <Link href={`${hrefBase}/${r.id}`} className="underline">
            Voir le rendez-vous
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BlocRendezVousCalendly({
  lecture,
  hrefBase,
}: {
  lecture: RendezVousCalendlyDeLaFiche;
  /** `/fr/<préfixe>/contacts/appels` */
  hrefBase: string;
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Rendez-vous Calendly</h2>
      {lecture.etat === "sans_dossier" ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Fiche sans dossier : rattachement impossible.
        </p>
      ) : lecture.etat === "lecture_impossible" ? (
        <p role="alert" className="text-[color:var(--color-admin-warning)]">
          Lecture impossible : réessayez dans un instant.
        </p>
      ) : lecture.etat === "rattaches" ? (
        <>
          <p className="mb-[var(--space-admin-2)] font-medium">Rattaché ✔</p>
          <Liste rdv={lecture.rendezVous} hrefBase={hrefBase} />
        </>
      ) : (
        <>
          <p className="mb-[var(--space-admin-2)] text-[color:var(--color-admin-fg-muted)]">
            Aucun rendez-vous rattaché.
          </p>
          {lecture.nonRattaches.length > 0 ? (
            <div
              role="status"
              className="rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-warning-soft)] p-[var(--space-admin-2)] text-[color:var(--color-admin-warning-fg)]"
            >
              <p className="mb-[var(--space-admin-1)] font-medium">
                Rendez-vous trouvé mais non rattaché
              </p>
              <Liste rdv={lecture.nonRattaches} hrefBase={hrefBase} />
            </div>
          ) : null}
        </>
      )}
    </AdminCard>
  );
}
