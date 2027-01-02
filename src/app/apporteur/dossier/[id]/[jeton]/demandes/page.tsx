// « Demandes reçues » : les demandes écrites depuis la page de la personne, et ce qu'Axion-IA.com
// en fait. `/apporteur/dossier/<id>/<jeton>/demandes` : même lien personnel que l'espace.
//
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · interrupteurs `equipe.fenetre_rappel` ET `equipe.garde_demandes` éteints → 404 neutre, sauf s'il reste une
//     demande du régime de l'offre de priorité (une offre déjà posée reste prenable jusqu'à son heure limite) : seules
//     ces demandes-là s'affichent ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import { messagesAppelAllumes } from "@/server/equipe/demandes/messages-gestes-appel";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { annuaireOuvert } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import { lireDeclarables } from "@/features/apporteurs-reseau/demandes-declarables";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { rappelGardeActif } from "@/server/equipe/demandes/rappel-garde";

import {
  EncartAvenantAppel,
  lireEtatEncartAvenantAppel,
} from "../avenant-appel/EncartAvenantAppel";
import { VueDemandesV10 } from "../_v10/VueDemandesV10";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { lireResultat } from "./appel/lecture-resultat";
import { CaseRappelGarde } from "./CaseRappelGarde";
import { avecGardes, existeDemandeAppel, gardeAllumee, rappelAppelAllume } from "./garde-lecture";
import { fenetreRappelAllumee, lireDemandesPourEspace } from "./lecture";
import { lireRefusDemande } from "./lecture-refus";
import { RetourRappel } from "./RetourGeste";
import { TEXTES_DEMANDES } from "./textes-demandes";
import type { DemandeEspace } from "./types";
import { VueDemandes } from "./VueDemandes";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Demandes reçues — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function DemandesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{
    refus?: string | string[];
    demande?: string | string[];
    fait?: string | string[];
  }>;
}) {
  const { id, jeton } = await params;
  const sp = (await searchParams) ?? {};
  const refus = lireRefusDemande(sp);
  const resultat = lireResultat(sp);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  const dossier = await lireDossierOuAccueil(id, jeton);
  // Résilié ou retiré avec de l'argent en jeu : le lien marche, l'accueil dit ce qui reste ouvert.
  if (dossier?.restreint) redirect(`/apporteur/dossier/${dossier.id}/${jeton}`);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "entreprises");
  const fenetreAllumee = await fenetreRappelAllumee();
  const gardeEstAllumee = await gardeAllumee();

  const maintenant = new Date();
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  let demandes: DemandeEspace[] | null = null;
  try {
    demandes = await avecGardes(await lireDemandesPourEspace(dossier.id, maintenant));
  } catch (err) {
    signalerErreurReseau("demandes : lecture des demandes reçues", err);
    demandes = null;
  }
  if (!fenetreAllumee && !gardeEstAllumee) {
    // Les deux éteints : la page n'existe que pour les demandes du régime de l'offre (décision A), et ne montre qu'elles.
    const duRegime = demandes?.filter((d) => d.garde || d.appel) ?? [];
    // Une demande du régime « appel » garde la rubrique ouverte, même si la lecture a échoué (état d'erreur, jamais un 404).
    if (duRegime.length === 0 && !(await existeDemandeAppel(dossier.id)))
      return pageFermee(jeton, dossier, "entreprises");
    demandes = demandes === null ? null : duRegime;
  }

  // Même règle que les envois : réception en service OU une offre « appel » déjà posée sur l'une des demandes.
  const receptionAppel = await messagesAppelAllumes();
  const messageDisponible = receptionAppel || (demandes?.some((d) => d.appel) ?? false);
  const avecOffres = demandes?.some((d) => d.garde) ?? false;
  // La case n'est proposée que si un rappel peut vraiment partir : offre de priorité (son interrupteur), ou offre
  // d'appel (`equipe.e_mails_demande_appel`, et une offre encore ouverte ou une réception en service).
  const rappelAppel =
    (demandes?.some((d) => d.appel && (receptionAppel || d.appel.etat === "offre")) ?? false) &&
    (await rappelAppelAllume());
  const avecRappel = (avecOffres && gardeEstAllumee) || rappelAppel;
  const rappelCoche = avecRappel ? await rappelGardeActif(dossier.id) : false;

  const encartAppel = await lireEtatEncartAvenantAppel(dossier.id);
  if (espaceV10Pour(dossier.id))
    return (
      <VueDemandesV10
        dossier={dossier}
        demandes={demandes}
        maintenant={maintenant}
        contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
        rappelCoche={rappelCoche}
        avecCaseRappel={avecRappel}
        avecCarnet={jeton !== JETON_EMPRUNT && (await carnetOuvertPour(dossier.id))}
        avecTrouver={await annuaireOuvert(dossier)}
        encartAppel={encartAppel}
        refus={refus}
        resultat={resultat}
        messageDisponible={messageDisponible}
        declarables={await lireDeclarables(dossier.id, demandes)}
      />
    ); // V10 : interrupteur éteint = ce fichier tel quel

  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={TEXTES_DEMANDES.titre}
    >
      <EncartAvenantAppel etat={encartAppel} base={base} />
      <div className="mt-4">
        {demandes === null ? (
          <p className="bg-paper border-border rounded-2xl border p-4 text-[17px]">
            {TEXTES_DEMANDES.erreur}
          </p>
        ) : (
          <VueDemandes
            demandes={demandes}
            maintenant={maintenant}
            id={dossier.id}
            jeton={jeton}
            base={base}
            resultat={resultat}
            messageDisponible={messageDisponible}
          />
        )}
        {/* La réponse à côté de la case (l'adresse y mène), même si la lecture des demandes a échoué. */}
        <RetourRappel lu={resultat} />
        {avecRappel ? (
          <div className="mt-6">
            <CaseRappelGarde id={dossier.id} jeton={jeton} coche={rappelCoche} />
          </div>
        ) : null}
        <p className="mt-6 text-[17px] font-bold">
          <a
            href={base}
            className="text-terracotta-deep inline-flex min-h-[48px] items-center underline underline-offset-4"
          >
            {TEXTES_DEMANDES.retour}
          </a>
        </p>
      </div>
    </EspaceCadre>
  );
}
