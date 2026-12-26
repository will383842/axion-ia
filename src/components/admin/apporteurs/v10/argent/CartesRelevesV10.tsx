/**
 * Console V10 — Argent : les repères de la dernière période close, en cartes (lecture seule).
 * Mêmes chiffres que `CartesReleves` ; l'état (préparé ou non) est dit en mots.
 */
import { eur } from "@/components/admin/apporteurs/releves/format";
import { notesCartes } from "@/components/admin/apporteurs/releves/libelles";
import type { CartesStatistiques } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";

/** Même définition que dans l'espace : le relevé compte la somme réellement virée, avoirs imputés. */
export const DEFINITION_VIRE = "Total des virements, TVA comprise, avoirs déduits.";

function Carte({
  libelle,
  valeur,
  definition,
  note,
}: {
  libelle: string;
  valeur: string | number;
  definition?: string;
  note: string;
}): React.ReactElement {
  return (
    <div className="flex flex-col gap-1 rounded-[var(--radius-admin-xl)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-4 shadow-[var(--shadow-admin-1)]">
      <span className="text-[length:var(--text-admin-md)] font-medium text-[color:var(--color-admin-fg-soft)]">
        {libelle}
      </span>
      <span className="text-[length:var(--text-admin-2xl)] font-semibold tracking-[-0.02em]">
        {valeur}
      </span>
      <span className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
        {note}
      </span>
      {definition ? (
        <span className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]">
          {definition}
        </span>
      ) : null}
    </div>
  );
}

export function CartesRelevesV10({ cartes }: { cartes: CartesStatistiques }): React.ReactElement {
  const notes = notesCartes(cartes);
  const ou = (c: number | null): string => (c === null ? "—" : eur(c));
  return (
    <div
      data-cartes-releves-v10
      className="grid gap-[var(--space-admin-3)] sm:grid-cols-2 lg:grid-cols-5"
    >
      <Carte libelle="Apporteurs signés" valeur={cartes.apporteursSignes} note={notes.signes} />
      <Carte libelle="Facturé HT" valeur={eur(cartes.facturesHtCents)} note={notes.factures} />
      <Carte
        libelle="Viré TTC"
        valeur={ou(cartes.viresTtcCents)}
        definition={DEFINITION_VIRE}
        note={notes.vires}
      />
      <Carte libelle="En attente HT" valeur={ou(cartes.enAttenteHtCents)} note={notes.enAttente} />
      <Carte
        libelle="Cumul de l'année HT"
        valeur={ou(cartes.cumulAnneeHtCents)}
        note={notes.cumul}
      />
    </div>
  );
}
