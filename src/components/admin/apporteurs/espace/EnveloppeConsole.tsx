// Enveloppes de la vue console quand l'espace n'ouvre PAS son cadre (menu) : page neutre,
// dossier restreint, espace fermé. Composants SERVEUR, texte seulement : ni lien, ni formulaire.

import { EcranInvalideTexte } from "./textes-console";

export function EnveloppeConsole({
  titre,
  children,
}: {
  titre: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div data-enveloppe-console="" className="mx-auto w-full max-w-2xl p-4">
      <h1 className="font-serif text-[24px] leading-tight font-medium">{titre}</h1>
      <div className="mt-3">{children}</div>
    </div>
  );
}

/** Le lien de l'apporteur mène à une page neutre : ce que l'équipe voit à la place. */
export function EspaceFerme({ prenom }: { prenom: string }): React.JSX.Element {
  return (
    <EnveloppeConsole titre={EcranInvalideTexte.titreFerme}>
      <p className="text-[17px]">{EcranInvalideTexte.ligneFerme(prenom)}</p>
    </EnveloppeConsole>
  );
}
