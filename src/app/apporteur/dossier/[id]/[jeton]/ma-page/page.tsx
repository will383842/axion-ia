// MA PAGE SUR LE SITE — l'écran de l'apporteur signé (lot 39, PR 4).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/ma-page` : rappel du RIB (lecture seule), photo, réponses, case
// d'accord (texte complet de la clause), état de la page. Composants serveur, sauf le formulaire. Lien faux,
// dossier non signé, mode restreint, résilié, retiré, clause non en vigueur : la page neutre (jamais un 404).
// Aucun nom de famille n'est affiché ni envoyé.

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { changementIbanActif } from "@/features/apporteurs-reseau/interrupteur-changement-iban";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  lirePreRemplissageModifier,
  lireVuePageEquipe,
  lireVuePageEquipeV2,
} from "@/features/apporteurs-reseau/page-equipe-lecture";
import {
  CLAUSE_PAGE_EQUIPE,
  CRITERES_PHOTO,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import {
  ficheAUnePhotoUtilisable,
  reprisePhotoEspaceProposee,
} from "@/features/apporteurs-reseau/page-equipe-photo-espace";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { QUESTIONNAIRES, QUESTIONS_COMMUNES_V1 } from "@/lib/equipe/donnees";
import { prisma } from "@/lib/prisma";
import { accesDemandesContactAllume } from "@/server/equipe/demandes/acces-collaborateur";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { REDEMANDES_MA_PAGE_PAR_MOIS, debutDuMoisParis } from "@/server/equipe/textes/plafonds";

import { Coquille, EcranInvalide } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { VueMaPageV10 } from "../_v10/ma-page/VueMaPageV10";

import { BandeauPageWeb } from "../_communs/BandeauPageWeb";
import { LienAvenantPage } from "../_communs/LienAvenantPage";
import { avenantPageEnAttente } from "@/features/apporteurs-reseau/avenant-page/en-attente";
import { FormulairePage } from "./FormulairePage";
import { lienPageExemple } from "@/lib/equipe/page-exemple";
import { lecteurPagesExemple } from "@/server/equipe/page-exemple-serveur";

import { MaPageV2 } from "./MaPageV2";
import { fabriquerQrPage } from "./qr-page";
import { mapageSousTitre } from "../textes-espace";
import { TEXTES_PAGE as T } from "./textes";
import { CorpsB } from "../_communs/CorpsB";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Ma page web — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** « Redemander une mise en forme » : seulement à l'aperçu, mise en forme allumée ; limite du mois (RED-3). */
async function lireRedemande(
  dossierId: string,
  etat: string,
): Promise<{ actif: boolean; limiteAtteinte: boolean }> {
  if (etat !== "apercu_pret" && etat !== "apercu_repli")
    return { actif: false, limiteAtteinte: false };
  const actif = await interrupteurEquipeActif(CLES_EQUIPE.redactionAuto);
  if (!actif) return { actif: false, limiteAtteinte: false };
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossierId },
    select: { id: true },
  });
  const ceMois = fiche
    ? await prisma.teamPageAmelioration.count({
        where: {
          memberId: fiche.id,
          nature: "amelioration",
          origineDemande: "redemande_ma_page",
          creeLe: { gte: debutDuMoisParis(new Date()) },
        },
      })
    : 0;
  return { actif: true, limiteAtteinte: ceMois >= REDEMANDES_MA_PAGE_PAR_MOIS };
}

