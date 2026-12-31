/**
 * Espace formateur — accueil : ce que le formateur a à faire.
 *
 * ## Ce qui change
 *
 * Cette page était le tableau de bord du COACHING : son titre annonçait « Mes
 * séances 1-to-1 », et la liste des formations de groupe — le cas majoritaire —
 * tenait dans une carte coincée au-dessus. Les lettres de mission à signer, elles,
 * se noyaient au milieu.
 *
 * Elle s'ouvre désormais sur les **signatures en attente**, et sur rien d'autre.
 * Les deux activités (collectif, individuel) ont chacune leur destination dans
 * la barre latérale.
 *
 * La lettre de mission est le contrat qui CONFIE la session : elle se signe donc
 * AVANT que cette session n'entre dans le quotidien du formateur. La chercher
 * session par session serait le meilleur moyen qu'elle ne soit jamais signée —
 * c'est exactement ce qui s'est passé jusqu'ici.
 *
 * ## Ce qui change ensuite : la page s'appelait « À faire » et ne réclamait qu'une signature
 *
 * Elle ne parlait pas des SESSIONS. Un émargement resté vide, des journées de
 * présence jamais confirmées : rien de tout cela n'apparaissait avant d'ouvrir
 * la formation concernée, une par une. C'est le trou que le Lot 1 §1.4 vient de
 * boucher côté console, et il était identique ici.
 *
 * 🔴 Mais on ne recopie PAS la liste de la console. Treize de ses quinze étapes
 * sont gardées par `requireAdminWrite` : les afficher ferait au formateur une
 * liste de reproches sur des gestes qu'il ne peut pas poser. Le tri est fait,
 * clé par clé et motif par motif, dans `etapes-formateur.ts`.
 */

import { CircleCheckBig } from "lucide-react";
import Link from "next/link";

import { requireFormateur } from "@/server/formateur/guard";
import { prisma } from "@/lib/prisma";
import { phraseRienASigner } from "@/components/espace-formateur/phrase-rien-a-signer";
import { SignatureDocument } from "@/components/espace-formateur/SignatureDocument";
import { EcheancesFormateur } from "@/components/espace-formateur/EcheancesFormateur";
import { signerLettreMissionFormateurAction } from "@/server/actions/qualiopi/lettre-mission-signature";
import { signerContratTravailFormateurAction } from "@/server/actions/qualiopi/contrat-travail-signature";
import { lireLettresMissionDuFormateur } from "@/server/qualiopi/documents/signature/lettre-mission-queries";
import { lireContratsTravailDuFormateur } from "@/server/qualiopi/documents/signature/contrat-travail-queries";
import { echeancesDuFormateur } from "@/server/formateur/echeances-formateur";
import { lirePedagogie } from "@/server/qualiopi/pedagogie/interrupteur";
import { listerMissionsAConfirmer } from "@/server/qualiopi/trainers/mission-formateur";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";
import { FORMATEUR_SESSIONS_PATH } from "@/server/formateur/collectif-labels";

import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import { lirePropositionChiffree } from "@/server/qualiopi/formateurs-independants/proposition-chiffree";
import { eurosCourts } from "@/server/qualiopi/formateurs-independants/choix-formateur";

import { VueMission } from "@/components/espace-formateur/VueMission";

import { pageNouvelle } from "@/lib/refonte/choix";

import { CoquilleFormateur } from "./_coquille";
import { HabillageFormateurB } from "./_habillage-b";
import { HabillageC } from "./_habillage-c";

const reponseAvant = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

export const dynamic = "force-dynamic";

