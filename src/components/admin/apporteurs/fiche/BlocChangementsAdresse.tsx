// « Changements d'adresse » de la fiche apporteur (console, lot 4 du plan changement d'e-mail 2026-12-12).
// Composant SERVEUR, lecture seule : date, auteur, ancienne et nouvelle adresse MASQUÉES (n***@domaine, comme
// le reste de la console), état. Aucune adresse en clair n'arrive ici. Le bouton qui change l'adresse
// (« Corriger les coordonnées ») reste à part, réservé au super administrateur.

import { AdminBadge } from "@/components/admin/ui";
import {
  dateDuChangement,
  dateLisible,
} from "@/features/apporteurs-reseau/changement-email-regles";
import {
  libelleAuteurChangementAdresse,
  libelleStatutChangementAdresse,
} from "@/features/apporteurs-reseau/changements-adresse-libelles";
import type { ChangementsAdresseConsole } from "@/features/apporteurs-reseau/changements-adresse-console";

const heure = (d: Date): string =>
  d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

export function BlocChangementsAdresse({ donnees }: { donnees: ChangementsAdresseConsole }) {
  const { lignes, enAttente, panne } = donnees;
  return (
    <section aria-label="Changements d'adresse" className="mt-[var(--space-admin-3)]">
      <h3 className="mb-[var(--space-admin-2)] font-semibold">Changements d&apos;adresse</h3>
      {panne ? (
        <p role="alert" className="admin-alert admin-alert-error">
          L&apos;historique des changements d&apos;adresse n&apos;a pas pu être lu pour le moment.
        </p>
      ) : null}
      {enAttente ? (
        <p role="status" className="admin-alert admin-alert-warning">
          Demande en attente : lien envoyé pour {enAttente.nouveauMasque}, valable jusqu&apos;au{" "}
          {dateLisible(enAttente.echeance)} à {heure(enAttente.echeance)}. L&apos;adresse de la
          fiche ne change qu&apos;à la confirmation.
        </p>
      ) : null}
      {!panne && lignes.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun changement d&apos;adresse e-mail.
        </p>
      ) : null}
      {lignes.length > 0 ? (
        <ul className="flex flex-col gap-[var(--space-admin-2)]">
          {lignes.map((l) => (
            <li
              key={l.id}
              className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]"
            >
              <span>
                <strong>{dateLisible(dateDuChangement(l) ?? l.demandeeAt)}</strong>
                {" — "}
                {l.ancienMasque} → {l.nouveauMasque}
              </span>
              <span className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <AdminBadge>
                  {l.origine === "console" &&
                  l.statut === "confirmee" &&
                  l.ancienMasque === l.nouveauMasque
                    ? "Adresse vérifiée par appel"
                    : libelleStatutChangementAdresse(l.statut)}
                </AdminBadge>
                {l.aVerifier ? (
                  <AdminBadge>
                    Contesté, accès coupé : à vérifier. Pour réactiver, utiliser « Adresse vérifiée
                    par appel » dans la correction de coordonnées.
                  </AdminBadge>
                ) : null}
                {l.opposeeAt ? (
                  <span className="text-[color:var(--color-admin-fg-muted)]">
                    Contesté le {dateLisible(l.opposeeAt)}
                  </span>
                ) : null}
                <span className="text-[color:var(--color-admin-fg-muted)]">
                  {libelleAuteurChangementAdresse(l.origine, l.nomAdmin)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
