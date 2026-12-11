// Une carte de la liste des challenges : titre, période, montant, état, apporteurs concernés, et
// un bouton principal. Composant serveur, aucune action : le bouton ouvre la fiche et ses aperçus.

import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui";
import { LIBELLE_ETAT_CARTE, type EtatCarte } from "@/features/apporteurs-reseau/challenge-apercu";

const TON: Record<EtatCarte, "neutral" | "warning" | "success" | "info" | "outline"> = {
  brouillon: "neutral",
  en_attente: "warning",
  a_venir: "info",
  en_cours: "success",
  passe: "outline",
  archive: "outline",
};

export function CarteChallenge(p: {
  href: string;
  titre: string;
  periode: string;
  montant: string;
  etat: EtatCarte;
  /** null = non compté (challenge terminé ou archivé, ou nombre illisible). */
  nbApporteurs: number | null;
}): React.JSX.Element {
  return (
    <li className="flex flex-col gap-[var(--space-admin-2)] rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
        <h3 className="text-lg font-semibold">{p.titre}</h3>
        <AdminBadge tone={TON[p.etat]} plein forme="rond">
          {LIBELLE_ETAT_CARTE[p.etat]}
        </AdminBadge>
      </div>
      <p className="text-2xl font-bold">{p.montant}</p>
      <p>{p.periode}</p>
      {p.nbApporteurs !== null ? (
        <p>
          {p.nbApporteurs} apporteur{p.nbApporteurs > 1 ? "s" : ""} concerné
          {p.nbApporteurs > 1 ? "s" : ""}
        </p>
      ) : null}
      <div>
        <Link href={p.href} className="admin-button">
          {p.etat === "brouillon" || p.etat === "en_attente" ? "Voir et valider" : "Voir l'aperçu"}
        </Link>
      </div>
    </li>
  );
}
