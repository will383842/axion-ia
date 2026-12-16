// « Mes entreprises » dans le nouveau design (écran E-04, en-tête) : onglets soulignés, bande de résumé,
// bouton « Déclarer une entreprise », puis le formulaire et la liste EXISTANTS réemployés tels quels
// (DS-6 les remplacera par les cartes). Serveur, zéro JavaScript client nouveau. Une seule lecture des
// déclarations alimente les tuiles ET la liste. Vue administrateur : même rendu, sans formulaire.

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";

import { fenetreRappelAllumee } from "../demandes/lecture";
import { EspaceCadre } from "../EspaceCadre";
import { ListeDeclarations } from "../ListeDeclarations";
import { lignesComment } from "../textes-comment";
import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { EtatVide } from "./blocs/EtatVide";
import { BandeResume, filtreDepuis, grouperDeclarations } from "./entreprises/BandeResume";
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
  const affichees = filtre ? groupes[filtre] : declarations;
  const enConsole = estConsole(contexte);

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

        {enConsole ? null : (
          <div>
            <BoutonPrincipal href="#declarer">{T.declarer}</BoutonPrincipal>
          </div>
        )}

        <section id="declarer" className="scroll-mt-20">
          {contexte.mode === "apporteur" && declaration
            ? declaration(
                lignesComment(
                  dossier.regleAttribution ?? null,
                  PROTECTION_MOIS,
                  RESERVATION_PROVISOIRE_JOURS,
                ),
              )
            : null}
        </section>

        {declarations.length === 0 ? null : affichees.length === 0 ? (
          <p className="text-fg-soft text-[18px]">{T.filtreVide}</p>
        ) : (
          <ListeDeclarations
            declarations={affichees}
            contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
          />
        )}
      </div>
    </EspaceCadre>
  );
}