export default async function MaPageApporteur({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  // Résilié ou retiré avec de l'argent en jeu : le lien marche, l'accueil dit ce qui reste ouvert.
  if (dossier?.restreint) redirect(`/apporteur/dossier/${dossier.id}/${jeton}`);
  // Lien valable mais rien à faire ici (dossier pas encore signé) : l'accueil, pas « Lien invalide ».
  if (dossier && !dossier.restreint && !["signe", "neutre"].includes(etatDeLaPage(dossier.statut)))
    redirect(`/apporteur/dossier/${dossier.id}/${jeton}`);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const vue = await lireVuePageEquipe(dossier);
  const avenantPage = await avenantPageEnAttente(dossier.id);
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  if (!vue.eligible) {
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T.titre}
      >
        <CorpsB v10={espaceV10Pour(dossier.id)}>
          <p className="bg-paper border-border mt-5 rounded-2xl border p-4 text-[16px]">
            {T.indispo}
          </p>
          <a href={base} className={`${LIEN} mt-6`}>
            {T.retour}
          </a>
        </CorpsB>
      </EspaceCadre>
    );
  }

  // « Ma page web » v2 (interrupteur `equipe.ma_page_v2`) : formulaire pour les états « à remplir » ; les autres
  // états gardent l'écran v1 tant que leurs fiches ne sont pas en ligne.
  // Nouvel espace (éteint par défaut) : la même vue au style B, avec les mêmes props.
  const nouvelEspace = espaceV10Pour(dossier.id);
  const Vue = nouvelEspace ? VueMaPageV10 : MaPageV2;
  if (await maPageV2Active()) {
    let vueV2 = await lireVuePageEquipeV2(dossier);
    const recherche = (await searchParams) ?? {};
    if (vueV2.etat === "en_ligne" && vueV2.slug) {
      return (
        <Vue
          {...(nouvelEspace ? { demandesContact: await accesDemandesContactAllume() } : {})}
          avenantPage={avenantPage}
          dossier={dossier}
          jeton={jeton}
          vue={vueV2}
          recherche={recherche}
          lienExemple=""
          enLigne={await fabriquerQrPage(vueV2.slug)}
        />
      );
    }
    // « Modifier mes réponses » : le formulaire, pré-rempli depuis la dernière réponse envoyée.
    if (
      recherche["modifier"] === "1" &&
      (vueV2.etat === "apercu_pret" ||
        vueV2.etat === "apercu_repli" ||
        vueV2.etat === "en_relecture")
    ) {
      vueV2 = {
        ...vueV2,
        etat: "brouillon",
        preRemplissage: vueV2.brouillon
          ? null
          : await lirePreRemplissageModifier(dossier, vueV2.aUnePhoto),
      };
    }
    if (
      vueV2.etat === "aucune" ||
      vueV2.etat === "brouillon" ||
      vueV2.etat === "refusee" ||
      vueV2.etat === "non_retenue" ||
      vueV2.etat === "accord_a_renouveler" ||
      vueV2.etat === "retiree" ||
      vueV2.etat === "photo_a_refaire" ||
      vueV2.etat === "preparation" ||
      vueV2.etat === "apercu_pret" ||
      vueV2.etat === "apercu_repli" ||
      vueV2.etat === "en_relecture"
    ) {
      return (
        <Vue
          avenantPage={avenantPage}
          dossier={dossier}
          jeton={jeton}
          vue={vueV2}
          recherche={recherche}
          lienExemple={await lienPageExemple(lecteurPagesExemple())}
          redemande={await lireRedemande(dossier.id, vueV2.etat)}
          choixRedaction={await interrupteurEquipeActif(CLES_EQUIPE.redactionChoix)}
          reprisePhoto={await reprisePhotoEspaceProposee({
            apporteurId: dossier.id,
            brouillonAUnePhoto: (vueV2.brouillon ?? vueV2.preRemplissage)?.aUnePhoto === true,
            ficheAUnePhoto: ficheAUnePhotoUtilisable(vueV2),
          }).catch(() => false)}
        />
      );
    }
  }

  const questions = QUESTIONNAIRES.apporteur.v1!.questions.map((q) => ({
    id: q.id,
    libelle: q.libelle,
    obligatoire: q.obligatoire,
    max: q.max,
  }));
  const peutEnvoyer =
    vue.etat === "aucune" || vue.etat === "retiree" || vue.etat === "photo_a_refaire";
  const phrase = vue.etat === "aucune" ? null : T.etats[vue.etat];
  // Les états que la page de retrait accepte (`ma-page/retirer`) : ailleurs, on passe par l'aide.
  const retirable = nouvelEspace && (vue.etat === "en_ligne" || vue.etat === "en_relecture");

  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      sousTitre={mapageSousTitre}
    >
      <CorpsB v10={nouvelEspace}>
        {vue.slug === null ? <BandeauPageWeb base={base} /> : null}
        {/* Sans avenant en attente, le rendu reste exactement celui d'avant. */}
        {avenantPage ? (
          <div>
            <LienAvenantPage base={base} />
            <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">{T.intro}</p>
          </div>
        ) : (
          <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">{T.intro}</p>
        )}
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{T.seulContact}</p>

        {phrase ? (
          <section className="bg-sand mt-5 rounded-2xl p-4" aria-live="polite">
            <p className="text-[17px] font-bold">{phrase}</p>
            {vue.etat === "photo_a_refaire" ? (
              <p className="mt-1 text-[16px]">
                {(vue.motifPhoto ? T.motifs[vue.motifPhoto] : null) ?? T.motifs.autre}
              </p>
            ) : null}
            {vue.etat === "en_ligne" && vue.slug ? (
              <a
                href={`/fr/equipe/${vue.slug}`}
                target="_blank"
                rel="noreferrer noopener"
                referrerPolicy="no-referrer"
                className={`${LIEN} mt-1`}
              >
                {T.voirLaPage}
              </a>
            ) : null}
          </section>
        ) : null}

        <section
          className="bg-paper border-border mt-5 rounded-2xl border p-4"
          aria-labelledby="rib-page"
        >
          <h2 id="rib-page" className="font-serif text-[20px] font-medium">
            {T.ribTitre}
          </h2>
          <p className="mt-1 text-[16px]">
            {dossier.ibanMasque ? T.ribOk(dossier.ibanMasque) : T.ribOkSansMasque}
          </p>
          {/* Nouvel espace : le bloc du compte est dans « Mes documents » ; éteint, on écrit, comme là-bas. */}
          <a
            href={
              !espaceV10Pour(dossier.id)
                ? base
                : changementIbanActif()
                  ? `${base}/documents#compte`
                  : `${base}/aide?sujet=autre`
            }
            className={`${LIEN} mt-1`}
          >
            {T.ribLien}
          </a>
        </section>

        {/* Toujours monté : après un envoi réussi, `router.refresh()` fait passer l'état à « en relecture »
          (`peutEnvoyer` faux). Démonté, le composant emportait avec lui le « Merci, c'est envoyé » : l'apporteur
          ne le voyait qu'un instant, voire pas du tout. Monté, il garde son message et ne montre le
          formulaire que tant que l'envoi est possible. */}
        <FormulairePage
          peutEnvoyer={peutEnvoyer}
          id={dossier.id}
          jeton={jeton}
          prenom={dossier.prenom}
          questions={questions}
          aDejaUnePhoto={vue.aUnePhoto && vue.etat !== "retiree" && vue.etat !== "photo_a_refaire"}
          presentationMin={QUESTIONS_COMMUNES_V1.presentationMin}
          criteres={CRITERES_PHOTO}
          clause={{ titre: CLAUSE_PAGE_EQUIPE.titre, texte: CLAUSE_PAGE_EQUIPE.texte }}
        />

        {vue.etat !== "aucune" && vue.etat !== "retiree" ? (
          <section className="mt-8" aria-labelledby="retrait-page">
            <h2 id="retrait-page" className="font-serif text-[20px] font-medium">
              {T.retraitTitre}
            </h2>
            <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">
              {retirable ? T.retraitLigneDirecte : T.retraitLigne}
            </p>
            <a
              href={retirable ? `${base}/ma-page/retirer` : `${base}/aide`}
              className={`${LIEN} mt-1`}
            >
              {T.retraitLien}
            </a>
          </section>
        ) : null}

        <a href={base} className={`${LIEN} mt-8`}>
          {T.retour}
        </a>
      </CorpsB>
    </EspaceCadre>
  );
}
