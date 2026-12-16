// Ligne « Dernière connexion » de l'en-tête de la fiche (plan 2026-12-04, lot 10). SERVEUR.
// L'appelant a déjà contrôlé `peutVoirConnexionsApporteur`. Les ouvertures automatiques ne comptent pas.

import type { ResumeConnexions } from "@/features/apporteurs-reseau/journal-connexions-lecture";

import { TEXTES, dateLongue, libelleAppareil } from "./textes-connexions";

export function DerniereConnexion({
  resume,
}: {
  resume: ResumeConnexions;
}): React.JSX.Element | null {
  if (resume.indisponible) return null;
  if (!resume.derniere) return <span>{TEXTES.jamais(resume.debutSuivi)}</span>;
  const appareil = libelleAppareil({
    appareil: resume.derniere.appareil,
    systeme: null,
    navigateur: null,
  });
  return (
    <span>
      {TEXTES.derniere} : {dateLongue(resume.derniere.debutAt)}
      {resume.derniere.appareil ? `, sur ${appareil.toLowerCase()}` : ""}
    </span>
  );
}
