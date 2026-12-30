/**
 * Qualiopi — PRODUCTEURS de pièces documentaires (couche SERVICE, S5).
 *
 * ## Pourquoi ce module existe
 *
 * Jusqu'au 2026-08-26, la construction des données de chaque pièce vivait DANS
 * les Server Actions de `actions/qualiopi/documents.ts` — un fichier
 * `"use server"` gardé par `requireAdminWrite`, donc inatteignable depuis un
 * worker BullMQ (`headers()` lève hors requête HTTP, cf.
 * `workers-no-guarded-actions.spec.ts`). Le worker `qualiopi-documents-worker`
 * a besoin des MÊMES constructions : les recopier aurait créé un jumeau qui
 * diverge au premier correctif (le motif payé 9 fois sur 11 au cahier D3).
 *
 * Les corps sont donc EXTRAITS ici, et les actions délèguent : garde admin +
 * validation + journal côté action, données + rendu + `generateDocument` ici.
 * Une seule construction par type de pièce, deux appelants.
 *
 * ⚠️ PAS de directive `"use server"` ici — ce module est un service serveur nu,
 * exactement comme `attestation-service.ts`. L'ajouter en ferait des endpoints
 * publics sans auth.
 */

import { lireEtatDevis } from "@/server/qualiopi/devis/retractation/garde-paiement";
import React from "react";
import {
  modaliteLabel,
  modaliteLabelLower,
} from "@/server/qualiopi/documents/libelles-enumerations";
import { prisma } from "@/lib/prisma";
import { generateDocument } from "@/server/qualiopi/documents/documents-service";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { ACOMPTE_DEFAUT_PERCENT } from "@/server/qualiopi/documents/acompte-defaut";
import { readFormationForDocs } from "@/server/qualiopi/formations/formation-snapshot";
import {
  normaliserLibelles,
  normaliserObjectifsPedagogiques,
} from "@/server/qualiopi/formations/objectifs";
import { resolvePrincipalTrainerId } from "@/server/qualiopi/trainers/session-formateurs";
import { ecartEffectif, mentionStagiaires } from "@/server/qualiopi/documents/stagiaires-nommes";
import {
  LIEU_DOCUMENT_SELECT,
  refusEmissionLieu,
  resolveLieuConvocation,
  resolveLieuDocument,
} from "@/server/qualiopi/lieu/resolve-lieu-document";
import {
  calculerAcompte,
  PLAFOND_ACOMPTE_PARTICULIER_PCT,
} from "@/server/qualiopi/financements/acompte";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { pedagogieActivePour } from "@/server/qualiopi/pedagogie/interrupteur";
import {
  montantPrisEnChargeCents,
  resteAChargeCents,
} from "@/server/qualiopi/financements/prise-en-charge-montant";
import {
  nomOpcoDuClient,
  referenceOpcoDuClient,
  type OpcoClient,
} from "@/server/qualiopi/financements/opco-referentiel";
import {
  debutDuJourDeParis,
  libelleJourLimite,
  validerSeuil,
  type ParametresClauseConditionSuspensiveOpco,
  type SeuilConditionSuspensive,
} from "@/server/qualiopi/financements/condition-suspensive";
import { lireModulesProgramme } from "@/server/qualiopi/documents/programme-modules";
import { construireTirageEmargement } from "@/server/qualiopi/documents/emargement-tirage";