const dateCourte = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export default async function EspaceFormateurAccueilPage({
  searchParams,
}: {
  searchParams?: Promise<{
    mission?: string;
    fait?: string;
    erreur?: string;
    reponse?: string;
    lettre?: string;
  }>;
}): Promise<React.ReactElement> {
  const { trainerId } = await requireFormateur();
  // Refonte 2027 : habillage de l'accueil derrière la clé « espace-formateur » (éteinte : rendu inchangé).
  const nouvelle = await pageNouvelle("espace-formateur", "fr");

  // Lots L11b-ux / L11h — la page d'UNE mission, rendue ici (aucune route de
  // plus). Interrupteur `formateurs.choix_cartes` coupé : le paramètre est
  // ignoré, l'accueil d'avant s'affiche.
  const sp = (await searchParams) ?? {};
  if (
    typeof sp.mission === "string" &&
    /^[0-9a-f-]{36}$/i.test(sp.mission) &&
    (await interrupteurAllume("choix_cartes"))
  ) {
    // Refonte 2027 : même composant, même lecture, posé sur « le coupon » (habillage seulement).
    if (nouvelle) {
      const { MissionAccueil2027 } = await import("./_v2027/MissionAccueil");
      return (
        <CoquilleFormateur section="accueil">
          <MissionAccueil2027>
            <VueMission trainerId={trainerId} id={sp.mission} sp={sp} />
          </MissionAccueil2027>
        </CoquilleFormateur>
      );
    }
    return (
      <CoquilleFormateur section="accueil">
        <HabillageFormateurB />
        <VueMission trainerId={trainerId} id={sp.mission} sp={sp} />
      </CoquilleFormateur>
    );
  }

  // Lu APRÈS la garde d'authentification : les deux lectures ne connaissent que
  // `trainerId`, elles n'ont aucun moyen de vérifier elles-mêmes que l'appelant
  // est bien ce formateur-là.
  //
  // 🔴 `echeancesDuFormateur` ne prend QUE le `trainerId` : les identifiants de
  // session sortent de `listMyTrainingSessions`, jamais d'un paramètre d'URL.
  // Le repli sur liste vide vaut pour les lettres, pas contre elles — la
  // signature est le devoir premier de cette page, elle ne doit pas disparaître
  // parce que le calcul des échéances a échoué.
  const [lettresLues, contrats, echeances, missions] = await Promise.all([
    lireLettresMissionDuFormateur(trainerId),
    // 🔴 Le contrat de travail est la pièce la plus engageante que cet écran
    // présente, et elle n'y figurait pas : un salarié ne pouvait ni la lire ni
    // la signer. Le repli sur liste vide vaudrait pour un confort, pas pour
    // elle — mais la lecture ne peut échouer que si la base est indisponible,
    // auquel cas rien de cette page ne s'affiche de toute façon.
    lireContratsTravailDuFormateur(trainerId),
    // Lot L08 : l'étape « évaluation » n'entre dans l'accueil que si l'espace porte la saisie.
    echeancesDuFormateur(trainerId, new Date(), {
      evaluationOuverte: (await lirePedagogie()) === "actif",
    }).catch(() => []),
    // 2026-09-03 — les propositions de mission qui attendent SA réponse. Avant
    // la lettre : on ne signe pas le contrat d'une mission qu'on n'a pas dit
    // vouloir prendre.
    listerMissionsAConfirmer(trainerId),
  ]);
  // Lot L11b-ux (F-7) — chaque proposition avec son montant, sa date limite et
  // « Voir et répondre » (interrupteur `formateurs.choix_cartes` ; coupé : rien
  // n'est lu de plus, la liste d'avant).
  const chiffrees = (await interrupteurAllume("choix_cartes"))
    ? new Map(
        await Promise.all(
          missions.map(async (m) => [m.id, await lirePropositionChiffree(m.id)] as const),
        ),
      )
    : null;

  // Lot C (M18) : le lien de F26 (`?lettre=<id>`) met CETTE lettre en tête de la liste.
  const lettres = [...lettresLues].sort(
    (a, b) => Number(b.documentGenereId === sp.lettre) - Number(a.documentGenereId === sp.lettre),
  );

  // 🔴 On compte celles où le formateur peut AGIR, pas toutes les lettres :
  // les lettres déjà signées restent affichées (c'est sa preuve), mais elles
  // n'ont rien à réclamer et ne doivent pas gonfler la pastille.
  const aSigner =
    lettres.filter((l) => l.peutAgir).length + contrats.filter((c) => c.peutAgir).length;

  // REFONTE-502 (M4) — statut lu seulement pour l'état « Rien à signer » ; illisible : neutre.
  const statut =
    lettres.length === 0 && contrats.length === 0
      ? ((
          await Promise.resolve()
            .then(() =>
              prisma.trainer.findUnique({ where: { id: trainerId }, select: { statut: true } }),
            )
            .catch(() => null)
        )?.statut ?? null)
      : null;

  // Refonte 2027 : vue « compteur » derrière la clé « espace-formateur » (mêmes données, mêmes actions).
  if (nouvelle) {
    const { AFaire2027 } = await import("./_v2027/AFaire");
    return (
      <CoquilleFormateur section="accueil" aSigner={aSigner}>
        <AFaire2027
          phrase={`${
            missions.length > 0
              ? `${missions.length} proposition${missions.length > 1 ? "s" : ""} de mission attend${missions.length > 1 ? "ent" : ""} votre réponse. `
              : ""
          }${resume(aSigner, echeances.length)}`}
          missions={missions}
          totaux={
            chiffrees === null
              ? null
              : new Map(
                  [...chiffrees].map(([id, p]) => [
                    id,
                    p === null ? null : eurosCourts(p.totalHtCents),
                  ]),
                )
          }
          echeances={echeances}
          contrats={contrats}
          lettres={lettres}
          aSigner={aSigner}
          statut={statut}
          signerContrat={signerContratTravailFormateurAction}
          signerLettre={signerLettreMissionFormateurAction}
        />
      </CoquilleFormateur>
    );
  }

  return (
    <CoquilleFormateur section="accueil" aSigner={aSigner}>
      <HabillageC
        actif={nouvelle}
        missions={missions.length}
        aSigner={aSigner}
        aTraiter={echeances.length}
      >
        <header className="efc-entete mb-8">
          <h1 className="text-mocha font-serif text-2xl font-semibold sm:text-3xl">À faire</h1>
          {/* La phrase d'accueil compte les DEUX. Annoncer « aucun document ne vous
            attend » au-dessus de quatre échéances dépassées ferait un écran qui
            se contredit lui-même à trois lignes d'intervalle. */}
          <p className="text-fg-soft mt-2 text-sm">
            {missions.length > 0
              ? `${missions.length} proposition${missions.length > 1 ? "s" : ""} de mission attend${missions.length > 1 ? "ent" : ""} votre réponse. `
              : ""}
            {resume(aSigner, echeances.length)}
          </p>
        </header>

        {missions.length > 0 && (
          <section className="efc-bloc mb-10 space-y-3">
            <h2 className="text-fg-muted efc-surt text-xs font-semibold tracking-wide uppercase">
              Missions à confirmer
            </h2>
            <ul className="space-y-2">
              {missions.map((m) => (
                <li key={m.id} className="border-border efc-mission rounded-lg border p-4">
                  <p className="text-mocha text-sm font-semibold">
                    {m.session.titreSession}{" "}
                    <span className="text-fg-muted font-normal">· {m.session.numero}</span>
                  </p>
                  <p className="text-fg-soft mt-1 text-sm">
                    Du {dateCourte.format(m.session.dateDebut)} au{" "}
                    {dateCourte.format(m.session.dateFin)}
                    {" — "}proposée le {dateCourte.format(m.solliciteAt)}.
                  </p>
                  {chiffrees !== null ? (
                    <>
                      {chiffrees.get(m.id) != null ? (
                        <p className="text-mocha mt-1 text-sm">
                          Total <strong>{eurosCourts(chiffrees.get(m.id)!.totalHtCents)} HT</strong>
                        </p>
                      ) : null}
                      {m.echeanceReponseAt !== null ? (
                        <p className="text-fg-soft text-sm">
                          Réponse avant le {reponseAvant.format(m.echeanceReponseAt)}
                        </p>
                      ) : null}
                      <Link
                        href={`${FORMATEUR_BASE_PATH}?mission=${m.id}`}
                        className="bg-terracotta efc-btn mt-3 inline-flex min-h-[48px] items-center justify-center rounded-md px-5 text-sm font-semibold text-white hover:opacity-90"
                      >
                        Voir et répondre
                      </Link>
                    </>
                  ) : (
                    <Link
                      href={`${FORMATEUR_SESSIONS_PATH}/${m.session.id}`}
                      className="text-terracotta efc-lien mt-2 inline-flex min-h-[24px] items-center text-sm hover:underline"
                    >
                      Accepter ou refuser cette mission
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {echeances.length > 0 && (
          <div className="mb-10">
            <EcheancesFormateur echeances={echeances} />
          </div>
        )}

        {/*
        🔴 LE CONTRAT DE TRAVAIL PASSE AVANT LA LETTRE DE MISSION, et l'ordre
        n'est pas un détail de mise en page : il fonde la relation, là où une
        lettre de mission n'organise qu'une intervention. Un salarié qui ouvre
        cet écran le jour de son embauche doit trouver son contrat en premier.
      */}
        {contrats.length > 0 && (
          <section className="efc-bloc mb-10 space-y-4">
            <h2 className="text-fg-muted efc-surt text-xs font-semibold tracking-wide uppercase">
              Contrat de travail
            </h2>
            <p className="text-fg-soft text-sm leading-relaxed">
              Votre contrat fixe votre poste, votre rémunération, votre durée de travail et la
              convention collective qui vous est applicable. Lisez-le en entier avant de le signer :
              un exemplaire signé des deux parties vous est remis.
            </p>
            {contrats.map((contrat) => (
              <div key={contrat.documentGenereId} className="space-y-1">
                <p className="text-fg-muted text-xs">
                  {contrat.natureLisible === ""
                    ? `Contrat ${contrat.numero} — établi le ${contrat.emisLeLisible}`
                    : `${contrat.natureLisible} — établi le ${contrat.emisLeLisible}`}
                </p>
                {/* La route de lecture vérifie la MÊME titularité que la signature
                  — l'ancre `trainerId`, pas une règle qui lui ressemble. */}
                <SignatureDocument
                  documentGenereId={contrat.documentGenereId}
                  titrePiece="Contrat de travail"
                  numero={contrat.numero}
                  parties={contrat.parties}
                  peutAgir={contrat.peutAgir}
                  motifBlocage={contrat.motifBlocage}
                  urlPiece={`/api/formateur/contrat-travail/${contrat.documentGenereId}`}
                  mentions={contrat.mentions}
                  mentionVersion={contrat.mentionVersion}
                  plafondProbant={contrat.plafondProbant}
                  libelleBouton="Signer mon contrat de travail"
                  labelSignature="Signature du salarié"
                  signerAction={signerContratTravailFormateurAction}
                />
              </div>
            ))}
          </section>
        )}

        {lettres.length === 0 ? (
          contrats.length === 0 && <RienASigner statut={statut} />
        ) : (
          <section className="efc-bloc space-y-4">
            <h2 className="text-fg-muted efc-surt text-xs font-semibold tracking-wide uppercase">
              Lettres de mission
            </h2>
            <p className="text-fg-soft text-sm leading-relaxed">
              La lettre de mission fixe le périmètre de votre intervention, votre rémunération et
              vos engagements de confidentialité. Elle porte deux signatures : la vôtre et celle de
              l&apos;organisme.
            </p>
            {lettres.map((lettre) => (
              <div key={lettre.documentGenereId} className="space-y-1">
                <p className="text-fg-muted text-xs">
                  {/* Une lettre-CADRE ne se rattache pas à une session : elle
                    s'annonce par sa période, sinon le formateur signerait un
                    mandat sans savoir ce qu'il couvre. */}
                  {lettre.estCadre
                    ? `Lettre-cadre — ${lettre.periodeLisible ?? "période non renseignée"}`
                    : `${lettre.sessionTitre} · ${lettre.sessionNumero}`}
                </p>
                {/* 🔴 `D4-1-A` (2026-08-20) — `urlPiece` : le formateur signait une
                  lettre qu'il ne pouvait NI LIRE NI RECEVOIR, en scellant une
                  mention qui affirme le contraire. La route de lecture vérifie
                  le MÊME mandat que la signature — `estMandataireDeLaLettre`,
                  la fonction elle-même, pas une règle qui lui ressemble. */}
                <SignatureDocument
                  documentGenereId={lettre.documentGenereId}
                  titrePiece="Lettre de mission"
                  numero={lettre.numero}
                  parties={lettre.parties}
                  peutAgir={lettre.peutAgir}
                  motifBlocage={lettre.motifBlocage}
                  urlPiece={`/api/formateur/lettre-mission/${lettre.documentGenereId}`}
                  mentions={lettre.mentions}
                  mentionVersion={lettre.mentionVersion}
                  plafondProbant={lettre.plafondProbant}
                  libelleBouton="Signer la lettre de mission"
                  labelSignature="Signature du formateur"
                  signerAction={signerLettreMissionFormateurAction}
                />
              </div>
            ))}
          </section>
        )}

        {/* Les deux activités, nommées pour ce qu'elles sont. */}
        <section className="efc-activites mt-10 grid gap-4 sm:grid-cols-2">
          <CarteActivite
            href={FORMATEUR_SESSIONS_PATH}
            titre="Mes formations"
            detail="Les formations de groupe auxquelles vous êtes affecté : journées et feuilles d’émargement."
          />
          <CarteActivite
            href={`${FORMATEUR_BASE_PATH}/seances`}
            titre="Accompagnements individuels"
            detail="Le suivi une personne à la fois, séance après séance. Sans rapport avec les formations de groupe."
          />
        </section>
      </HabillageC>
    </CoquilleFormateur>
  );
}

/**
 * La phrase d'accueil, en une seule fonction.
 *
 * Deux compteurs, quatre cas. Les concaténer à la volée dans le JSX produisait
 * « 0 document attend votre signature » ou une phrase orpheline sans verbe :
 * les pluriels français ne survivent pas à une interpolation improvisée.
 */
function resume(aSigner: number, aTraiter: number): string {
  const signature =
    aSigner === 0
      ? null
      : aSigner === 1
        ? "un document attend votre signature"
        : `${aSigner} documents attendent votre signature`;
  const sessions =
    aTraiter === 0
      ? null
      : aTraiter === 1
        ? "un point est à traiter sur vos formations"
        : `${aTraiter} points sont à traiter sur vos formations`;

  if (signature === null && sessions === null) return "Rien ne vous attend.";
  const phrase = [signature, sessions].filter((p): p is string => p !== null).join(", et ");
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
}

function CarteActivite({ href, titre, detail }: { href: string; titre: string; detail: string }) {
  return (
    <Link
      href={href}
      className="bg-paper shadow-card hover:shadow-elevated group efc-activite block rounded-xl p-5 transition-all duration-200 hover:-translate-y-0.5"
    >
      <p className="text-mocha font-serif text-base font-semibold">{titre}</p>
      <p className="text-fg-soft mt-2 text-sm leading-relaxed">{detail}</p>
      <p className="text-terracotta mt-3 text-sm group-hover:underline">Ouvrir</p>
    </Link>
  );
}

function RienASigner({ statut }: { statut: string | null }) {
  return (
    <div className="bg-paper shadow-card efc-vide rounded-xl p-8 text-center">
      <span className="bg-sage-soft text-sage mx-auto mb-4 flex size-12 items-center justify-center rounded-full">
        <CircleCheckBig className="size-6" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <p className="text-mocha font-serif text-lg font-semibold">Rien à signer</p>
      <p className="text-fg-soft mx-auto mt-2 max-w-sm text-sm leading-relaxed">
        {phraseRienASigner(statut)}
      </p>
    </div>
  );
}
