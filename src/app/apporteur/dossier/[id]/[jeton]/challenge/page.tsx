// « Challenge » : la règle d'un challenge publié, et RIEN D'AUTRE.
//
// `/apporteur/dossier/<id>/<jeton>/challenge` : même lien personnel que l'espace. Un challenge
// est une invitation libre : aucun nombre personnel, aucune barre, aucun « N sur M », aucun
// délai restant, aucune mise en ordre. La vue ne contient que la règle publiée (voir
// `EncartChallenge`). Composant SERVEUR, zéro JavaScript client.
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { reglementsAAccepter } from "@/features/apporteurs-reseau/acceptation-reglement";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { listerReglementsPasses } from "@/features/apporteurs-reseau/challenge-donnees";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { jourEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { lireMesPremiersPas } from "@/features/apporteurs-reseau/premiers-pas-espace";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

import { lienAccordFacture } from "../_communs/lien-accord-facture";
import { lireAffichePourEspace } from "./EncartChallenge";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { lireVosChallenges } from "../_v10/challenge/lecture";
import { SectionPresenterUnContact } from "../_v10/challenge/SectionPresenterUnContact";
import { SousOngletsRubrique } from "../_v10/CadreV10";
import { VueChallengeV10 } from "../_v10/VueChallengeV10";
import { duAu, premierDuMois, TEXTES_CHALLENGE_V10 as TC } from "../_v10/textes-v10/challenge";
import { lireSuiteDePremiersPas, SuitePremiersPas, VueChallenge } from "../_vues/VueChallenge";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Challenge — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const TITRE = "Challenge";

export default async function ChallengePage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  if (!challengesEspaceActifs()) return pageFermeeParLien(id, jeton, "challenge");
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
    return pageFermee(jeton, dossier, "challenge");

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const affiche = await lireAffichePourEspace(dossier.id);
  // Éteint ou rien à accepter : liste vide, la page est inchangée. Une panne ne la casse jamais.
  const aAccepter = await reglementsAAccepter(dossier.id).catch((err) => {
    signalerErreurReseau("challenge : lecture des règlements à accepter", err);
    return [];
  });

  // « Premiers pas » a une période par personne : sa carte dit la sienne. Éteint ou panne : rien.
  const premiersPas = await lireMesPremiersPas(dossier.id).catch(() => []);

  // Éteint : `null`, la page est inchangée.
  const presenter = await SectionPresenterUnContact({ id: dossier.id, base });

  // Éteint : `null`, la page est inchangée.
  const lienAccord = await lienAccordFacture(dossier.id, base);

  // Nouvel espace : même garde que le reste de ses écrans. Éteint : la page actuelle, inchangée.
  const nouveau = espaceV10Pour(dossier.id);
  const challenges = nouveau ? await lireVosChallenges(dossier.id) : null;
  const suite = await lireSuiteDePremiersPas(dossier.id);
  // Liste vide : pas de lien vers elle. Lecture impossible : le lien reste.
  const reglementsPasses = nouveau
    ? await (async () =>
        (await listerReglementsPasses(jourParis(new Date()), dossier.id)).length > 0)().catch(
        () => true,
      )
    : true;

  return (
    <EspaceCadre
      actif="challenge"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={TITRE}
      titreDansLaVue={nouveau}
      sousOngletsParLaVue={nouveau}
    >
      {lienAccord}
      {nouveau ? (
        <VueChallengeV10
          contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
          base={base}
          affiche={affiche}
          challenges={challenges}
          aAccepter={aAccepter}
          suiviEnPanne={challenges === null && challengesPaliersActifs()}
          suite={<SuitePremiersPas suite={suite} />}
          suiteDitAucun={!!suite?.aucun}
          reglementsPasses={reglementsPasses}
          sousOnglets={
            <SousOngletsRubrique
              actif="challenge"
              contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
            />
          }
        />
      ) : (
        <>
          {aAccepter.length > 0 ? (
            <section className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed">
              <h2 className="font-serif text-[22px] font-medium">Règlement à accepter</h2>
              <p className="text-fg-soft mt-2">
                La participation reste libre. L&apos;accord est demandé avant tout versement.
              </p>
              {aAccepter.map((c) => (
                <a
                  key={c.id}
                  href={`${base}/challenge/reglement/${c.id}`}
                  className="text-terracotta-deep mt-2 flex min-h-[48px] items-center font-bold underline underline-offset-4"
                >
                  {c.titre} →
                </a>
              ))}
            </section>
          ) : null}
          {premiersPas.map((c) => (
            <section
              key={c.id}
              data-section="premiers-pas"
              className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
            >
              <h2 className="font-serif text-[22px] font-medium">{c.titre}</h2>
              {c.suspenduLe ? (
                <p className="mt-2 font-bold">{TC.suspenduLe(jourEnLettres(c.suspenduLe, true))}</p>
              ) : c.fini ? (
                <p className="mt-2 font-bold">
                  {premierDuMois(TC.fini(jourEnLettres(c.finLe, true)))}
                </p>
              ) : null}
              <p className="text-fg-soft mt-2">
                Votre période : {duAu(c.debutLe, c.finLe)}. La participation reste libre.
              </p>
              <a
                href={`${base}/challenge/reglement/${c.id}`}
                className="text-terracotta-deep mt-2 flex min-h-[48px] items-center font-bold underline underline-offset-4"
              >
                Lire le règlement →
              </a>
            </section>
          ))}
          <SuitePremiersPas suite={suite} />
          <VueChallenge
            ctx={{ mode: "apporteur", id: dossier.id, jeton, base }}
            affiche={affiche}
            autreMontre={premiersPas.length > 0 || !!suite?.aucun}
          />
        </>
      )}
      {presenter}
    </EspaceCadre>
  );
}