// Gabarits PDF
import { ConventionPdf } from "@/server/qualiopi/documents/templates/convention";
import { ConventionTripartitePdf } from "@/server/qualiopi/documents/templates/convention-tripartite";
import { ContratFormationPdf } from "@/server/qualiopi/documents/templates/contrat-formation";
import { ConvocationPdf } from "@/server/qualiopi/documents/templates/convocation";
import { PositionnementPdf } from "@/server/qualiopi/documents/templates/positionnement";
import { GrilleEvaluationPdf } from "@/server/qualiopi/documents/templates/grille-evaluation";
import { SatisfactionPdf } from "@/server/qualiopi/documents/templates/satisfaction";
import { ReglementInterieurPdf } from "@/server/qualiopi/documents/templates/reglement-interieur";
import { LivretAccueilPdf } from "@/server/qualiopi/documents/templates/livret-accueil";
import { getFormationV2 } from "@/content/formations/catalog-v2";
import { qrDataUrl } from "@/server/qualiopi/documents/qr";
import { modaliteVisio } from "@/server/qualiopi/convocation-v2/decision";
import { lireInterrupteurQualiopi } from "@/server/qualiopi/socle/interrupteurs";
import { lienVisioRemis } from "@/server/qualiopi/lieu/format-lieu";
import { REGLEMENT_INTERIEUR_VERSION } from "@/content/reglement-interieur-version";
import { ProgrammeFormationPdf } from "@/server/qualiopi/documents/templates/programme-formation";
import { OrganisationActionPdf } from "@/server/qualiopi/documents/templates/organisation-action";
import { KitOpcoPdf } from "@/server/qualiopi/documents/templates/kit-opco";
import {
  estInscriptionActive,
  inscriptionsActives,
} from "@/server/qualiopi/inscriptions/inscriptions-actives";
import {
  inscriptionsDuClient,
  prixDuClientCents,
  refusAucunSalarie,
  refusEntrepriseManquante,
  type RefusInscriptions,
} from "@/server/qualiopi/inscriptions/inscriptions-du-client";
import { avecFichesSurvivantes } from "@/server/qualiopi/crm/fiche-survivante";
import { metadataPerimetre } from "@/server/qualiopi/financements/perimetre-entreprise";
import { prixDeSiegeCents } from "@/server/qualiopi/financements/inter-entreprises";
import {
  dureeReferenceHeures,
  minutesSuiviesPresence,
} from "@/server/qualiopi/evaluations/heures-suivies";
import { CertificatRealisationPdf } from "@/server/qualiopi/documents/templates/certificat-realisation";
import {
  chargerDossierPretADeposer,
  type DossierPretADeposer,
} from "@/server/qualiopi/financements/dossier-pret-a-deposer-lecture";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers partagés (déplacés depuis actions/qualiopi/documents.ts — une seule
// implémentation, réimportée par le fichier d'actions)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ce que porte la ligne « Date d'évaluation » d'une grille NON ENCORE remplie.
 *
 * 🔴 Jusqu'au 2026-09-17, cette ligne imprimait `session.dateDebut` — la date
 * de DÉBUT DE SESSION — dans tous les cas, y compris quand une évaluation
 * existait avec sa propre date. Une date fausse sur une pièce remise au
 * stagiaire, et indiscernable d'une vraie : c'est le repli silencieux qui est
 * le défaut, pas seulement la mauvaise colonne.
 */
export const DATE_EVALUATION_NON_RENSEIGNEE =
  "Non évaluée à ce jour — à renseigner le jour de l'évaluation";

export function formatDate(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateFr(d: Date): string {
  return d.toLocaleDateString("fr-FR");
}

// Source unique : `libelles-enumerations.ts` (réexportées pour les appelants existants).
export { modaliteLabel, modaliteLabelLower };

/**
 * Nom du formateur principal d'une session. FK `formateurPrincipalId` prioritaire
 * (fiable, écrite par l'assignation), repli sur le Json `coFormateurs` (legacy),
 * puis `fallback` (raison sociale).
 */
/**
 * Ce qu'on ecrit a la ligne « Formateur / Formatrice » quand PERSONNE n'est
 * affecté.
 *
 * 🔴 D9 — la raison sociale de l'organisme y était imprimée. Sur une convocation
 * et sur une grille d'évaluation, la ligne s'appelle « Formateur / Formatrice » :
 * y mettre « Axion-IA OU » affirme qu'une personne morale a animé la session.
 * C'est faux, et c'est faux sur une pièce que l'auditeur lit.
 *
 * Pire sur la grille : le nom est repris dans le bloc de SIGNATURE (« Nom : … »).
 * Nommer l'organisme y fabrique un signataire qui n'existe pas.
 *
 * ⚠️ Ce repli ne vaut PAS partout. Sur le livret d'accueil, le même nom alimente
 * « Contact pédagogique › Nom / Prénom » : la raison sociale y est LÉGITIME —
 * l'organisme est bien le contact quand aucun formateur n'est encore désigné.
 * Un repli uniforme aurait corrigé deux pièces et cassé la troisième.
 */
export const FORMATEUR_A_DESIGNER = "Formateur à désigner";

export async function resolveFormateurNom(
  input: { formateurPrincipalId: string | null; coFormateurs: unknown },
  fallback: string,
): Promise<string> {
  const principalTrainerId = resolvePrincipalTrainerId(input);
  if (principalTrainerId) {
    try {
      const t = await prisma.trainer.findUnique({
        where: { id: principalTrainerId },
        select: { nom: true, prenom: true },
      });
      if (t) return `${t.prenom} ${t.nom}`.trim();
    } catch {
      // fall through
    }
  }
  const arr = Array.isArray(input.coFormateurs) ? input.coFormateurs : [];
  const premier = arr[0] as { nom?: string; prenom?: string } | undefined;
  if (premier?.nom) {
    return [premier.prenom, premier.nom].filter(Boolean).join(" ");
  }
  return fallback;
}

/** Seule lecture d'`objectifsPedagogiques` à connaître `description` — SSOT. */
export const parseObjectifs = normaliserObjectifsPedagogiques;

export const NIVEAU_LABELS: Record<string, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
  tous_niveaux: "Tous niveaux",
};

/**
 * Libellé de la sanction de l'action (art. L.6353-1 : « modalités de sanction »).
 * ⚠️ On ne promet JAMAIS une certification que l'action ne délivre pas.
 */
export function sanctionLabel(certificationType: string | null): string {
  if (certificationType === "rncp") {
    return "Certification enregistrée au Répertoire national des certifications professionnelles (RNCP).";
  }
  if (certificationType === "rs") {
    return "Certification enregistrée au Répertoire spécifique (RS).";
  }
  return "Attestation de fin de formation mentionnant les objectifs, la nature, la durée de l'action et les résultats de l'évaluation des acquis.";
}

/**
 * Lot 1ter §6 — les trois champs « stagiaires » d'une convention, d'un coup.
 * Écrit une fois : bipartite et tripartite doivent dire EXACTEMENT la même
 * chose des mêmes personnes.
 */
export function mentionsStagiairesDe(session: {
  nbParticipantsPrevus: number;
  enrollments: ReadonlyArray<{
    statut: string;
    trainee: { nom: string; prenom: string; fonction: string | null };
  }>;
}): {
  stagiairesNommes: readonly string[];
  stagiairesADesigner: string | null;
  ecartEffectif: string | null;
} {
  const mention = mentionStagiaires(
    session.enrollments.map((e) => ({
      nom: e.trainee.nom,
      prenom: e.trainee.prenom,
      fonction: e.trainee.fonction,
      statut: e.statut,
    })),
  );
  return {
    stagiairesNommes: mention.nommes,
    stagiairesADesigner: mention.aDesigner,
    ecartEffectif: ecartEffectif({
      prevu: session.nbParticipantsPrevus,
      nomme: mention.effectifNomme,
    }),
  };
}

/**
 * L'effectif, les stagiaires et le prix d'une convention, bipartite ou tripartite.
 *
 * Intra : l'effectif prévu, tous les inscrits et le montant de la session. Inter : les seuls salariés du client. L'effectif
 * prévu est celui de toute la session et n'est ventilé nulle part par entreprise : l'effectif
 * imprimé est donc le nombre de salariés nommés, et il n'y a pas d'écart à dire. Le prix est la
 * somme de leurs sièges.
 */
async function participantsConvention(
  lue: Parameters<typeof refusEntrepriseManquante>[0] & {
    readonly nbParticipantsPrevus: number;
    readonly montantHtCents: number;
    readonly enrollments: ReadonlyArray<
      { readonly id: string } & Parameters<typeof mentionsStagiairesDe>[0]["enrollments"][number] &
        Parameters<typeof prixDuClientCents>[1][number] &
        Parameters<typeof refusEntrepriseManquante>[1][number]
    >;
  },
  raisonSociale: string,
): Promise<
  | {
      ok: true;
      prixHtCents: number;
      champs: ReturnType<typeof mentionsStagiairesDe> & { effectif: number };
      /** Inter : l'entreprise et les inscriptions nommées, à figer sur la pièce. */
      perimetre?: Record<string, unknown>;
    }
  | RefusInscriptions
> {
  const fiches = await avecFichesSurvivantes(lue);
  if (!fiches.ok) return fiches;
  const { session } = fiches;
  const prixHtCents = prixDuClientCents(session, session.enrollments);
  if (!session.interEntreprises) {
    return {
      ok: true,
      prixHtCents,
      champs: { effectif: session.nbParticipantsPrevus, ...mentionsStagiairesDe(session) },
    };
  }
  const refus = refusEntrepriseManquante(session, session.enrollments);
  if (refus !== null) return refus;
  const siens = inscriptionsDuClient(session, session.enrollments, session.clientId).filter((e) =>
    estInscriptionActive(e.statut),
  );
  if (siens.length === 0) return refusAucunSalarie(raisonSociale);
  return {
    ok: true,
    prixHtCents,
    champs: {
      effectif: siens.length,
      ...mentionsStagiairesDe({ nbParticipantsPrevus: siens.length, enrollments: siens }),
    },
    // L'identifiant d'ORIGINE du client, comme en colonne : la fusion se résout à la lecture.
    ...(lue.clientId !== null ? { perimetre: metadataPerimetre(lue.clientId, siens) } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Contrat de résultat commun
// ─────────────────────────────────────────────────────────────────────────────

export type ResultatProduction =
  | {
      ok: true;
      documentId: string;
      numero: string;
      /** Informations annexes utiles au journal de l'appelant. */
      details?: Record<string, unknown>;
      /** Avertissement non bloquant à remonter à l'admin (ex. médiation absente). */
      avertissement?: string;
    }
  | {
      ok: false;
      motif: string;
      /** Le même refus sans nom de personne, quand `motif` en porte : à journaliser à sa place. */
      motifJournal?: string;
    };

export interface OptionsProduction {
  /** Régénération motivée = RECTIFICATION, pas duplicata (cf. documents-service). */
  rectificationMotif?: string;
  /**
   * Métadonnées de production à figer sur la pièce. Le worker S5 y pose
   * `{ genereParWorker: true, jalon }` : la pièce dit dans quelles conditions
   * elle est née, et le registre distingue un clic d'un automatisme.
   */
  metadata?: Record<string, unknown>;
  /**
   * Chantier QNC, L05 — version du TEXTE de la convocation et du livret
   * (`qualiopi.convocation_v2.actif`). Absent : le texte actuel, inchangé.
   * Ignorée par les autres producteurs.
   */
  versionTexte?: 1 | 2;
}

/** Les options de production, complétées du périmètre de la pièce (rien à ajouter en intra). */
function avecPerimetre(
  opts: OptionsProduction | undefined,
  perimetre: Record<string, unknown> | undefined,
): OptionsProduction | undefined {
  if (perimetre === undefined) return opts;
  return { ...opts, metadata: { ...(opts?.metadata ?? {}), ...perimetre } };
}

function optionsGenerate(opts?: OptionsProduction): {
  rectificationMotif?: string;
  metadata?: Record<string, unknown>;
} {
  return {
    ...(opts?.rectificationMotif !== undefined
      ? { rectificationMotif: opts.rectificationMotif }
      : {}),
    ...(opts?.metadata !== undefined ? { metadata: opts.metadata } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// INT-T65-A — condition suspensive OPCO (commune aux deux conventions)
// ─────────────────────────────────────────────────────────────────────────────

/** Ce que l'écran a fixé quand la case est cochée (déjà validé par zod). */
export interface OptionConditionSuspensiveOpco {
  readonly seuil: SeuilConditionSuspensive;
  /** Jour civil de Paris, « YYYY-MM-DD ». */
  readonly jourLimite: string;
}

interface ConditionPreparee {
  /** Paramètres imprimés par la clause. */
  readonly clause: ParametresClauseConditionSuspensiveOpco;
  /** Colonnes écrites sur la convention (forme d'A02). */
  readonly colonnes: {
    seuilConditionBps: number | null;
    seuilConditionCents: number | null;
    dateLimiteCondition: Date;
  };
  /** Base FIGÉE d'un seuil en pourcentage : le prix HORS TAXES de cette convention. */
  readonly metadata: { prixHtCents: number; opco: string };
}

/**
 * Prépare la condition à partir de l'option de l'écran et du client.
 *
 * 🔴 La clause NOMME l'OPCO du client : sans OPCO identifié sur la fiche, on
 * n'émet pas une convention qui imprimerait « OPCO (à préciser) » sous une
 * condition dont tout dépend.
 *
 * Le prix HORS TAXES est FIGÉ dans la pièce (`metadata.conditionSuspensiveOpco`) :
 * un seuil de 50 % se compare au prix HT de CETTE convention (la convention
 * imprime un total HT ; décision de Williams, « un pourcentage du prix HT, soit
 * un montant HT », correction de la juriste A07, issue 656).
 */
async function preparerConditionSuspensive(
  option: OptionConditionSuspensiveOpco,
  client: OpcoClient,
  montantHtCents: number,
): Promise<{ ok: true; condition: ConditionPreparee } | { ok: false; motif: string }> {
  validerSeuil(option.seuil);
  if (referenceOpcoDuClient(client) === null) {
    return {
      ok: false,
      motif:
        "La condition suspensive nomme l'OPCO du client : renseignez-le sur la fiche client avant de générer la convention.",
    };
  }
  const opco = nomOpcoDuClient(client);
  const dateLimiteCondition = debutDuJourDeParis(option.jourLimite);
  return {
    ok: true,
    condition: {
      clause: { opco, dateLimite: libelleJourLimite(dateLimiteCondition), seuil: option.seuil },
      colonnes: {
        seuilConditionBps: option.seuil.type === "pourcentage" ? option.seuil.bps : null,
        seuilConditionCents: option.seuil.type === "montant" ? option.seuil.cents : null,
        dateLimiteCondition,
      },
      metadata: { prixHtCents: montantHtCents, opco },
    },
  };
}

/** Ce que le journal de génération retient de la condition (sérialisable). */
function detailsCondition(condition: ConditionPreparee): Record<string, unknown> {
  return {
    seuilConditionBps: condition.colonnes.seuilConditionBps,
    seuilConditionCents: condition.colonnes.seuilConditionCents,
    dateLimiteCondition: condition.colonnes.dateLimiteCondition.toISOString(),
    ...condition.metadata,
  };
}

/** Options de `generateDocument` propres à la condition (rien si elle n'est pas posée). */
function optionsCondition(
  condition: ConditionPreparee | null,
  opts?: OptionsProduction,
): {
  conditionSuspensiveOpco?: ConditionPreparee["colonnes"];
  metadata?: Record<string, unknown>;
} {
  if (condition === null) return {};
  return {
    conditionSuspensiveOpco: condition.colonnes,
    metadata: { ...(opts?.metadata ?? {}), conditionSuspensiveOpco: condition.metadata },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Convention de formation (L.6353-1)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireConvention(
  sessionId: string,
  opts?: OptionsProduction & {
    acomptePercent?: number;
    conditionSuspensiveOpco?: OptionConditionSuspensiveOpco;
  },
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      // 🔴 Sans lui, `DocumentGenere.clientId` restait NULL et le lien de
      // signature « client » était refusé. Gardé par refs-circuits.spec.ts.
      clientId: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      modalite: true,
      ...LIEU_DOCUMENT_SELECT,
      nbParticipantsPrevus: true,
      interEntreprises: true,
      financementType: true,
      // Lot 1ter §6 — la convention doit NOMMER les stagiaires.
      enrollments: {
        select: {
          id: true,
          statut: true,
          clientId: true,
          financementType: true,
          montantHtCents: true,
          trainee: { select: { nom: true, prenom: true, fonction: true } },
        },
      },
      montantHtCents: true,
      // Journée IA : la case du devis d'origine (colonne `Devis.journeeIa`), photographiée ici.
      devis: { select: { journeeIa: true } },
      devisId: true,
      formationSnapshot: true,
      formation: {
        select: {
          objectifsPedagogiques: true,
          dureeHeures: true,
          offreSite: { select: { publicViseFr: true } },
        },
      },
      client: {
        select: {
          raisonSociale: true,
          siret: true,
          adresse: true,
          contactNom: true,
          contactEmail: true,
          // INT-T65-A — la clause de condition suspensive nomme l'OPCO.
          opco: true,
          opcoIdentifie: true,
        },
      },
    },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };
  if (!session.client) {
    return { ok: false, motif: "Session sans client — impossible de générer la convention" };
  }
  // 🔴 I17-01 — une convention qui imprimerait l'adresse de l'organisme faute de
  // lieu n'est pas émise : le motif dit quoi saisir.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };
  const participants = await participantsConvention(session, session.client.raisonSociale);
  if (!participants.ok) return participants;

  // Convention v8 — photo du réglage à la génération : sans certification obtenue, la clause
  // financeur, la 5 bis et la ligne Qualiopi ne s'impriment pas, donc la condition suspensive
  // (qui vit dans la 5 bis) ne peut pas être posée. Refus AVANT toute préparation.
  const certifie = isQualiopiCertificationObtenue();
  if (!certifie && opts?.conditionSuspensiveOpco !== undefined) {
    return {
      ok: false,
      motif: "La condition suspensive n'est disponible qu'une fois la certification obtenue.",
    };
  }

  let condition: ConditionPreparee | null = null;
  if (opts?.conditionSuspensiveOpco !== undefined) {
    const preparee = await preparerConditionSuspensive(
      opts.conditionSuspensiveOpco,
      session.client,
      participants.prixHtCents,
    );
    if (!preparee.ok) return preparee;
    condition = preparee.condition;
  }

  // Devis protégé : la convention ne réclame aucun acompte, l'échéancier du devis fait foi.
  const protege = (await lireEtatDevis(session.devisId)).protege;
  const acomptePercent = protege ? 0 : opts?.acomptePercent;

  const identite = await getOrganismeIdentite();
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const objectifs = parseObjectifs(formationDoc.objectifsPedagogiques);

  const doc = await generateDocument({
    type: "convention",
    ...optionsGenerate(avecPerimetre(opts, participants.perimetre)),
    ...optionsCondition(condition, avecPerimetre(opts, participants.perimetre)),
    buildElement: (numero) =>
      React.createElement(ConventionPdf, {
        data: {
          numero,
          client: {
            raisonSociale: session.client!.raisonSociale,
            siret: session.client!.siret ?? "—",
            adresse: session.client!.adresse ?? "—",
            contact: session.client!.contactNom ?? session.client!.contactEmail ?? "—",
          },
          intitule: session.titreSession,
          objectifs: objectifs.length > 0 ? objectifs : [session.titreSession],
          publicVise: session.formation.offreSite.publicViseFr,
          dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          modalite: modaliteLabel(session.modalite),
          lieu: resolveLieuDocument(session, identite),
          ...participants.champs,
          prixHt: participants.prixHtCents / 100,
          // Absent → le gabarit applique `ACOMPTE_DEFAUT_PERCENT`, soit 0
          // depuis le 2026-09-05 : « payable en totalité à réception de
          // facture ». Cf. `acompte-defaut.ts` pour l'arbitrage.
          ...(acomptePercent !== undefined ? { acomptePercent } : {}),
          dateConvention: formatDateFr(new Date()),
          certificationObtenue: certifie,
          ...(session.devis?.journeeIa === true ? { journeeIa: true } : {}),
          ...(condition !== null ? { conditionSuspensiveOpco: condition.clause } : {}),
        },
        // `resolveLieuDocument` (ci-dessus) garde l'identité d'origine ; seul le numéro Qualiopi
        // est vidé tant que la certification n'est pas obtenue.
        identite: certifie ? identite : { ...identite, qualiopi: "" },
      }),
    // `clientId` non-null ici : la garde « Session sans client » a déjà refusé.
    refs: { sessionId, clientId: session.clientId! },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    details: {
      acomptePercent: acomptePercent ?? ACOMPTE_DEFAUT_PERCENT,
      ...(condition !== null ? { conditionSuspensiveOpco: detailsCondition(condition) } : {}),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Convention tripartite (L.6353-1/2 + subrogation OPCO)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireConventionTripartite(
  sessionId: string,
  opts?: OptionsProduction & { conditionSuspensiveOpco?: OptionConditionSuspensiveOpco },
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      clientId: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      modalite: true,
      ...LIEU_DOCUMENT_SELECT,
      nbParticipantsPrevus: true,
      interEntreprises: true,
      financementType: true,
      enrollments: {
        select: {
          id: true,
          statut: true,
          clientId: true,
          financementType: true,
          montantHtCents: true,
          trainee: { select: { nom: true, prenom: true, fonction: true } },
        },
      },
      montantHtCents: true,
      opcoSubrogation: true,
      numeroDossierOpco: true,
      // 🔴 16/08 — `priseEnChargeMontantCents` est un TARIF : son sens dépend de
      // l'unité, et les plafonds le bornent. Sans ces champs, la convention
      // imprimait « 40,00 € » pour un OPCO couvrant 4 480 € (facteur 112).
      priseEnChargeMontantCents: true,
      priseEnChargeUnite: true,
      priseEnChargePlafondFormationCents: true,
      priseEnChargePlafondAnnuelCents: true,
      formationSnapshot: true,
      formation: {
        select: {
          objectifsPedagogiques: true,
          dureeHeures: true,
          offreSite: { select: { publicViseFr: true } },
        },
      },
      client: {
        select: {
          raisonSociale: true,
          siret: true,
          adresse: true,
          contactNom: true,
          contactEmail: true,
          opco: true,
          opcoIdentifie: true,
          opcoNumeroAdherent: true,
        },
      },
    },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };
  if (!session.client) return { ok: false, motif: "Session sans client" };
  // 🔴 I17-01 — pas de lieu qui dise où : pas de convention tripartite.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };
  const participants = await participantsConvention(session, session.client.raisonSociale);
  if (!participants.ok) return participants;

  let condition: ConditionPreparee | null = null;
  if (opts?.conditionSuspensiveOpco !== undefined) {
    const preparee = await preparerConditionSuspensive(
      opts.conditionSuspensiveOpco,
      session.client,
      participants.prixHtCents,
    );
    if (!preparee.ok) return preparee;
    condition = preparee.condition;
  }

  const identite = await getOrganismeIdentite();
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const objectifs = parseObjectifs(formationDoc.objectifsPedagogiques);
  // Libellé, pas slug : la base stocke « akto », la pièce lit « Akto ». Règle
  // unique (lot A7a) : OPCO typé d'abord, ancien texte libre ensuite.
  const nomOpco = nomOpcoDuClient(session.client);
  const numeroPriseEnCharge = session.numeroDossierOpco ?? session.client.opcoNumeroAdherent ?? "—";
  const prixHt = participants.prixHtCents / 100;

  // 🔴 16/08 — le montant pris en charge se CALCULE, il ne se lit pas.
  // `null` = montant NON ÉTABLI : le gabarit le dit, au lieu d'imprimer 0.
  const basePriseEnCharge = {
    priseEnChargeMontantCents: session.priseEnChargeMontantCents,
    priseEnChargeUnite: session.priseEnChargeUnite,
    priseEnChargePlafondFormationCents: session.priseEnChargePlafondFormationCents,
    priseEnChargePlafondAnnuelCents: session.priseEnChargePlafondAnnuelCents,
    dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
    // Inter : les seuls salariés du client ; intra : l'effectif prévu, inchangé.
    nbParticipants: participants.champs.effectif,
  };
  const priseEnChargeCents = montantPrisEnChargeCents(basePriseEnCharge);
  const resteCents = resteAChargeCents(basePriseEnCharge, participants.prixHtCents);

  const doc = await generateDocument({
    type: "convention_tripartite",
    ...optionsGenerate(avecPerimetre(opts, participants.perimetre)),
    ...optionsCondition(condition, avecPerimetre(opts, participants.perimetre)),
    buildElement: (numero) =>
      React.createElement(ConventionTripartitePdf, {
        data: {
          numero,
          client: {
            raisonSociale: session.client!.raisonSociale,
            siret: session.client!.siret ?? "—",
            adresse: session.client!.adresse ?? "—",
            contact: session.client!.contactNom ?? session.client!.contactEmail ?? "—",
          },
          opco: {
            nom: nomOpco,
            numeroPriseEnCharge,
          },
          intitule: session.titreSession,
          objectifs: objectifs.length > 0 ? objectifs : [session.titreSession],
          publicVise: session.formation.offreSite.publicViseFr,
          dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          modalite: modaliteLabel(session.modalite),
          lieu: resolveLieuDocument(session, identite),
          ...participants.champs,
          prixHt,
          montantPrisEnCharge: priseEnChargeCents !== null ? priseEnChargeCents / 100 : null,
          resteAChargeClient: resteCents !== null ? resteCents / 100 : null,
          dateConvention: formatDateFr(new Date()),
          ...(condition !== null ? { conditionSuspensiveOpco: condition.clause } : {}),
        },
        identite,
      }),
    refs: { sessionId, clientId: session.clientId! },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    ...(condition !== null
      ? { details: { conditionSuspensiveOpco: detailsCondition(condition) } }
      : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Contrat de formation professionnelle (particulier / B2C, L.6353-3 à 7)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireContratFormation(
  enrollmentId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction & { mediateurManquant?: boolean }> {
  // ⚠️ MÉDIATION DE LA CONSOMMATION — AVERTISSEMENT, PLUS BLOCAGE (décision
  // Will 2026-07-30). L'obligation L.612-1 C. conso ne disparaît pas, mais elle
  // ne se règle pas dans le code : le contrat sort, l'absence est VISIBLE
  // (avertissement) et TRACÉE (journal côté action). Le gabarit imprime la
  // clause de médiation dès que les deux clés de configuration sont posées.
  const [mediateurNom, mediateurUrl] = await Promise.all([
    getQualiopiConfig("mediateur_consommation_nom"),
    getQualiopiConfig("mediateur_consommation_url"),
  ]);
  const mediateurManquant = !mediateurNom?.trim() || !mediateurUrl?.trim();
  const avertissementMediation = mediateurManquant
    ? "Contrat émis SANS mention de médiation de la consommation : aucun médiateur n'est renseigné. Vendre une formation à un particulier impose d'avoir adhéré à un médiateur agréé CECMC et d'en publier les coordonnées (art. L.612-1 du Code de la consommation). Renseignez « mediateur_consommation_nom » et « mediateur_consommation_url » dans la configuration Qualiopi. Les conventions B2B ne sont pas concernées."
    : undefined;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      trainee: { select: { id: true, nom: true, prenom: true, email: true, telephone: true } },
      session: {
        select: {
          id: true,
          titreSession: true,
          dateDebut: true,
          dateFin: true,
          modalite: true,
          ...LIEU_DOCUMENT_SELECT,
          montantHtCents: true,
          // 🔴 L'assiette de l'acompte est le RESTE À CHARGE, pas le prix total.
          priseEnChargeMontantCents: true,
          opcoSubrogation: true,
          formationSnapshot: true,
          formation: {
            select: {
              objectifsPedagogiques: true,
              dureeHeures: true,
            },
          },
        },
      },
    },
  });
  if (!enrollment) return { ok: false, motif: "Inscription introuvable" };

  const identite = await getOrganismeIdentite();
  const session = enrollment.session;
  const trainee = enrollment.trainee;
  // 🔴 I17-01 — pas de lieu qui dise où : pas de contrat.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const objectifs = parseObjectifs(formationDoc.objectifsPedagogiques);
  const nomPrenom = `${trainee.prenom} ${trainee.nom}`.trim();

  // 🔴 L'acompte ANNONCÉ vient du calcul (`calculerAcompte`, assiette = reste à
  // charge), plus d'un pourcentage recalculé dans le gabarit. Ne lève jamais.
  const acompte = calculerAcompte({
    montantTotalHtCents: session.montantHtCents,
    priseEnChargeCents: session.priseEnChargeMontantCents ?? 0,
    subrogation: session.opcoSubrogation === true,
    // Un contrat individuel n'est pas un dossier CPF.
    cpf: false,
    nature: "particulier",
    tauxAcomptePct: PLAFOND_ACOMPTE_PARTICULIER_PCT,
    // La signature n'a pas encore eu lieu — `new Date()` comme date
    // d'engagement présumée ; `encaissementAutorise` reste l'autorité réelle.
    dateSignature: new Date(),
    dateDebutAction: new Date(session.dateDebut),
    dateFinAction: new Date(session.dateFin),
    nbEcheancesSolde: (await getQualiopiConfig("nb_echeances_solde_defaut")) || 3,
  });

  const doc = await generateDocument({
    type: "contrat",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(ContratFormationPdf, {
        data: {
          numero,
          stagiaire: {
            nomPrenom,
            ...(trainee.email ? { email: trainee.email } : {}),
            ...(trainee.telephone !== null && trainee.telephone !== undefined
              ? { telephone: trainee.telephone }
              : {}),
          },
          intitule: session.titreSession,
          objectifs: objectifs.length > 0 ? objectifs : [session.titreSession],
          dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          modalite: modaliteLabel(session.modalite),
          lieu: resolveLieuDocument(session, identite),
          prixNet: session.montantHtCents / 100,
          // Ce que le système DEMANDERA réellement, pas un plafond recalculé.
          acompteEuros: acompte.acompteCents / 100,
          // ⚠️ On ne garde QUE les échéances du solde : la première ligne de
          // l'échéancier est l'acompte, déjà affiché au-dessus.
          echeancierSolde: acompte.echeancier
            .filter((e) => !e.libelle.startsWith("Acompte"))
            .map((e) => ({
              libelle: e.libelle,
              montantEuros: e.montantCents / 100,
              dueLeLisible: e.dueLe === null ? null : formatDate(e.dueLe),
            })),
          dateContrat: formatDateFr(new Date()),
          // Rien n'est transmis tant qu'aucun médiateur n'est renseigné : le
          // gabarit n'imprime alors aucune clause.
          ...(mediateurManquant
            ? {}
            : {
                mediation: {
                  nom: (mediateurNom as string).trim(),
                  url: (mediateurUrl as string).trim(),
                },
              }),
        },
        identite,
      }),
    // `traineeId` fait partie de l'IDENTITÉ de la pièce (établie PAR stagiaire).
    refs: { sessionId: session.id, traineeId: trainee.id },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    mediateurManquant,
    details: {
      sessionId: session.id,
      ...(mediateurManquant ? { mentionMediationAbsente: true } : {}),
    },
    ...(avertissementMediation ? { avertissement: avertissementMediation } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Convocation (par stagiaire)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireConvocation(
  enrollmentId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      trainee: { select: { id: true, nom: true, prenom: true, entreprise: true } },
      session: {
        select: {
          id: true,
          titreSession: true,
          dateDebut: true,
          dateFin: true,
          modalite: true,
          ...LIEU_DOCUMENT_SELECT,
          formationSnapshot: true,
          // `moyensTechniques` : le matériel déclaré par la FORMATION, repris
          // par la convocation (cf. `ConvocationData.materielAPrevoir`). Lecture
          // live, comme le programme (`produireProgramme`) : les deux pièces
          // disent la même chose.
          formation: { select: { dureeHeures: true, moyensTechniques: true, slug: true } },
          coFormateurs: true,
          formateurPrincipalId: true,
          numeroDossierOpco: true,
          financementType: true,
        },
      },
    },
  });
  if (!enrollment) return { ok: false, motif: "Inscription introuvable" };

  const identite = await getOrganismeIdentite();
  const session = enrollment.session;
  const trainee = enrollment.trainee;
  // 🔴 I17-01 — la convocation annoncerait l'adresse de l'organisme au stagiaire.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const formateurNom = await resolveFormateurNom(
    { formateurPrincipalId: session.formateurPrincipalId, coFormateurs: session.coFormateurs },
    // 🔴 D9 — PAS la raison sociale : cette valeur part a la ligne
    // « Formateur / Formatrice ». Cf. `FORMATEUR_A_DESIGNER`.
    FORMATEUR_A_DESIGNER,
  );

  const nomStagiaire = `${trainee.prenom} ${trainee.nom}`.trim();
  const financement = session.financementType ?? undefined;

  // Horaires réels des journées déclarées — la convocation et la feuille
  // d'émargement doivent dire la même chose (CAA Nantes 20/04/2021).
  const joursConvocation = await prisma.sessionJour.findMany({
    where: { sessionId: session.id },
    select: { heureDebut: true, heureFin: true },
    orderBy: { date: "asc" },
  });
  const plages = [...new Set(joursConvocation.map((j) => `${j.heureDebut}–${j.heureFin}`))];
  const horairesReels =
    plages.length === 0 ? "horaires communiqués par l'organisme" : plages.join(", ");

  const lieuConvocation = resolveLieuConvocation(session, identite);
  const materielAPrevoir = session.formation.moyensTechniques?.trim() ?? "";
  // L05 — texte v2 : l'outil de visioconférence est NOMMÉ sur la pièce, le lien
  // lui-même part par le courriel (ADR 0048 §4.1 : une pièce archivée ne porte
  // pas une clé d'accès). Champ vide : « Lien envoyé avant la formation ».
  const v2 = opts?.versionTexte === 2;
  const visio = modaliteVisio(lienVisioRemis(session));
  const distanciel = session.modalite === "distanciel" || session.modalite === "hybride";

  const doc = await generateDocument({
    type: "convocation",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(ConvocationPdf, {
        data: {
          numero,
          intituleFormation: session.titreSession,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          horaires: horairesReels,
          dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
          modalite: modaliteLabelLower(session.modalite),
          // `undefined` plutôt que « — » : le gabarit masque la ligne.
          ...(lieuConvocation !== undefined ? { lieu: lieuConvocation } : {}),
          nomFormateur: formateurNom,
          contactEmail: identite.email,
          nomStagiaire,
          ...(trainee.entreprise !== null && trainee.entreprise !== undefined
            ? { entreprise: trainee.entreprise }
            : {}),
          ...(financement !== null && financement !== undefined ? { financement } : {}),
          ...(session.numeroDossierOpco !== null && session.numeroDossierOpco !== undefined
            ? { numeroOrdrePriseEnCharge: session.numeroDossierOpco }
            : {}),
          ...(materielAPrevoir !== "" ? { materielAPrevoir } : {}),
          ...(v2
            ? {
                versionTexte: 2 as const,
                ...(getFormationV2(session.formation.slug)?.seminaire === true
                  ? { seminaire: true }
                  : {}),
                ...(distanciel
                  ? {
                      outilVisio: visio.outil,
                      mentionLienVisio:
                        visio.mentionLien ?? "Transmis par courriel avec cette convocation",
                    }
                  : {}),
              }
            : {}),
        },
        identite,
      }),
    // `traineeId` fait partie de l'IDENTITÉ de la pièce (établie PAR stagiaire).
    refs: { sessionId: session.id, traineeId: trainee.id },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero, details: { sessionId: session.id } };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Feuille d'émargement présentiel
// ─────────────────────────────────────────────────────────────────────────────

export async function produireEmargement(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  // Le contenu est construit par `construireTirageEmargement`, partagé avec le
  // TIRAGE à la demande : les deux voies rendent exactement la même feuille.
  // ⚠️ Une session sans journée déclarée est REFUSÉE par le constructeur — une
  // feuille sans horaires réels est insuffisamment probante.
  const tirage = await construireTirageEmargement(sessionId);
  if (!tirage.ok) return { ok: false, motif: tirage.message };

  const doc = await generateDocument({
    type: "emargement",
    ...optionsGenerate(opts),
    buildElement: (numero) => tirage.element(numero),
    refs: { sessionId },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    details: { nbParticipants: tirage.nbParticipants },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Questionnaire de positionnement (support PDF)
// ─────────────────────────────────────────────────────────────────────────────

export async function produirePositionnement(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: { id: true, titreSession: true, dateDebut: true },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };

  const identite = await getOrganismeIdentite();

  const doc = await generateDocument({
    type: "positionnement",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(PositionnementPdf, {
        data: {
          numero,
          intituleFormation: session.titreSession,
          dateSession: formatDate(new Date(session.dateDebut)),
        },
        identite,
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Grille d'évaluation des compétences (ind. 11) — par stagiaire
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Motif de la grille refusée faute de saisie (lot L08). Exporté : le passage
 * horaire de production automatique le reconnaît pour NE PAS le journaliser
 * comme une erreur — attendre la saisie du formateur est l'état normal d'un
 * stagiaire pas encore évalué, pas un échec à relancer chaque heure.
 */
export const MOTIF_GRILLE_ATTEND_SAISIE =
  "Aucune évaluation finale n'est saisie pour ce stagiaire : la grille d'évaluation se produit " +
  "à partir de la saisie du formateur, jamais vierge.";

export async function produireGrilleEvaluation(
  enrollmentId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      estTestInterne: true,
      trainee: { select: { id: true, nom: true, prenom: true } },
      session: {
        select: {
          id: true,
          estTestInterne: true,
          titreSession: true,
          dateDebut: true,
          coFormateurs: true,
          formateurPrincipalId: true,
          formationSnapshot: true,
          formation: { select: { objectifsPedagogiques: true } },
        },
      },
    },
  });
  if (!enrollment) return { ok: false, motif: "Inscription introuvable" };

  const identite = await getOrganismeIdentite();
  const session = enrollment.session;
  const trainee = enrollment.trainee;
  const formateurNom = await resolveFormateurNom(
    { formateurPrincipalId: session.formateurPrincipalId, coFormateurs: session.coFormateurs },
    // 🔴 D9 — PAS la raison sociale : cette valeur part a la ligne
    // « Formateur / Formatrice ». Cf. `FORMATEUR_A_DESIGNER`.
    FORMATEUR_A_DESIGNER,
  );
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const rawObjectifs = parseObjectifs(formationDoc.objectifsPedagogiques);
  const grilleVierge =
    rawObjectifs.length > 0
      ? rawObjectifs.map((libelle) => ({ libelle }))
      : [{ libelle: session.titreSession }];

  // 🔴 La grille lit l'évaluation ENREGISTRÉE quand elle existe (audit
  // 2026-08-03 : elle rendait toujours le formulaire vierge, pendant que
  // l'attestation du même dossier portait « Réussite — score 100 % »).
  const evaluationFinale = await prisma.evaluationAcquis.findFirst({
    where: { enrollmentId, type: "finale" },
    orderBy: { dateEvaluation: "desc" },
    // 🔴 2026-09-17 — `dateEvaluation` était TRIÉE mais pas SÉLECTIONNÉE, et la
    // ligne « Date d'évaluation » de la pièce imprimait `session.dateDebut` :
    // une date fausse sur un document remis au stagiaire et versé au dossier
    // d'audit. La vraie date existait, à un mot du `select`.
    select: { id: true, competences: true, recommandations: true, dateEvaluation: true },
  });

  // 🔴 Lot L08 (O13, `qualiopi.pedagogie.actif`) — la grille naît de la SAISIE.
  // Sans évaluation enregistrée, la grille VIERGE ci-dessous était produite et
  // versée au dossier comme une pièce de preuve : un formulaire, pas un constat.
  // Elle ne l'est plus ; le motif dit où saisir.
  const grilleNaitDeLaSaisie = await pedagogieActivePour({
    estTestInterne:
      enrollment.estTestInterne === true || enrollment.session.estTestInterne === true,
  });
  if (grilleNaitDeLaSaisie && evaluationFinale === null) {
    return { ok: false, motif: MOTIF_GRILLE_ATTEND_SAISIE };
  }

  const competencesEvaluees = Array.isArray(evaluationFinale?.competences)
    ? (evaluationFinale.competences as unknown[]).flatMap((c) => {
        if (c === null || typeof c !== "object") return [];
        const o = c as Record<string, unknown>;
        const libelle = typeof o["libelle"] === "string" ? o["libelle"] : null;
        if (libelle === null || libelle.trim() === "") return [];
        const note = o["note"];
        const observations = o["observations"];
        return [
          {
            libelle,
            ...(note === 1 || note === 2 || note === 3 ? { note } : {}),
            ...(typeof observations === "string" && observations.trim() !== ""
              ? { observations }
              : {}),
          },
        ];
      })
    : [];

  // Repli sur la grille vierge : une évaluation absente doit produire un
  // formulaire imprimable, jamais faire échouer la génération.
  const competences = competencesEvaluees.length > 0 ? competencesEvaluees : grilleVierge;

  // 🔑 Le cas « pas encore évaluée » se DIT, il ne se replie pas. C'est
  // exactement le défaut qu'on répare : `session.dateDebut` était un repli
  // silencieux, indiscernable d'une vraie date d'évaluation. Sur une grille
  // vierge, la ligne annonce ce qu'elle est et reste à compléter à la main.
  const dateEvaluationTexte =
    evaluationFinale?.dateEvaluation != null
      ? formatDate(new Date(evaluationFinale.dateEvaluation))
      : DATE_EVALUATION_NON_RENSEIGNEE;

  const doc = await generateDocument({
    type: "grille_evaluation",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(GrilleEvaluationPdf, {
        data: {
          numero,
          intituleFormation: session.titreSession,
          dateEvaluation: dateEvaluationTexte,
          typeEvaluation: "finale",
          nomFormateur: formateurNom,
          nomStagiaire: `${trainee.prenom} ${trainee.nom}`.trim(),
          competences,
          ...(typeof evaluationFinale?.recommandations === "string" &&
          evaluationFinale.recommandations.trim() !== ""
            ? { recommandations: evaluationFinale.recommandations }
            : {}),
        },
        identite,
      }),
    refs: { sessionId: session.id, traineeId: trainee.id },
  });

  // L'évaluation retient sa grille (colonne `document_id`, jusqu'ici jamais écrite).
  if (grilleNaitDeLaSaisie && evaluationFinale !== null) {
    await prisma.evaluationAcquis.update({
      where: { id: evaluationFinale.id },
      data: { documentId: doc.id },
    });
  }

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Questionnaire de satisfaction (ind. 31) — support PDF
// ─────────────────────────────────────────────────────────────────────────────

export async function produireSatisfaction(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: { id: true, titreSession: true, dateFin: true },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };

  const identite = await getOrganismeIdentite();

  const doc = await generateDocument({
    type: "satisfaction",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(SatisfactionPdf, {
        data: {
          numero,
          intituleFormation: session.titreSession,
          dateSession: formatDate(new Date(session.dateFin)),
        },
        identite,
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. Règlement intérieur
// ─────────────────────────────────────────────────────────────────────────────

export async function produireReglementInterieur(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: { id: true },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };

  const identite = await getOrganismeIdentite();
  // Version du TEXTE, pas date du tirage (2026-10-02) : imprimer la date du
  // jour donnait une « version » différente à chaque exemplaire du même
  // règlement. Même date que la page publique.
  const dateVersion = REGLEMENT_INTERIEUR_VERSION.libelleFr;

  const doc = await generateDocument({
    type: "reglement_interieur",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(ReglementInterieurPdf, {
        data: {
          numero,
          dateVersion,
        },
        identite,
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. Programme de l'action (annexe de la convention, art. R.6351-5)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireProgramme(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      titreSession: true,
      modalite: true,
      formationSnapshot: true,
      ...LIEU_DOCUMENT_SELECT,
      formation: {
        select: {
          titre: true,
          dureeHeures: true,
          objectifsPedagogiques: true,
          programmeDetaille: true,
          methodesPedagogiques: true,
          moyensTechniques: true,
          versionProgramme: true,
          certificationType: true,
          prerequis: true,
          niveau: true,
          accessibleHandicap: true,
          seuilReussitePct: true,
          // 🔴 2026-09-17 — ce champ manquait au `select` ET au type du gabarit.
          // `git log -S"ressourcesPedagogiques"` sur ce fichier et sur
          // `programme-formation.tsx` : zéro résultat — jamais branché, jamais
          // retiré. Pendant ce temps la colonne est REMPLIE : mesuré en
          // production le 2026-09-17, 22 formations sur 22, 0 nulle, 0 vide.
          // Or `audit-dossier.ts:281` présente le programme à l'auditrice comme
          // preuve de l'indicateur 19 (« ressources pédagogiques mises à
          // disposition ») : la pièce ne portait pas la donnée qu'elle prouve.
          //
          // ⚠️ Lecture LIVE assumée : `formationSnapshot` (v1) ne capture pas ce
          // champ. Le figer demanderait un snapshot v2 et ne rétroagirait sur
          // aucune session déjà créée — l'inventaire des moyens mis à
          // disposition n'est pas une clause contractuelle chiffrée.
          ressourcesPedagogiques: true,
          offreSite: { select: { publicViseFr: true } },
        },
      },
    },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };
  // 🔴 I17-01 — le programme imprime aussi le lieu de déroulement.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };

  const identite = await getOrganismeIdentite();
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);
  const objectifs = parseObjectifs(formationDoc.objectifsPedagogiques);
  const modules = lireModulesProgramme(formationDoc.programmeDetaille);

  // Les modalités d'évaluation décrivent le dispositif RÉEL de la plateforme —
  // le seuil de réussite est le seul paramètre variable.
  const seuil = session.formation.seuilReussitePct;
  const modalitesEvaluation =
    `Évaluation des prérequis et du niveau par questionnaire de positionnement avant l'entrée en formation. ` +
    `Évaluation des acquis en fin d'action au regard des objectifs pédagogiques ci-dessus ` +
    `(seuil de réussite : ${seuil} %). ` +
    `Recueil de la satisfaction des participants à l'issue de l'action.`;

  // Le Json n'est pas typé : même normalisation que les objectifs
  // (`{ type, libelle }[]` en production, mais `string[]` et `{ description }[]`
  // existent au catalogue et à la saisie manuelle). Une entrée illisible est
  // écartée plutôt qu'imprimée en « [object Object] ».
  const ressourcesPedagogiques = normaliserLibelles(session.formation.ressourcesPedagogiques);

  const doc = await generateDocument({
    type: "programme",
    ...optionsGenerate(opts),
    identite,
    buildElement: (numero) =>
      React.createElement(ProgrammeFormationPdf, {
        data: {
          numero,
          intitule: formationDoc.titre ?? session.titreSession,
          ...(formationDoc.versionProgramme
            ? { versionProgramme: formationDoc.versionProgramme }
            : {}),
          dateEdition: formatDateFr(new Date()),
          dureeHeures: formationDoc.dureeHeures ?? session.formation.dureeHeures,
          modalite: modaliteLabel(session.modalite),
          lieu: resolveLieuDocument(session, identite),
          publicVise: session.formation.offreSite.publicViseFr,
          prerequis: session.formation.prerequis,
          niveau: NIVEAU_LABELS[session.formation.niveau] ?? session.formation.niveau,
          accessibleHandicap: session.formation.accessibleHandicap,
          objectifs,
          modules,
          methodesPedagogiques:
            formationDoc.methodesPedagogiques ?? session.formation.methodesPedagogiques,
          ...(session.formation.moyensTechniques
            ? { moyensTechniques: session.formation.moyensTechniques }
            : {}),
          // Rien à imprimer → la section entière est OMISE côté gabarit. Un
          // titre suivi de rien se lit comme une ressource manquante, pas comme
          // une absence de ressource : sur une pièce probante, la différence
          // compte.
          ...(ressourcesPedagogiques.length > 0 ? { ressourcesPedagogiques } : {}),
          modalitesEvaluation,
          sanction: sanctionLabel(formationDoc.certificationType),
          ...(identite.referentHandicapEmail
            ? { referentHandicapEmail: identite.referentHandicapEmail }
            : {}),
        },
        identite,
      }),
    refs: { sessionId },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    details: { source: formationDoc.source, nbModules: modules.length },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 11. Organisation de l'action (art. R.6351-5, ind. 9 et 12)
// ─────────────────────────────────────────────────────────────────────────────

export async function produireOrganisationAction(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      numero: true,
      titreSession: true,
      modalite: true,
      dateDebut: true,
      dateFin: true,
      dureeReelleHeures: true,
      nbParticipantsPrevus: true,
      ...LIEU_DOCUMENT_SELECT,
      formation: { select: { dureeHeures: true } },
      formateurPrincipal: { select: { prenom: true, nom: true } },
      jours: {
        orderBy: { date: "asc" },
        select: {
          date: true,
          heureDebut: true,
          heureFin: true,
          horairesConfirmes: true,
          trainer: { select: { prenom: true, nom: true } },
        },
      },
    },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };
  // 🔴 I17-01 — l'organisation de l'action imprime aussi le lieu de déroulement.
  const refusLieu = refusEmissionLieu(session);
  if (refusLieu !== null) return { ok: false, motif: refusLieu };

  const identite = await getOrganismeIdentite();

  const formateurPrincipal = session.formateurPrincipal
    ? `${session.formateurPrincipal.prenom} ${session.formateurPrincipal.nom}`
    : "";

  const jours = session.jours.map((j) => ({
    date: formatDate(j.date),
    heureDebut: j.heureDebut,
    heureFin: j.heureFin,
    horairesConfirmes: j.horairesConfirmes,
    formateur: j.trainer ? `${j.trainer.prenom} ${j.trainer.nom}` : "",
  }));

  // Rythme lisible, calculé depuis le calendrier réel — jamais saisi à la main.
  const nbJours = session.jours.length;
  let rythme: string;
  if (nbJours === 0) {
    rythme = `Du ${formatDate(session.dateDebut)} au ${formatDate(session.dateFin)} (calendrier détaillé non arrêté).`;
  } else if (nbJours === 1) {
    rythme = `1 journée, le ${jours[0]!.date} (${jours[0]!.heureDebut} – ${jours[0]!.heureFin}).`;
  } else {
    const premier = session.jours[0]!.date.getTime();
    const dernier = session.jours[nbJours - 1]!.date.getTime();
    const etendueJours = Math.round((dernier - premier) / 86_400_000) + 1;
    const repartition = etendueJours === nbJours ? "consécutives" : "réparties";
    rythme = `${nbJours} journées ${repartition}, du ${jours[0]!.date} au ${jours[nbJours - 1]!.date}.`;
  }

  const doc = await generateDocument({
    type: "organisation_action",
    ...optionsGenerate(opts),
    identite,
    buildElement: (numero) =>
      React.createElement(OrganisationActionPdf, {
        data: {
          numero,
          intitule: session.titreSession,
          numeroSession: session.numero,
          dateEdition: formatDateFr(new Date()),
          dureeHeures: session.dureeReelleHeures ?? session.formation.dureeHeures,
          modalite: modaliteLabel(session.modalite),
          lieu: resolveLieuDocument(session, identite),
          effectifPrevu: session.nbParticipantsPrevus,
          jours,
          rythme,
          formateurPrincipal,
          ...(identite.referentHandicapEmail
            ? { referentHandicapEmail: identite.referentHandicapEmail }
            : {}),
        },
        identite,
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero, details: { nbJours } };
}

// ─────────────────────────────────────────────────────────────────────────────
// 12. Livret d'accueil stagiaire
// ─────────────────────────────────────────────────────────────────────────────

export async function produireLivretAccueil(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      coFormateurs: true,
      formateurPrincipalId: true,
      formation: { select: { slug: true } },
    },
  });
  if (!session) return { ok: false, motif: "Session introuvable" };

  const identite = await getOrganismeIdentite();

  // Contact pédagogique — formateur principal ou identité OF.
  //
  // ⚠️ D9 — ICI la raison sociale est LÉGITIME, et c'est délibéré : cette valeur
  // alimente « Contact pédagogique › Nom / Prénom », pas une ligne
  // « Formateur / Formatrice ». Quand personne n'est encore désigné, l'organisme
  // EST le contact. Ne pas y propager `FORMATEUR_A_DESIGNER` : le stagiaire se
  // retrouverait sans interlocuteur.
  const formateurNom = await resolveFormateurNom(
    { formateurPrincipalId: session.formateurPrincipalId, coFormateurs: session.coFormateurs },
    identite.raisonSociale,
  );
  const dateVersion = formatDateFr(new Date());
  // L05 — texte v2 : lien et QR code vers /reclamations. Le formulaire en ligne
  // a son propre interrupteur (`qualiopi.reclamations.actif`) ; éteint, le livret
  // donne le repli (e-mail et courrier) au lieu d'annoncer un formulaire absent.
  const v2 = opts?.versionTexte === 2;
  const sessionSeminaire = v2 && getFormationV2(session.formation?.slug ?? "")?.seminaire === true;
  const siteBase = identite.site.replace(/\/+$/, "");
  const qrReclamations =
    v2 && siteBase ? await qrDataUrl(`${siteBase}/reclamations`).catch(() => null) : null;
  // ⚠️ Lu UNE fois, à la production : un livret déjà produit (réutilisé par
  // `pieces.ts`) garde le repli e-mail/courrier si le formulaire s'allume après.
  // La clé `qualiopi.reclamations.actif` est SUPPOSÉE : à aligner avec le lot qui
  // livre ce formulaire.
  const formulaireReclamationActif = v2
    ? (await lireInterrupteurQualiopi("reclamations")) === "actif"
    : false;

  const doc = await generateDocument({
    type: "livret_accueil",
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(LivretAccueilPdf, {
        data: {
          numero,
          contactPedagogique: {
            nomPrenom: formateurNom,
            email: identite.email,
            ...(identite.telephone ? { telephone: identite.telephone } : {}),
          },
          dateVersion,
          ...(v2
            ? {
                versionTexte: 2 as const,
                ...(sessionSeminaire ? { seminaire: true } : {}),
                formulaireReclamationActif,
                ...(qrReclamations !== null ? { qrReclamationsDataUrl: qrReclamations } : {}),
              }
            : {}),
        },
        identite,
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// Kit OPCO (chantier OPCO A6 ; extrait de l'action le 2026-10-04, lot A8)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Kit OPCO VÉRIFIÉ d'une session : ventilation par participant, état RÉEL des
 * pièces de la demande et encart « comment déposer ». Deux appelants : l'action
 * `genererKitOpcoAction` (garde admin, verrou ADR 0060, journal) et l'envoi du
 * dossier à l'entreprise (lot A8), qui part aussi du passage quotidien du worker.
 */
export async function produireKitOpco(
  sessionId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const lue = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      montantHtCents: true,
      priseEnChargeMontantCents: true,
      priseEnChargeUnite: true,
      numeroDossierOpco: true,
      clientId: true,
      interEntreprises: true,
      financementType: true,
      enrollments: {
        where: { ...inscriptionsActives() },
        select: {
          id: true,
          statut: true,
          clientId: true,
          financementType: true,
          montantHtCents: true,
          trainee: { select: { nom: true, prenom: true } },
          session: {
            select: {
              dureeReelleHeures: true,
              formationSnapshot: true,
              formation: { select: { dureeHeures: true } },
            },
          },
        },
      },
      client: {
        select: { raisonSociale: true, opco: true, opcoIdentifie: true },
      },
    },
  });
  if (!lue) return { ok: false, motif: "Session introuvable" };
  const fiches = await avecFichesSurvivantes(lue);
  if (!fiches.ok) return fiches;
  const { session } = fiches;
  // Le kit est remis au client et déposé chez SON OPCO : en inter, ses seuls salariés.
  const refus = refusEntrepriseManquante(session, session.enrollments);
  if (refus !== null) return refus;
  const inscrits = inscriptionsDuClient(session, session.enrollments, session.clientId);
  if (session.interEntreprises && inscrits.length === 0) {
    return refusAucunSalarie(session.client?.raisonSociale ?? "ce client");
  }

  const identite = await getOrganismeIdentite();
  // Même source que l'encart de dépôt : OPCO typé d'abord, texte libre ensuite.
  const nomOpco = nomOpcoDuClient(session.client);
  const numeroDossier = session.numeroDossierOpco ?? "—";
  const baremeCents = session.priseEnChargeMontantCents ?? 0;

  // Ventilation par participant. Intra : le montant de la session partagé entre les inscrits.
  // Inter : ce montant est déjà un prix de SIÈGE, il ne se divise pas.
  const ventilation = inscrits.map((e) => {
    // Durée depuis le snapshot légal (WS5), repli LIVE si legacy.
    const fd = readFormationForDocs(e.session.formationSnapshot, e.session.formation);
    const dureeH = e.session.dureeReelleHeures ?? fd.dureeHeures ?? e.session.formation.dureeHeures;
    const prise = Math.round((baremeCents * dureeH) / 100) * 100;
    const parPart = session.interEntreprises
      ? prixDeSiegeCents(session, e)
      : Math.round(session.montantHtCents / session.enrollments.length);
    const rac = Math.max(0, parPart - prise);
    return {
      nomParticipant: `${e.trainee.prenom} ${e.trainee.nom}`.trim(),
      heuresRealisees: dureeH,
      baremePrisEnChargeHeureCents: baremeCents,
      montantPrisEnChargeCents: prise,
      resteAChargeCents: rac,
    };
  });

  const totalPrisEnCharge = ventilation.reduce((s, v) => s + v.montantPrisEnChargeCents, 0);
  const totalRac = ventilation.reduce((s, v) => s + v.resteAChargeCents, 0);

  // Chantier OPCO A6 — état RÉEL des pièces et encart de dépôt. Lecture
  // impossible → le kit retombe sur la liste fixe, où RIEN n'est coché :
  // jamais une pièce annoncée présente sans l'avoir constatée.
  let pret: DossierPretADeposer | null = null;
  try {
    pret = await chargerDossierPretADeposer(sessionId);
  } catch (err) {
    console.warn("[produireKitOpco] état des pièces illisible (fail-soft)", err);
  }

  const doc = await generateDocument({
    type: "kit_opco",
    // Régénération motivée = RECTIFICATION, pas duplicata (cf. `rectificationMotif`).
    // Périmètre relu avant tout envoi et à chaque téléchargement (`perimetre-entreprise.ts`).
    ...optionsGenerate(
      avecPerimetre(
        opts,
        session.interEntreprises && lue.clientId !== null
          ? metadataPerimetre(lue.clientId, inscrits)
          : undefined,
      ),
    ),
    buildElement: (numero) =>
      React.createElement(KitOpcoPdf, {
        data: {
          numero,
          dateEmission: formatDateFr(new Date()),
          identite,
          nomOpco,
          numeroDossier,
          intituleFormation: session.titreSession,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          ventilation,
          totalPrisEnChargeCents: totalPrisEnCharge,
          totalResteAChargeCents: totalRac,
          ...(pret
            ? {
                pieces: pret.pieces.map((p) => ({
                  libelle: p.libelle,
                  presente: p.presente,
                  detail: p.detail,
                })),
                encartDepot: pret.encart,
              }
            : {}),
        },
      }),
    refs: { sessionId },
  });

  return { ok: true, documentId: doc.id, numero: doc.numero };
}

// ─────────────────────────────────────────────────────────────────────────────
// Certificat de réalisation (R.6313-3 — durée en centièmes)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Certificat de réalisation d'un stagiaire (R.6313-3), GARDES COMPRISES.
 *
 * Lot 8B — la construction et ses gardes sont DESCENDUES de
 * `genererCertificatRealisationAction` (le clic de la console) vers ce service, pour
 * que l'émission automatique de fin de formation (`certificat-auto.ts`) emprunte
 * exactement le même chemin : inscription active, taux de présence MESURÉ, trace
 * vérifiable (signature d'émargement non révoquée ou créneau importé). Une seule
 * garde, deux appelants — jamais de jumelle.
 *
 * ⚠️ DURÉE EN CENTIÈMES OBLIGATOIRE : formatHeuresCentiemes(dureeHeures).
 *    Utilisé par OPCO Atlas. La durée réelle est lue depuis dureeReelleHeures
 *    si disponible, sinon fallback sur la durée de formation prévue.
 *
 * N'envoie rien : la pièce est créée, sa remise reste un geste humain.
 */
export async function produireCertificatRealisation(
  enrollmentId: string,
  opts?: OptionsProduction,
): Promise<ResultatProduction> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      statut: true,
      tauxPresencePct: true,
      trainee: {
        select: {
          id: true,
          nom: true,
          prenom: true,
          fonction: true,
        },
      },
      session: {
        select: {
          id: true,
          titreSession: true,
          dateDebut: true,
          dateFin: true,
          dureeReelleHeures: true,
          // F30 — portée sur le certificat de réalisation (arrêté 21/12/2018).
          modalite: true,
          formationSnapshot: true,
          formation: {
            select: {
              dureeHeures: true,
              titre: true,
            },
          },
          client: {
            select: {
              raisonSociale: true,
              siret: true,
              adresse: true,
            },
          },
        },
      },
      // 🔴 3e relecture A09 — créneaux de présence (minutes réalisées / prévues), lus comme l'attestation.
      presences: {
        select: {
          dureePrevueMinutes: true,
          dureeRealiseeMinutes: true,
          date: true,
          demiJournee: true,
        },
      },
    },
  });
  if (!enrollment) return { ok: false, motif: "Inscription introuvable" };

  // Conformité R.6313-3 : un certificat de réalisation atteste d'heures réellement
  // suivies. Un stagiaire sorti du dispositif ne peut PAS recevoir de certificat.
  //
  // 🔴 2026-08-21 — ce commentaire disait « cohérent avec l'attestation, cf.
  // attestation-service.ts ». Une prière en commentaire pour que deux gardes
  // restent identiques est l'aveu qu'on sait qu'elles vont diverger : les deux
  // écrivaient bien la même règle, mais dans un ORDRE différent, chacune de son
  // côté. Elles appellent maintenant le même prédicat, et la cohérence n'est
  // plus une intention mais un fait.
  if (!estInscriptionActive(enrollment.statut)) {
    return {
      ok: false,
      motif:
        "Certificat refusé : le stagiaire est en abandon/exclu. Aucun certificat de réalisation ne peut être émis (R.6313-3).",
    };
  }

  // 🔴 Constaté EN PRODUCTION le 2026-07-26 — et déjà matérialisé.
  //
  // Le statut d'abandon était la SEULE garde. Plus bas, la durée n'est pondérée
  // par le taux de présence que `if (tauxPresencePct !== null)` : quand le taux
  // est inconnu, le certificat atteste donc la durée PRÉVUE comme si elle avait
  // été réalisée. Rien n'exigeait qu'une seule heure ait été constatée.
  //
  // Ce n'est pas théorique : un `certificat_realisation` a été émis le 22/07 en
  // production alors que `emargement_signatures` comptait ZÉRO ligne. La pièce
  // que l'auditrice contrôle en premier attestait d'heures que rien ne prouvait.
  //
  // R.6313-3 : un certificat de réalisation atteste d'heures RÉELLEMENT suivies.
  // Deux conditions, donc, et elles sont distinctes :
  //   1. le taux de présence doit avoir été MESURÉ — un taux inconnu n'est pas un
  //      taux de 100 % ;
  //   2. il doit reposer sur une TRACE — au moins une signature d'émargement
  //      rattachée à cette inscription. Un taux saisi à la main sans émargement
  //      est une déclaration, pas une preuve, et c'est précisément ce qu'un
  //      contrôle de service fait sanctionne.
  //
  // On refuse plutôt que d'émettre une pièce fausse : un certificat manquant se
  // rattrape en émargeant, un certificat surdéclaré engage l'organisme devant le
  // financeur.
  if (enrollment.tauxPresencePct === null) {
    return {
      ok: false,
      motif:
        "Certificat refusé : le taux de présence n'a pas été calculé. Un certificat de réalisation atteste d'heures réellement suivies (R.6313-3) — il ne peut pas reposer sur la durée prévue.",
    };
  }

  // 🔴 `D2-3-C1` (2026-08-20) — le certificat était STRUCTURELLEMENT impossible
  // pour une session 100 % distancielle.
  //
  // La garde n'acceptait qu'une `EmargementSignature`, écrite par le seul
  // service de signature manuscrite/canvas. L'import d'un relevé de connexion
  // n'en écrit aucune — et le PDF du relevé affirme pourtant, en toutes lettres :
  // « Ce document remplace la feuille d'émargement pour les formations
  // dispensées à distance. »
  //
  // Une session à distance parfaitement menée — CSV de la plateforme importé,
  // taux calculé, relevé archivé avec son empreinte — n'obtenait donc JAMAIS la
  // pièce que l'OPCO exige pour financer. Et le trou n'apparaissait qu'au moment
  // de justifier.
  //
  // ## Ce que la garde exige VRAIMENT, et qui ne change pas
  //
  // 🔑 Une trace VÉRIFIABLE, pas une saisie. C'est le sens de R.6313-3 et des
  // indicateurs 9 et 11 : le taux ne doit pas reposer sur ce qu'un humain a tapé
  // dans une grille.
  //
  // Le relevé de connexion satisfait cette exigence : ses créneaux portent
  // `importId`, c'est-à-dire le rattachement au fichier d'origine, archivé avec
  // son empreinte SHA-256. On peut le rejouer, le recompter, le confronter.
  //
  // ⚠️ `source: "manuel"` reste EXCLU, et c'est tout le propos : une présence
  // saisie à la main n'est pas une trace, quelle que soit la modalité. Accepter
  // n'importe quel `PresenceCreneau` aurait vidé la garde de sa substance —
  // elle aurait continué d'exister en refusant seulement les dossiers vides.
  const signatures = await prisma.emargementSignature.count({
    where: {
      enrollmentId: enrollment.id,
      // 🔴 2026-08-24, cahier D3-4 — `revokedAt: null` MANQUAIT ici.
      //
      // Une signature révoquée est une signature retirée du registre : c'est
      // le geste par lequel on constate qu'une preuve ne vaut pas. Sans ce
      // filtre, révoquer TOUTES les signatures d'une inscription n'empêchait
      // pas d'émettre le certificat de réalisation qu'elles fondaient — la
      // pièce continuait d'affirmer une assiduité que le registre niait.
      //
      // 🔑 Le jumeau le faisait déjà : `emargement/revocation-service.ts`
      // compte les « restantes » avec ce même filtre et remet
      // `emargementSigneAt` à `null` quand il n'en reste aucune. La révocation
      // nettoyait donc partout SAUF dans la garde qui délivre la pièce.
      revokedAt: null,
    },
  });
  const creneauxImportes =
    signatures > 0
      ? 0
      : await prisma.presenceCreneau.count({
          where: {
            enrollmentId: enrollment.id,
            source: { in: ["import_zoom", "import_teams", "import_meet"] },
            // Le rattachement au fichier archivé : c'est LUI qui rend la trace
            // vérifiable. Un créneau `import_*` orphelin ne prouverait rien.
            importId: { not: null },
          },
        });

  if (signatures === 0 && creneauxImportes === 0) {
    return {
      ok: false,
      motif:
        "Certificat refusé : aucune trace vérifiable n'est rattachée à cette inscription — ni signature d'émargement, ni relevé de connexion importé. Le taux de présence doit reposer sur une preuve, pas sur une saisie (R.6313-3, indicateurs 9 et 11).",
    };
  }

  const identite = await getOrganismeIdentite();
  const session = enrollment.session;
  const trainee = enrollment.trainee;
  // Durée + intitulé depuis le snapshot légal (WS5), repli LIVE si legacy.
  const formationDoc = readFormationForDocs(session.formationSnapshot, session.formation);

  // Durée RÉALISÉE PAR CE STAGIAIRE (R.6313-3) : base = durée réelle de la session
  // si déclarée, sinon durée prévue ; puis TOUJOURS pondérée par le taux de présence
  // individuel quand il est connu.
  //
  // 🔴 #2 — avant, la pondération par le taux ne s'appliquait QUE si `dureeReelleHeures`
  // était null : un stagiaire à 50 % d'une session de 16 h réelles obtenait un
  // certificat « 16 h réalisées » (durée SESSION) alors que son attestation portait
  // « 8 h suivies » (durée INDIVIDUELLE). Deux pièces du même dossier divergeaient, et
  // le certificat SUR-DÉCLARAIT les heures à l'OPCO. Les deux mesurent désormais les
  // heures réellement suivies par le bénéficiaire = taux × (durée réelle ?? prévue).
  // 🔴 4e relecture A09 — même repli que l'attestation (`dureeReferenceHeures`).
  const baseDuree = dureeReferenceHeures({
    dureeReelleHeures: session.dureeReelleHeures,
    dureeSnapshotHeures: formationDoc.dureeHeures,
    dureeCatalogueHeures: session.formation.dureeHeures,
  });
  let dureeHeures = baseDuree;
  if (enrollment.tauxPresencePct !== null) {
    // 🔴 3e relecture A09 — MÊME calcul que l'attestation du même stagiaire
    // (`heures-suivies.ts`) : proportion des minutes réalisées sur les minutes
    // prévues des créneaux, sinon taux, sans
    // arrondi à l'heure. 93 % de 7 h donnait « 7,00 » ici et « 6 h 31 » sur
    // l'attestation : la divergence que le commentaire #2 ci-dessus refuse.
    dureeHeures =
      minutesSuiviesPresence(
        { tauxPresencePct: enrollment.tauxPresencePct, creneaux: enrollment.presences },
        baseDuree,
      ) / 60;
  }

  const dirigeant = await getQualiopiConfig("dirigeant_nom");

  const doc = await generateDocument({
    type: "certificat_realisation",
    // Régénération motivée = RECTIFICATION, pas duplicata (cf. `rectificationMotif`).
    ...optionsGenerate(opts),
    buildElement: (numero) =>
      React.createElement(CertificatRealisationPdf, {
        data: {
          numero,
          dateEmission: formatDateFr(new Date()),
          identite,
          ...(dirigeant ? { dirigeant } : {}),
          entreprise: {
            raisonSociale: session.client?.raisonSociale ?? identite.raisonSociale,
            ...(session.client?.siret !== null && session.client?.siret !== undefined
              ? { siret: session.client.siret }
              : {}),
            ...(session.client?.adresse !== null && session.client?.adresse !== undefined
              ? { adresse: session.client.adresse }
              : {}),
          },
          stagiaire: {
            nom: trainee.nom,
            prenom: trainee.prenom,
            ...(trainee.fonction !== null && trainee.fonction !== undefined
              ? { fonction: trainee.fonction }
              : {}),
          },
          // #9 — intitulé de la SESSION (comme convention/convocation/émargement/
          // attestation), pas le titre catalogue : sinon un certificat de
          // réalisation portait un intitulé divergent des autres pièces du dossier.
          intituleAction: session.titreSession ?? formationDoc.titre ?? session.formation.titre,
          dateDebut: formatDate(new Date(session.dateDebut)),
          dateFin: formatDate(new Date(session.dateFin)),
          // ⚠️ dureeHeures en décimal — formatHeuresCentiemes appelé dans le template
          dureeHeures,
          // F30 — modalité réelle de la session. Le modèle annexé à l'arrêté du
          // 21 décembre 2018 distingue présentiel et distanciel, et un contrôle
          // de service fait porte précisément là-dessus. La nature de l'action
          // prend son défaut « action de formation » dans le template.
          modalite: session.modalite,
        },
      }),
    // ⚠️ `traineeId` fait partie de l'IDENTITÉ de la pièce : ces documents sont
    // établis PAR STAGIAIRE. Sans lui, la détection de régénération marquait
    // « copie » toutes les pièces des stagiaires suivants d'une même session.
    refs: { sessionId: session.id, traineeId: trainee.id },
  });

  return {
    ok: true,
    documentId: doc.id,
    numero: doc.numero,
    details: { dureeHeures, sessionId: session.id },
  };
}
