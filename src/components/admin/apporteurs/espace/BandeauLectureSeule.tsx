// Le bandeau « Vue administrateur — lecture seule » (plan ACCES-ESPACE-APPORTEUR, lot 2).
// Composant SERVEUR, toujours rendu en haut de la vue de l'espace : il n'a ni bouton de
// fermeture ni état. Le seul lien mène à la fiche de l'apporteur (jamais à son espace
// personnel : aucun jeton ici). Jetons de la console uniquement, aucun bleu.

import { TEXTES_CONSOLE } from "@/app/apporteur/dossier/[id]/[jeton]/textes-espace";

export function BandeauLectureSeule(p: {
  prenom: string;
  nom: string;
  ficheHref: string;
}): React.JSX.Element {
  const nomComplet = `${p.prenom} ${p.nom}`.trim();
  return (
    <div
      role="note"
      className="bg-mocha text-mocha-fg border-terracotta mb-4 flex flex-col gap-3 rounded-lg border-l-[6px] p-4 min-[700px]:flex-row min-[700px]:items-center min-[700px]:justify-between"
    >
      <div>
        <h2 className="text-[18px] font-bold">{TEXTES_CONSOLE.bandeauTitre}</h2>
        <p className="text-mocha-fg-muted mt-1 text-[15px]">
          {TEXTES_CONSOLE.bandeauTexte(nomComplet)}
        </p>
      </div>
      <a
        href={p.ficheHref}
        className="min-h-[44px] shrink-0 rounded-lg border border-current px-4 py-2.5 text-[15px] font-semibold underline-offset-2 hover:underline"
      >
        {TEXTES_CONSOLE.bandeauRetour}
      </a>
    </div>
  );
}
