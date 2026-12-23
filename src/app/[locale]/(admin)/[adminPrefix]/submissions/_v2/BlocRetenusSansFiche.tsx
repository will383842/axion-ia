// Bloc « Retenus sans fiche » de l'onglet « À envoyer » (PLAN-FICHE-MANQUANTE § 4, 2026-12-07).
//
// Un rendez-vous apporteur marqué « Retenu » dont AUCUNE fiche candidat n'existe n'apparaît pas dans la
// liste (qui ne lit que les fiches). Il est montré ici, avec le geste existant « Créer la fiche et préparer
// le contrat ». Après le rattrapage automatique, ce bloc est vide ou presque : c'est le filet visible.
// Composant serveur ; seul `CreerFicheEtContrat` est client (déjà dans le graphe de la fiche d'appel).

import Link from "next/link";

import { CreerFicheEtContrat } from "@/components/admin/contacts/CreerFicheEtContrat";
import type { RetenuSansFiche } from "@/features/commercial-application/retenus-sans-fiche";
import { formatDateFrShort } from "@/lib/format-date-fr";

export function BlocRetenusSansFiche({
  retenus,
  base,
  peutEnvoyer,
}: {
  readonly retenus: readonly RetenuSansFiche[];
  /** `/fr/<adminPrefix>` : sert au lien « Voir le rendez-vous ». */
  readonly base: string;
  readonly peutEnvoyer: boolean;
}): React.ReactElement | null {
  if (retenus.length === 0) return null;
  return (
    <section
      aria-labelledby="retenus-sans-fiche-titre"
      data-testid="retenus-sans-fiche"
      className="mb-[var(--space-admin-6)]"
    >
      <h2 id="retenus-sans-fiche-titre" className="mb-[var(--space-admin-2)] font-semibold">
        Retenus sans fiche ({retenus.length})
      </h2>
      <p className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-muted)]">
        Ces rendez-vous sont marqués « Retenu » mais n&apos;ont aucune fiche candidat : créez la
        fiche pour préparer le contrat.
      </p>
      <ul className="m-0 list-none p-0">
        {retenus.map((r) => (
          <li
            key={r.eventId}
            className="mb-[var(--space-admin-3)] flex flex-wrap items-center gap-[var(--space-admin-3)]"
          >
            <span className="font-medium">{r.nomAffiche ?? "Nom non renseigné"}</span>
            <span>Retenu le {formatDateFrShort(r.retenuLe)}</span>
            <span>Rendez-vous du {formatDateFrShort(r.debut)}</span>
            <Link href={`${base}/contacts/appels/${r.eventId}`}>Voir le rendez-vous</Link>
            <CreerFicheEtContrat
              calendlyEventId={r.eventId}
              creationPossible
              peutEnvoyer={peutEnvoyer}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
