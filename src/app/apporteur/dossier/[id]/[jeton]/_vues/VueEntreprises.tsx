// La vue « Entreprises » de l'espace d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 3) :
// la déclaration d'une entreprise et la liste de SES déclarations. Rendue par la page de
// l'apporteur et par la route console (lecture seule, sans jeton). En console, le
// formulaire de déclaration est remplacé par l'encart inerte `ActionReservee` ; la liste,
// elle, est identique (du texte seulement).

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";

import { EspaceCadre } from "../EspaceCadre";
import { ListeDeclarations } from "../ListeDeclarations";
import { lignesComment } from "../textes-comment";
import { ActionReservee } from "./ActionReservee";
import type { ContexteEspace } from "./contexte";
import { TEXTES_VUES_CONSOLE } from "./textes-vues-console";

const TITRE = "Mes entreprises";

export async function VueEntreprises({
  dossier,
  contexte,
  declaration,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /**
   * Le formulaire de déclaration (composant client), construit par la PAGE de l'apporteur à
   * partir des lignes « comment ça marche » : cette vue n'importe aucun composant client, donc
   * la page console (lecture seule) n'en embarque aucun. Ignoré en console.
   */
  declaration?: (lignes: ReturnType<typeof lignesComment>) => React.ReactNode;
}): Promise<React.JSX.Element> {
  const declarations = await lireDeclarationsDe(dossier.id);

  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      <section id="declarer" className="mt-4">
        {contexte.mode === "apporteur" && declaration ? (
          declaration(
            lignesComment(
              dossier.regleAttribution ?? null,
              PROTECTION_MOIS,
              RESERVATION_PROVISOIRE_JOURS,
            ),
          )
        ) : (
          <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
        )}
      </section>

      <ListeDeclarations
        declarations={declarations}
        contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
      />
    </EspaceCadre>
  );
}
