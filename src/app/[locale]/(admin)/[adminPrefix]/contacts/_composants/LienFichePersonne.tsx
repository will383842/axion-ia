// « Fiche de la personne » : le lien d'une fiche (appel, candidature) vers TOUTES les traces de la
// même personne. Même empreinte et même adresse que `SubmissionDetailContent` (messages et
// candidats apporteurs). Composant serveur : l'empreinte ne se calcule jamais dans le navigateur.
//
// Pas de contrôle de rôle ici : `contacts/personne/[empreinte]` s'ouvre à toute session de la
// console, et les fiches qui posent ce lien exigent déjà une session.

import { hashEmailForLookup } from "@/lib/security/email-hash";

export function LienFichePersonne({
  adminPrefix,
  email,
}: {
  adminPrefix: string;
  email: string | null | undefined;
}): React.ReactElement | null {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return null;
  return (
    <a
      href={`/fr/${adminPrefix}/contacts/personne/${empreinte}`}
      className="admin-button-secondary"
    >
      Fiche de la personne
    </a>
  );
}
