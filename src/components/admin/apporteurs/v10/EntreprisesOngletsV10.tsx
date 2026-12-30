/**
 * Console V10 — en-tête des Entreprises présentées (écran C-05). Composant SERVEUR, zéro JavaScript.
 *
 * Les pages sœurs (File d'attente, Annulations, Registre) sont des onglets de la BarreSection,
 * posée par le layout aux mêmes adresses : l'en-tête n'a donc plus ni lien de retour ni bouton
 * pour elles. Reste l'action « Rattraper une déclaration » (même adresse, même droit d'écriture).
 * Le tiroir « Répondre » réemploie `ReponsePresentation` tel quel.
 */
import { AdminButton } from "@/components/admin/ui";

import { ReponsePresentation } from "../entreprises/ReponsePresentation";

export function EnteteEntreprisesV10({
  base,
  onglet,
  rattrapage,
  peutEcrire,
}: {
  /** `/fr/<adminPrefix>/apporteurs/entreprises` */
  base: string;
  onglet: string;
  rattrapage: boolean;
  peutEcrire: boolean;
}): React.ReactElement {
  return (
    <header className="flex flex-wrap items-start justify-between gap-[var(--space-admin-3)]">
      <div>
        <h1 className="text-2xl font-semibold">Entreprises présentées</h1>
        <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
          Répondre vite à chaque présentation ; la file et les annulations sont à côté.
        </p>
      </div>
      {peutEcrire ? (
        rattrapage ? (
          <AdminButton variant="secondary" href={`${base}?onglet=${onglet}`}>
            Fermer le rattrapage
          </AdminButton>
        ) : (
          <AdminButton href={`${base}?onglet=${onglet}&rattrapage=1`}>
            Rattraper une déclaration
          </AdminButton>
        )
      ) : null}
    </header>
  );
}

export function TiroirRepondreV10({
  id,
  nomFamilleSuggere,
  entreprise,
  opposee = false,
}: {
  id: string;
  nomFamilleSuggere: string;
  entreprise?: string | undefined;
  opposee?: boolean;
}): React.ReactElement {
  return (
    <details className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)]">
      <summary className="flex min-h-[44px] cursor-pointer items-center px-4 font-medium">
        Répondre
      </summary>
      <div className="px-4 pb-4">
        <ReponsePresentation
          id={id}
          nomFamilleSuggere={nomFamilleSuggere}
          entreprise={entreprise}
          opposee={opposee}
        />
      </div>
    </details>
  );
}
