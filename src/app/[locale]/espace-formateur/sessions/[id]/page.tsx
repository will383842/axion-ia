/**
 * Espace formateur collectif — détail d'une formation en LECTURE SEULE.
 *
 * Garde de propriété : `getTrainingSessionForFormateur` retourne `null` si la
 * session n'appartient pas au formateur (par FK principal ou ligne
 * `SessionFormateur`) → 404.
 *
 * ⚠️ POLITIQUE DE CHAMPS STAGIAIRE — non négociable : jamais d'email stagiaire
 * ni de détail chiffré de handicap. On n'affiche que le DRAPEAU
 * « besoin d'adaptation déclaré » (mention sans détail, prédicat partagé de
 * l'indicateur 10 — jamais « handicap », que ce drapeau ne permet pas
 * d'affirmer), l'identité pédagogique minimale et le taux de présence agrégé.
 * C'est volontaire.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { CoquilleFormateur } from "../../_coquille";
import { HabillageFormateurB } from "../../_habillage-b";
import { requireFormateur } from "@/server/formateur/guard";
import { lireFeuilleGroupe } from "@/server/qualiopi/emargement/feuille-groupe";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { chargerEtatVerrou } from "@/server/qualiopi/sessions/verrou-dossier";
import {
  signerPourStagiaireAction,
  contresignerDemiJourneeAction,
} from "@/server/actions/qualiopi/emargement-formateur";
import { EmargementGroupe } from "@/components/espace-formateur/EmargementGroupe";
import { EmargementDemandeContresignature } from "@/components/espace-formateur/EmargementDemandeContresignature";
import {
  BilanFinFormation,
  BilanRemisParUnAutre,
} from "@/components/espace-formateur/BilanFinFormation";
import { EvaluationFinaleFormateur } from "@/components/espace-formateur/EvaluationFinaleFormateur";
import { lireSaisieFormateur } from "@/server/qualiopi/pedagogie/saisie-evaluation-service";
import { lireBilanFormateur } from "@/server/qualiopi/formateurs-independants/bilan-fin-formation/service";
import { contresignaturesAttenduesDuFormateur } from "@/server/qualiopi/emargement/contresignatures-attendues";
import { feuillePapierPossiblePour } from "@/server/qualiopi/emargement/contresignature-service";
import { SignatureDocument } from "@/components/espace-formateur/SignatureDocument";
import { signerReleveFormateurAction } from "@/server/actions/qualiopi/releve-signature";
import { lireEtatSignatureReleve } from "@/server/qualiopi/documents/signature/releve-queries";
import { getTrainingSessionForFormateur } from "@/server/formateur/collectif-queries";
import { lireKitFormateur } from "@/server/formateur/kit-queries";
import {
  lireMissionCourante,
  LIBELLE_STATUT_MISSION,
  MOTIF_REFUS_MIN,
  formulerEffectif,
  refusLibrePour,
} from "@/server/qualiopi/trainers/mission-formateur";
import {
  formulerAdresseComplete,
  formulerContactSurPlace,
  formulerHoraires,
} from "@/server/qualiopi/trainers/convocation-formateur";
import { MissionReponseForm } from "@/components/espace-formateur/MissionReponseForm";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";
import {
  FORMATEUR_SESSIONS_PATH,
  MODALITE_LABELS,
  STATUT_SESSION_LABELS,
  STATUT_INSCRIPTION_LABELS,
  ROLE_FORMATEUR_LABELS,
  libelle,
} from "@/server/formateur/collectif-labels";

import { pageNouvelle } from "@/lib/refonte/choix";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Ma formation · Espace formateur · Axion-IA.com" },
  robots: { index: false, follow: false },
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactElement> {
  const { trainerId } = await requireFormateur();
  const { id } = await params;

  const session = await getTrainingSessionForFormateur(id, trainerId);
  // La garde de propriété passe AVANT toute autre lecture : sinon n'importe quel
  // formateur authentifié fait exécuter une requête complète — noms de tous les
  // inscrits, tous les créneaux — sur n'importe quel identifiant de session.
  if (session === null) notFound();

  // L'instant est résolu UNE fois pour tout le rendu : deux appels séparés
  // pourraient tomber de part et d'autre d'une bascule de demi-journée et
  // afficher un état incohérent.
  const identite = await getOrganismeIdentite();
  const maintenant = new Date();
  const demiJournees = await lireFeuilleGroupe(id, maintenant, identite.raisonSociale, trainerId);
  // 2026-09-15 — la DEMANDE de contresignature, visible en ouvrant la formation.
  // Même bilan que l'e-mail et la fiche session ; appartenance revérifiée dedans.
  const aContresigner = await contresignaturesAttenduesDuFormateur(id, trainerId, maintenant);
  // Vérification 1, V1-C-10 — pas de feuille papier proposée à un indépendant.
  const papierPossible = await feuillePapierPossiblePour(trainerId);
  // Lu APRÈS la garde de propriété, comme tout le reste de cette page.
  const etatReleve = await lireEtatSignatureReleve(id, trainerId);
  // Le kit imprime : null s'il n'est pas encore publie pour cette formation.
  const kit = await lireKitFormateur(id, trainerId);
  // La sollicitation en cours pour CE formateur sur CETTE session — lue après
  // la garde de propriété, avec le seul `trainerId` de la session connectée.
  const mission = await lireMissionCourante(id, trainerId);
  // Lot S2 (S-UX-6) — refus d'un indépendant sans motif exigé (interrupteur).
  const refusLibre = mission !== null && (await refusLibrePour(trainerId));
  // Lots L11b-ux / L11h — la page de la mission (proposition chiffrée,
  // désistement) ; interrupteur `formateurs.choix_cartes` coupé : aucun lien.
  const pageMission = mission !== null && (await interrupteurAllume("choix_cartes"));
  // 🔴 ADR 0060 — dossier clos : le formateur ne fait plus signer À LA PLACE
  // d'un stagiaire (écriture VERROU, refusée par le serveur). Lu APRÈS la garde
  // de propriété. Sa contresignature reste ouverte.
  const verrou = await chargerEtatVerrou(id);
  // Lot G2 — le bilan de fin de formation : `null` (aucun bloc) tant que l'interrupteur
  // `formateurs.bilan_fin_formation` est éteint, pour un salarié, ou avant la fin de la
  // dernière journée. Lu APRÈS la garde de propriété, que le service refait lui-même.
  const bilan = await lireBilanFormateur(id, trainerId, maintenant);
  const paramsRecherche = await searchParams;
  const issueBilan = paramsRecherche["bilan"];
  // Lot L08 — la saisie de l'évaluation finale : `null` (aucun bloc) tant que
  // `qualiopi.pedagogie.actif` est éteint. Lue APRÈS la garde de propriété.
  const saisieEvaluation = await lireSaisieFormateur(id, trainerId);
  const issueEvaluation = paramsRecherche["evaluation"];
  const signaturePourStagiaireFermee =
    verrou !== null && verrou.etat.etat === "clos"
      ? "Le dossier de cette session est clos : vous ne pouvez plus faire signer un stagiaire à sa place. Si une signature manque réellement, prévenez l'organisme, qui peut rouvrir le dossier. Votre contresignature, elle, reste possible."
      : null;

  // 2026-09-03 — le formateur ne voyait que ville et code postal. Il a besoin
  // de TOUT ce qu'il faut pour arriver et entrer : adresse, salle, lien visio,
  // contact sur place, consignes d'accès, horaires, effectif. Chaque ligne
  // s'affiche si elle est renseignée — on n'imprime jamais « — ».
  const adresse = formulerAdresseComplete(session);
  const contact = formulerContactSurPlace(
    session.contactSurPlaceNom,
    session.contactSurPlaceTelephone,
  );
  const horaires = formulerHoraires(session.jours);
  const effectif = formulerEffectif(session.inscrits.length, session.nbParticipantsPrevus);
  const lieu = [session.lieuIntitule, adresse].filter((v): v is string => Boolean(v)).join(", ");
  const sessionAVenir = session.dateDebut.getTime() > new Date().getTime();

  // Refonte 2027 : vue « feuille de route » derrière la clé « espace-formateur ». Mêmes lectures (faites ci-dessus,
  // après la garde de propriété), mêmes composants d'action et mêmes actions serveur.
  if (await pageNouvelle("espace-formateur", "fr")) {
    const { Formation2027 } = await import("./_v2027/Formation");
    return (
      <CoquilleFormateur section="formations">
        <Formation2027
          session={session}
          horaires={horaires}
          lieu={lieu}
          contact={contact}
          effectif={effectif}
          mission={mission}
          refusLibre={refusLibre}
          pageMission={pageMission}
          sessionAVenir={sessionAVenir}
          kit={kit}
          demandeContresignature={<EmargementDemandeContresignature demiJournees={aContresigner} />}
          finFormation={
            bilan !== null && "remisParUnAutre" in bilan ? (
              <BilanRemisParUnAutre message={bilan.message} />
            ) : bilan !== null ? (
              <BilanFinFormation
                sessionId={id}
                vue={bilan}
                issue={typeof issueBilan === "string" ? issueBilan : null}
              />
            ) : null
          }
          evaluation={
            saisieEvaluation !== null ? (
              <EvaluationFinaleFormateur
                sessionId={id}
                vue={saisieEvaluation}
                issue={typeof issueEvaluation === "string" ? issueEvaluation : null}
              />
            ) : null
          }
          emargement={
            demiJournees === null ? (
              <p>Feuille d&apos;émargement indisponible.</p>
            ) : (
              <EmargementGroupe
                sessionId={id}
                demiJournees={demiJournees}
                signerAction={signerPourStagiaireAction}
                contresignerAction={contresignerDemiJourneeAction}
                signaturePourStagiaireFermee={signaturePourStagiaireFermee}
                contresignaturePapierPossible={papierPossible}
              />
            )
          }
          releve={
            etatReleve !== null ? (
              <SignatureDocument
                documentGenereId={etatReleve.documentGenereId}
                titrePiece="Relevé de connexion"
                numero={etatReleve.numero}
                parties={etatReleve.parties}
                peutAgir={etatReleve.peutAgir}
                mentions={etatReleve.mentions}
                mentionVersion={etatReleve.mentionVersion}
                plafondProbant={etatReleve.plafondProbant}
                libelleBouton="Signer le relevé"
                labelSignature="Signature du formateur"
                signerAction={signerReleveFormateurAction}
              />
            ) : null
          }
        />
      </CoquilleFormateur>
    );
  }

  return (
    <CoquilleFormateur section="formations">
      <HabillageFormateurB />
      <div className="space-y-6">
        <div>
          <Link
            href={FORMATEUR_SESSIONS_PATH}
            className="text-terracotta efb-tp efb-lien efb-lhaut text-xs hover:underline"
          >
            ← Mes formations
          </Link>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-mocha font-serif text-2xl font-semibold">{session.titreSession}</h1>
            <span className="text-fg-muted efb-t text-sm">{session.numero}</span>
          </div>
          <p className="text-fg-muted efb-t mt-1 text-sm">
            {libelle(STATUT_SESSION_LABELS, session.statut)}
          </p>
        </div>

        {/* Demande de contresignature — en tête, avec l'accès direct au geste. */}
        <EmargementDemandeContresignature demiJournees={aContresigner} />

        {/* Lot G2 — « Fin de formation » : évaluer, donner son avis, terminer. */}
        {bilan !== null && "remisParUnAutre" in bilan ? (
          <BilanRemisParUnAutre message={bilan.message} />
        ) : bilan !== null ? (
          <BilanFinFormation
            sessionId={id}
            vue={bilan}
            issue={typeof issueBilan === "string" ? issueBilan : null}
          />
        ) : null}

        {saisieEvaluation !== null ? (
          <EvaluationFinaleFormateur
            sessionId={id}
            vue={saisieEvaluation}
            issue={typeof issueEvaluation === "string" ? issueEvaluation : null}
          />
        ) : null}

        {/* En-tête récapitulatif */}
        <dl className="border-border efb-carte grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-2">
          <div>
            <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
              Dates
            </dt>
            <dd className="text-mocha efb-t mt-1 text-sm">
              Du {dateFmt.format(session.dateDebut)}
              <br />
              au {dateFmt.format(session.dateFin)}
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
              Modalité
            </dt>
            <dd className="text-mocha efb-t mt-1 text-sm">
              {libelle(MODALITE_LABELS, session.modalite)}
            </dd>
          </div>
          {horaires ? (
            <div className="sm:col-span-2">
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Horaires
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm">{horaires}</dd>
            </div>
          ) : null}
          {lieu ? (
            <div className="sm:col-span-2">
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Lieu
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm">{lieu}</dd>
            </div>
          ) : null}
          {session.lieuSalle ? (
            <div>
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Salle
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm">{session.lieuSalle}</dd>
            </div>
          ) : null}
          {session.lieuVisioUrl ? (
            <div className="sm:col-span-2">
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Visioconférence
              </dt>
              <dd className="efb-t mt-1 text-sm">
                <a
                  href={session.lieuVisioUrl}
                  className="text-terracotta efb-lien inline-flex min-h-[24px] items-center break-all hover:underline"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {session.lieuVisioUrl}
                </a>
              </dd>
            </div>
          ) : null}
          {contact ? (
            <div>
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Contact sur place
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm">{contact}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
              Effectif
            </dt>
            <dd className="text-mocha efb-t mt-1 text-sm">{effectif}</dd>
          </div>
          {session.consignesAcces ? (
            <div className="sm:col-span-2">
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Consignes d&apos;accès
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm whitespace-pre-line">
                {session.consignesAcces}
              </dd>
            </div>
          ) : null}
          {session.dureeReelleHeures !== null ? (
            <div>
              <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
                Durée réelle
              </dt>
              <dd className="text-mocha efb-t mt-1 text-sm">{session.dureeReelleHeures} h</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-fg-muted efb-tp text-xs font-medium tracking-wide uppercase">
              Votre rôle
            </dt>
            <dd className="mt-1">
              <span className="bg-sand text-mocha efb-tp efb-pastille inline-block rounded-full px-3 py-1 text-xs font-medium">
                {libelle(ROLE_FORMATEUR_LABELS, session.role)}
              </span>
            </dd>
          </div>
        </dl>

        {/* ── Mission : la réponse du formateur (2026-09-03) ───────────────────
            Une session proposée se confirme ICI aussi, pas seulement par le lien
            de l'e-mail. Tant qu'elle attend, le bloc réclame ; ensuite il dit
            ce qui a été répondu. Rien n'est affiché si aucune sollicitation
            n'a jamais été faite (affectation antérieure à ce chantier). */}
        {mission !== null && mission.statut === "en_attente" && sessionAVenir ? (
          <section className="space-y-3">
            <h2 className="text-mocha efb-tg font-serif text-lg font-semibold">
              Cette mission attend votre réponse
            </h2>
            <MissionReponseForm
              cible={{ missionId: mission.id }}
              resume={`Proposée le ${dateFmt.format(mission.solliciteAt)} comme ${libelle(ROLE_FORMATEUR_LABELS, mission.role).toLowerCase()}. Acceptez-vous d'animer cette session ?${refusLibre ? "" : " Un refus doit être motivé."}`}
              motifMin={MOTIF_REFUS_MIN}
              refusLibre={refusLibre}
            />
          </section>
        ) : mission !== null ? (
          <p className="text-fg-soft efb-t text-sm">
            Mission {LIBELLE_STATUT_MISSION[mission.statut].toLowerCase()}
            {mission.reponduAt !== null ? ` le ${dateFmt.format(mission.reponduAt)}` : ""}.
            {session.convocationJ7EnvoyeeAt !== null
              ? ` Informations pratiques envoyées le ${dateFmt.format(session.convocationJ7EnvoyeeAt)}.`
              : ""}
            {pageMission ? (
              <>
                {" "}
                <Link
                  href={`${FORMATEUR_BASE_PATH}?mission=${mission.id}`}
                  className="text-terracotta efb-lien hover:underline"
                >
                  Voir ma mission
                </Link>
              </>
            ) : null}
          </p>
        ) : null}

        {/* Kit formateur imprimé — la parade quand l'outil tombe en salle */}
        {kit !== null ? (
          <div className="border-border efb-carte rounded-lg border p-4">
            <h2 className="text-mocha efb-tg font-serif text-lg font-semibold">
              Kit formateur imprimé
            </h2>
            <p className="text-fg-muted efb-t mt-1 text-sm">
              Le classeur des plans B : sorties de démonstration, grilles, corrigés et trames. À
              imprimer <strong>avant</strong> la session — c&apos;est ce qui vous reste quand
              l&apos;outil tombe en panne devant la salle.
            </p>
            <p className="text-fg-muted efb-tp mt-2 text-xs">
              Version&nbsp;{kit.version} · {Math.round(kit.sizeBytes / 1024)}&nbsp;Ko
              {kit.publieLe !== null ? ` · publié le ${dateFmt.format(kit.publieLe)}` : ""}
            </p>
            <a
              href={`/api/espace-formateur/kit/${session.id}`}
              className="bg-terracotta efb-t efb-bouton mt-3 inline-block rounded-md px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Télécharger le kit (PDF)
            </a>
            <p className="text-fg-muted efb-tp mt-2 text-xs">
              Les corrigés sont dedans : ne le laissez pas sur la table des stagiaires.
            </p>
          </div>
        ) : null}

        {/* Bandeau de rôle / droit de clôture */}
        <div className="border-border bg-sand efb-t efb-carte rounded-lg border p-4 text-sm">
          <p className="text-mocha">
            Vous consultez cette formation en tant que{" "}
            <strong>{libelle(ROLE_FORMATEUR_LABELS, session.role).toLowerCase()}</strong>.
          </p>
          {session.peutCloturerEmargement === false ? (
            <p className="text-fg-muted mt-2">
              {"Seul le formateur principal peut clôturer l'émargement de cette session."}
            </p>
          ) : null}
        </div>

        {/* Inscrits */}
        <section className="space-y-3">
          <h2 className="text-mocha efb-tg font-serif text-lg font-semibold">
            Participants ({session.inscrits.length})
          </h2>

          {session.inscrits.length === 0 ? (
            <p className="border-border text-fg-muted efb-t rounded-lg border border-dashed p-6 text-center text-sm">
              Aucun participant inscrit à cette session pour le moment.
            </p>
          ) : (
            <>
              {/* Tableau desktop */}
              <div className="border-border efb-carte efb-defil hidden overflow-x-auto rounded-lg border sm:block">
                <table className="efb-t w-full text-left text-sm">
                  <thead>
                    <tr className="border-border text-fg-muted efb-tp border-b text-xs tracking-wide uppercase">
                      <th className="px-4 py-3 font-medium">Participant</th>
                      <th className="px-4 py-3 font-medium">Entreprise</th>
                      <th className="px-4 py-3 font-medium">Fonction</th>
                      <th className="px-4 py-3 font-medium">Présence</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.inscrits.map((p) => (
                      <tr key={p.id} className="border-border border-b last:border-b-0">
                        <td className="text-mocha px-4 py-3">
                          {p.prenom} {p.nom}
                          {p.besoinAdaptationDeclare === true ? (
                            <span className="text-fg-muted efb-tp mt-0.5 block text-xs">
                              besoin d&apos;adaptation déclaré
                            </span>
                          ) : null}
                          {p.mesuresAdaptation !== null ? (
                            <span className="text-fg-muted efb-tp mt-0.5 block text-xs">
                              mesures prévues : {p.mesuresAdaptation}
                            </span>
                          ) : null}
                        </td>
                        <td className="text-mocha px-4 py-3">{p.entreprise ?? "—"}</td>
                        <td className="text-mocha px-4 py-3">{p.fonction ?? "—"}</td>
                        <td className="text-mocha px-4 py-3">
                          {p.tauxPresencePct !== null ? `${p.tauxPresencePct} %` : "—"}
                        </td>
                        <td className="text-mocha px-4 py-3">
                          {libelle(STATUT_INSCRIPTION_LABELS, p.statut)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Cartes mobile */}
              <ul className="efb-liste space-y-3 sm:hidden">
                {session.inscrits.map((p) => (
                  <li
                    key={p.id}
                    className="border-border efb-t efb-carte rounded-lg border p-4 text-sm"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-mocha font-medium">
                        {p.prenom} {p.nom}
                      </span>
                      <span className="text-fg-muted efb-tp text-xs">
                        {libelle(STATUT_INSCRIPTION_LABELS, p.statut)}
                      </span>
                    </div>
                    {p.besoinAdaptationDeclare === true ? (
                      <p className="text-fg-muted efb-tp mt-1 text-xs">
                        besoin d&apos;adaptation déclaré
                      </p>
                    ) : null}
                    {p.mesuresAdaptation !== null ? (
                      <p className="text-fg-muted efb-tp mt-1 text-xs">
                        mesures prévues : {p.mesuresAdaptation}
                      </p>
                    ) : null}
                    <dl className="text-fg-muted efb-tp mt-2 space-y-1 text-xs">
                      <div className="flex gap-2">
                        <dt className="min-w-20">Entreprise</dt>
                        <dd className="text-mocha">{p.entreprise ?? "—"}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="min-w-20">Fonction</dt>
                        <dd className="text-mocha">{p.fonction ?? "—"}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="min-w-20">Présence</dt>
                        <dd className="text-mocha">
                          {p.tauxPresencePct !== null ? `${p.tauxPresencePct} %` : "—"}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Émargement du groupe — pour un stagiaire sans téléphone, ou quand le
          réseau du site client ne permet pas d'ouvrir un lien. Le QR reste
          préférable quand il marche : les stagiaires signent alors en parallèle
          sur leur propre appareil, et l'identification ne repose pas sur le
          formateur. */}
        {/* `id="emargement"` : l'ancre visée par la demande de contresignature —
            dans l'e-mail, en tête de cette page et depuis l'accueil. */}
        <section id="emargement" className="scroll-mt-24 space-y-3">
          <h2 className="text-mocha font-serif text-xl">Émargement</h2>
          <p className="text-mocha efb-t text-sm">
            Faites signer un stagiaire qui n&apos;a pas pu utiliser son lien personnel. Vous
            attestez alors de son identité : votre nom sera enregistré avec la signature. Puis
            contresignez chaque demi-journée : c&apos;est la signature du formateur, exigée en plus
            de celle des stagiaires pour que la feuille soit probante.
          </p>
          {demiJournees === null ? (
            <p className="text-mocha efb-t text-sm">Feuille d&apos;émargement indisponible.</p>
          ) : (
            <EmargementGroupe
              sessionId={id}
              demiJournees={demiJournees}
              signerAction={signerPourStagiaireAction}
              contresignerAction={contresignerDemiJourneeAction}
              signaturePourStagiaireFermee={signaturePourStagiaireFermee}
              contresignaturePapierPossible={papierPossible}
            />
          )}
        </section>

        {/*
        Relevé de connexion FOAD — la pièce du distanciel.
        ⚠️ Rendu SEULEMENT si un relevé a été généré : une session présentielle
        n'en a pas, et afficher un bloc vide laisserait croire à une pièce
        manquante. `null` est le cas NORMAL, pas une erreur.
      */}
        {etatReleve !== null && (
          <section className="space-y-3">
            <h2 className="text-mocha font-serif text-xl">Relevé de connexion</h2>
            <p className="text-mocha efb-t text-sm">
              Le relevé atteste la réalité du distanciel. Il porte deux signatures internes : la
              vôtre et le visa du responsable pédagogique.
            </p>
            <SignatureDocument
              documentGenereId={etatReleve.documentGenereId}
              titrePiece="Relevé de connexion"
              numero={etatReleve.numero}
              parties={etatReleve.parties}
              peutAgir={etatReleve.peutAgir}
              mentions={etatReleve.mentions}
              mentionVersion={etatReleve.mentionVersion}
              plafondProbant={etatReleve.plafondProbant}
              libelleBouton="Signer le relevé"
              labelSignature="Signature du formateur"
              signerAction={signerReleveFormateurAction}
            />
          </section>
        )}
      </div>
    </CoquilleFormateur>
  );
}
