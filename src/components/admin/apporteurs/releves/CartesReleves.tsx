// Cartes de la page « Relevés » : repères de la dernière période close (lecture seule).
import { AdminStatCard } from "@/components/admin/ui";
import type { CartesStatistiques } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { eur } from "./format";
import { notesCartes } from "./libelles";

export function CartesReleves({ cartes }: { cartes: CartesStatistiques }) {
  const notes = notesCartes(cartes);
  return (
    <div className="grid gap-[var(--space-admin-3)] sm:grid-cols-2 lg:grid-cols-5">
      <AdminStatCard
        label="Apporteurs signés"
        value={cartes.apporteursSignes}
        meta={notes.signes}
      />
      <AdminStatCard label="Facturé HT" value={eur(cartes.facturesHtCents)} meta={notes.factures} />
      <AdminStatCard
        label="Viré TTC"
        value={cartes.viresTtcCents === null ? "—" : eur(cartes.viresTtcCents)}
        meta={notes.vires}
      />
      <AdminStatCard
        label="En attente HT"
        value={cartes.enAttenteHtCents === null ? "—" : eur(cartes.enAttenteHtCents)}
        meta={notes.enAttente}
      />
      <AdminStatCard
        label="Cumul de l'année HT"
        value={cartes.cumulAnneeHtCents === null ? "—" : eur(cartes.cumulAnneeHtCents)}
        meta={notes.cumul}
      />
    </div>
  );
}
