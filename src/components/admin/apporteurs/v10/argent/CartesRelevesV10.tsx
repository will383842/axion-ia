/**
 * Console V10 — Argent : les repères de la dernière période close, en cartes (lecture seule).
 * Mêmes chiffres que `CartesReleves` ; l'état (préparé ou non) est dit en mots.
 */
import { eur, moisLisible } from "@/components/admin/apporteurs/releves/format";
import type { CartesStatistiques } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";

function Carte({
  libelle,
  valeur,
  note,
}: {
  libelle: string;
  valeur: string | number;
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
    </div>
  );
}

export function CartesRelevesV10({ cartes }: { cartes: CartesStatistiques }): React.ReactElement {
  const m = moisLisible(cartes.periode);
  const note = cartes.source !== "releves" ? `${m} : non préparé (calcul direct, indicatif)` : m;
  const ou = (c: number | null): string => (c === null ? "—" : eur(c));
  return (
    <div
      data-cartes-releves-v10
      className="grid gap-[var(--space-admin-3)] sm:grid-cols-2 lg:grid-cols-5"
    >
      <Carte
        libelle="Apporteurs signés"
        valeur={cartes.apporteursSignes}
        note={cartes.avecMouvement === null ? m : `${cartes.avecMouvement} avec mouvement en ${m}`}
      />
      <Carte libelle="Facturé HT" valeur={eur(cartes.facturesHtCents)} note={note} />
      <Carte libelle="Viré TTC" valeur={ou(cartes.viresTtcCents)} note={m} />
      <Carte libelle="En attente HT" valeur={ou(cartes.enAttenteHtCents)} note={m} />
      <Carte libelle="Cumul de l'année HT" valeur={ou(cartes.cumulAnneeHtCents)} note={m} />
    </div>
  );
}
