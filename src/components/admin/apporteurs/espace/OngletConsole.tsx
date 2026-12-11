// Le contenu d'un onglet de l'espace d'un apporteur, en LECTURE SEULE (lot 6).
//
// Réapplique, onglet par onglet, les interrupteurs et les gardes d'état de la PAGE apporteur
// correspondante (la page apporteur les porte, pas la vue) :
//   · entreprises       : signé hors mode restreint ;
//   · mes-commissions   : `mesCommissionsActive()` et `peutLireSesPieces` ;
//   · stats, factures   : `mesCommissionsActive()`, signé hors mode restreint ;
//   · challenge         : `challengesEspaceActifs()`, signé hors mode restreint ;
//   · supports          : `carteVisiteActive()`, signé hors mode restreint ;
//   · documents, aide   : jamais de 404, un écran neutre (comme la page apporteur).
// `null` = 404. Toutes les lectures partent de `dossier.id`, UNE valeur issue de la base ; le
// régime de TVA est celui de CE dossier. Aucun jeton, aucune action serveur, aucune écriture.

import { lireCodeCarte } from "@/features/apporteurs-reseau/carte-code";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { peutLireSesPieces } from "@/features/apporteurs-reseau/acces-pieces";
import { TEXTES_AIDE } from "@/features/apporteurs-reseau/demande-aide-textes";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { DOCUMENTS_RESERVES, DOCUMENTS_TITRE } from "@/features/apporteurs-reseau/documents-remis";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { relevesDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { periodeDepuis } from "@/features/apporteurs-reseau/stats-espace";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";

import { lireAffichePourEspace } from "@/app/apporteur/dossier/[id]/[jeton]/challenge/EncartChallenge";
import { EspaceCadre } from "@/app/apporteur/dossier/[id]/[jeton]/EspaceCadre";
import type { Onglet } from "@/app/apporteur/dossier/[id]/[jeton]/textes-espace";
import type { ContexteEspace } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/contexte";
import { VueAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil";
import { VueAide } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueAide";
import { VueChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueChallenge";
import { VueDocuments } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueDocuments";
import { VueEntreprises } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueEntreprises";
import { VueFactures } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueFactures";
import { VueMesCommissions } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesCommissions";
import { VueMesSupports } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesSupports";
import { MES_SUPPORTS } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/textes-mes-supports";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { afficheJourneeIaActive } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { lireKitPourVue } from "@/features/apporteurs-reseau/supports/kit-pour-vue";
import { VueKitReseauxConsole } from "./VueKitReseauxConsole";
import { VueSupports } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueSupports";
import { VueStats } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueStats";

import { EnveloppeConsole } from "./EnveloppeConsole";
import { EcranInvalideTexte } from "./textes-console";

const estSigneHorsRestreint = (d: DossierVue): boolean =>
  !d.restreint && etatDeLaPage(d.statut) === "signe";

/**
 * Cet onglet existe-t-il pour ce dossier ? Même règle que la page apporteur (404 sinon).
 * Exporté pour que le test et le menu partagent une seule définition.
 */
export function ongletOuvert(onglet: Onglet, d: DossierVue): boolean {
  switch (onglet) {
    case "accueil":
    case "documents":
    case "aide":
      return true;
    case "entreprises":
    case "mapage":
      return estSigneHorsRestreint(d);
    case "commissions":
      return mesCommissionsActive() && peutLireSesPieces(d);
    case "stats":
    case "factures":
      return mesCommissionsActive() && estSigneHorsRestreint(d);
    case "challenge":
      return challengesEspaceActifs() && estSigneHorsRestreint(d);
    case "supports":
      return (
        (carteVisiteActive() || supportsFichesActifs() || kitReseauxActif()) &&
        estSigneHorsRestreint(d)
      );
  }
}

export async function OngletConsole({
  onglet,
  dossier,
  base,
  mois,
  kit = false,
}: {
  onglet: Onglet;
  /** `…/supports/kit-reseaux` : le kit réseaux en lecture seule. */
  kit?: boolean;
  dossier: DossierVue;
  /** `/fr/<adminPrefix>/apporteurs/<id>/espace`, construit côté serveur avec `dossier.id`. */
  base: string;
  /** Paramètre `?mois=` de l'onglet Stats (texte brut, validé par `periodeDepuis`). */
  mois?: string | string[] | undefined;
}): Promise<React.JSX.Element | null> {
  if (!ongletOuvert(onglet, dossier)) return null;
  const contexte: ContexteEspace = { mode: "console", id: dossier.id, base };

  switch (onglet) {
    case "accueil":
      return await VueAccueil({ dossier, contexte });
    case "entreprises":
      return await VueEntreprises({ dossier, contexte });
    case "mapage":
      return (
        <EspaceCadre
          actif="mapage"
          base={base}
          id={dossier.id}
          prenom={dossier.prenom}
          titre="Ma page"
          contexte={contexte}
        >
          <p className="mt-4 text-[17px]">
            La page de l&apos;apporteur se suit dans le bloc « Page équipe » de sa fiche.
          </p>
        </EspaceCadre>
      );
    case "commissions": {
      const vue = await lireEspaceCommissions(
        { id: dossier.id, regimeTva: dossier.regimeTva },
        new Date(),
      );
      const releves = await relevesDeLEspace(dossier.id);
      return (
        <VueMesCommissions
          dossier={dossier}
          contexte={contexte}
          vue={vue}
          releves={releves}
          sousContrat={dossier.statut === "signe" && !dossier.restreint}
        />
      );
    }
    case "stats": {
      const periode = periodeDepuis(mois);
      const vue = await lireStatsEspace(dossier.id, new Date(), periode);
      return <VueStats dossier={dossier} contexte={contexte} vue={vue} periode={periode} />;
    }
    case "factures": {
      const vue = await lireEspaceCommissions(
        { id: dossier.id, regimeTva: dossier.regimeTva },
        new Date(),
      );
      const releves = await relevesDeLEspace(dossier.id);
      return <VueFactures dossier={dossier} contexte={contexte} vue={vue} releves={releves} />;
    }
    case "challenge": {
      const affiche = await lireAffichePourEspace();
      return (
        <EspaceCadre
          actif="challenge"
          base={base}
          id={dossier.id}
          prenom={dossier.prenom}
          titre="Challenge"
          contexte={contexte}
        >
          <VueChallenge ctx={contexte} affiche={affiche} />
        </EspaceCadre>
      );
    }
    case "documents": {
      const etat = dossier.restreint ? "neutre" : etatDeLaPage(dossier.statut);
      if (etat === "neutre") {
        return (
          <EnveloppeConsole titre={DOCUMENTS_RESERVES.titre}>
            <p className="text-[17px]">{DOCUMENTS_RESERVES.texte}</p>
          </EnveloppeConsole>
        );
      }
      const sousContrat = etat === "signe";
      const contenu = await VueDocuments({
        ctx: contexte,
        dossierId: dossier.id,
        sousContrat,
        aContratSigne: dossier.aContratSigne,
      });
      return sousContrat ? (
        <EspaceCadre
          actif="documents"
          base={base}
          id={dossier.id}
          prenom={dossier.prenom}
          titre={DOCUMENTS_TITRE}
          contexte={contexte}
        >
          {contenu}
        </EspaceCadre>
      ) : (
        <EnveloppeConsole titre={DOCUMENTS_TITRE}>{contenu}</EnveloppeConsole>
      );
    }
    case "supports": {
      if (kit) {
        if (!kitReseauxActif()) return null;
        return (
          <EspaceCadre
            actif="supports"
            base={base}
            id={dossier.id}
            prenom={dossier.prenom}
            titre={KIT_RESEAUX.titre}
            contexte={contexte}
          >
            {await VueKitReseauxConsole({
              dossierId: dossier.id,
              prenom: dossier.prenom,
              contexte,
            })}
          </EspaceCadre>
        );
      }
      // Mêmes drapeaux que la page apporteur `supports/page.tsx`. Lecture seule : `lireCodeCarte`,
      // JAMAIS `assurerCodeCarte` (la console ne crée aucun code) ; liens inertes (`lienDocument` = null).
      const fiches = supportsFichesActifs();
      const code = carteVisiteActive() ? await lireCodeCarte(dossier.id).catch(() => null) : null;
      const contexteCarte = carteVisiteActive() ? await lireContexteCarte(dossier.id) : null;
      const accord = contexteCarte?.accordPage === "f" ? "f" : "m";
      const carte = contexteCarte
        ? await VueSupports({
            ctx: contexte,
            identite: identiteCarteDe(dossier),
            code,
            contexteCarte,
            accord,
          })
        : null;
      return (
        <EspaceCadre
          actif="supports"
          base={base}
          id={dossier.id}
          prenom={dossier.prenom}
          titre={fiches ? MES_SUPPORTS.titre : "Ma carte de visite"}
          contexte={contexte}
        >
          {fiches ? (
            <VueMesSupports
              ctx={contexte}
              q=""
              carte={carte}
              accord={null}
              kitReseaux={kitReseauxActif()}
              {...(kitReseauxActif() ? await lireKitPourVue(dossier.id, dossier.prenom) : {})}
              afficheJourneeIa={await afficheJourneeIaActive()}
            />
          ) : (
            carte
          )}
        </EspaceCadre>
      );
    }
    case "aide": {
      if (etatDeLaPage(dossier.statut) === "neutre") {
        return (
          <EnveloppeConsole titre={EcranInvalideTexte.titreNeutre}>
            <p className="text-[17px]">{EcranInvalideTexte.ligneNeutre}</p>
          </EnveloppeConsole>
        );
      }
      const contenu = <VueAide ctx={contexte} />;
      return estSigneHorsRestreint(dossier) ? (
        <EspaceCadre
          actif="aide"
          base={base}
          id={dossier.id}
          prenom={dossier.prenom}
          titre={TEXTES_AIDE.titre}
          contexte={contexte}
        >
          {contenu}
        </EspaceCadre>
      ) : (
        <EnveloppeConsole titre={TEXTES_AIDE.titre}>{contenu}</EnveloppeConsole>
      );
    }
  }
}
