import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { OngletsSoulignes, type OngletSouligne } from "../blocs/OngletsSoulignes";
import { TEXTES_COMMISSIONS_V10 as T } from "../textes-v10/commissions";

/**
 * Les sous-onglets de la rubrique « Mes commissions » : À venir et versé (cette page), Mon activité,
 * Challenge (challenges ouverts, jamais en console), Factures et relevés, Grille.
 * La grille n'a pas de page en vue administrateur : rendue sans lien. Serveur.
 */
export function SousOngletsCommissions({
  contexte,
  actif = "avenir",
}: {
  contexte: ContexteEspace;
  actif?: "avenir" | "activite" | "challenge" | "factures" | "grille";
}) {
  const grille = lienDocument(contexte, "/commissions");
  const onglets: OngletSouligne[] = [
    {
      href: lienOnglet(contexte, "/mes-commissions"),
      libelle: T.onglets.avenirEtVerse,
      actif: actif === "avenir",
    },
    {
      href: lienOnglet(contexte, "/stats"),
      libelle: T.onglets.activite,
      actif: actif === "activite",
    },
    ...(challengesEspaceActifs() && !estConsole(contexte)
      ? [
          {
            href: lienOnglet(contexte, "/challenge"),
            libelle: T.onglets.challenge,
            actif: actif === "challenge",
          },
        ]
      : []),
    {
      href: lienOnglet(contexte, "/factures"),
      libelle: T.onglets.factures,
      actif: actif === "factures",
    },
    { href: grille, libelle: T.onglets.grille, actif: actif === "grille" },
  ];
  return (
    <div className="mt-4">
      <OngletsSoulignes etiquette={T.etiquetteOnglets} onglets={onglets} />
    </div>
  );
}
