// « Mes entreprises » dans le nouveau design (écran E-04, en-tête) : onglets soulignés, bande de résumé,
// puis (DS-6) les cartes groupées par état et la feuille « Déclarer une entreprise », où le formulaire
// EXISTANT est réemployé tel quel. `ListeDeclarations` n'est plus utilisée ici (elle reste l'ancien rendu).
// Serveur, zéro JavaScript client nouveau. Une seule lecture des déclarations alimente les tuiles ET les
// cartes ; les commissions de « Terminées » sont lues telles qu'enregistrées, jamais recalculées.
// Vue administrateur : même rendu, sans feuille ni formulaire.

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { lireCommissionsDesPresentations } from "@/features/apporteurs-reseau/prestation-presentation";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";

import { fenetreRappelAllumee } from "../demandes/lecture";
import { EspaceCadre } from "../EspaceCadre";
import { lignesComment } from "../textes-comment";
import { lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { EtatVide } from "./blocs/EtatVide";
import { BandeResume, filtreDepuis, grouperDeclarations } from "./entreprises/BandeResume";
import { CommentBienDeclarer, FeuilleDeclaration } from "./entreprises/FeuilleDeclaration";
import { ListeGroupee } from "./entreprises/ListeGroupee";
import { OngletsEntreprises } from "./entreprises/OngletsEntreprises";
import { TEXTES_ENTREPRISES as T } from "./textes-v10/entreprises";

export async function VueEntreprisesV10({
  dossier,
  contexte,
  declaration,
  etat,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /** Le formulaire de déclaration (composant client existant), construit par la page. Ignoré en console. */
  declaration?: (lignes: ReturnType<typeof lignesComment>) => React.ReactNode;
  /** `?etat=` brut : « suivre », « protegees », « terminees » ; toute autre valeur ne filtre rien. */
  etat?: string | undefined;
}): Promise<React.JSX.Element> {
  const declarations = await lireDeclarationsDe(dossier.id);
  const avecDemandes = await fenetreRappelAllumee();
  const groupes = grouperDeclarations(declarations);
  const filtre = filtreDepuis(etat);
  const indisponibles = declarations.filter((d) => d.etat === "non_disponible");
  const affichees = filtre ? groupes[filtre] : declarations;
  const lignes = lignesComment(
    dossier.regleAttribution ?? null,
    PROTECTION_MOIS,
    RESERVATION_PROVISOIRE_JOURS,
  );
  // Les montants de « Terminées » : lus du figé, pour les seules déclarations de CET apporteur (celles
  // qu'on vient de lire), et seulement si le groupe est affiché.
  const idsTerminees = !filtre || filtre === "terminees" ? groupes.terminees.map((d) => d.id) : [];
  const commissions =
    idsTerminees.length > 0 ? await lireCommissionsDesPresentations(idsTerminees) : new Map();

  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <div className="mt-4 space-y-6">
        <OngletsEntreprises contexte={contexte} actif="declarations" avecDemandes={avecDemandes} />

        {declarations.length === 0 ? (
          <EtatVide icone="entreprises" phrase={T.videPhrase} />
        ) : (
          <>
            <BandeResume
              contexte={contexte}
              nombres={{
                suivre: groupes.suivre.length,
                protegees: groupes.protegees.length,
                terminees: groupes.terminees.length,
              }}
            />
            {filtre ? (
              <p className="text-[18px]">
                <a
                  href={lienOnglet(contexte, "/entreprises")}
                  className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
                >
                  {T.voirToutes}
                </a>
              </p>
            ) : null}
          </>
        )}

        <FeuilleDeclaration
          contexte={contexte}
          formulaire={declaration && contexte.mode === "apporteur" ? declaration(lignes) : null}
        />
        <CommentBienDeclarer contexte={contexte} lignes={lignes} />

        {declarations.length === 0 ? null : affichees.length === 0 ? (
          <p className="text-fg-soft text-[18px]">{T.filtreVide}</p>
        ) : (
          <ListeGroupee
            groupes={groupes}
            indisponibles={indisponibles}
            filtre={filtre}
            commissions={commissions}
            contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
          />
        )}
      </div>
    </EspaceCadre>
  );
}
