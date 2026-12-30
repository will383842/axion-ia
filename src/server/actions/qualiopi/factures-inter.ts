/**
 * Qualiopi — Server Action : facture PAR INSCRIPTION (inter-entreprises, R-INTER).
 *
 * genererFactureParInscriptionAction : émet une facture pour UN participant d'une
 * session inter-entreprises, selon SON financement (override inscription) et SON
 * payeur. Distincte de la facture session-level (intra, financements.ts).
 *
 * TVA : régime dérivé de la config (`regime_tva`, défaut assujetti — cf.
 * legal/tva.ts) ; la mention n'est jamais codée en dur. Numéro séquentiel
 * AXI-FACT-YYYY-NNN.
 *
 * RBAC : `requireHabilitation("facturer")`. L'action alloue un numéro de la
 * série légale et crée une pièce opposable au payeur — c'est l'acte `facturer`
 * du SSOT. Elle était gardée par `requireAdminWrite`, qui autorise `editor`,
 * contre la doctrine écrite du dépôt (`_guards.ts:48-50`). Garde :
 * `factures-inter.spec.ts`.
 */

"use server";

import {
  devisDuClientDansLeurDelai,
  refusPaiementDevis,
} from "@/server/qualiopi/devis/retractation/garde-paiement";
import { numeroEssai } from "@/server/qualiopi/essai/numerotation";
import { estInscriptionReelle } from "@/server/qualiopi/essai/perimetre";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHabilitation, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { withNumberRetry } from "@/server/qualiopi/numbering/retry";
import { nextNumero } from "@/server/qualiopi/numbering/allocate";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { champsIdentiteManquants } from "@/server/qualiopi/documents/conformite";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import {
  nomOpcoDuClient,
  referenceOpcoDuClient,
} from "@/server/qualiopi/financements/opco-referentiel";
import {
  computeTotauxFacture,
  regimeTvaDepuisConfig,
  TAUX_TVA_STANDARD,
  type RegimeTva,
} from "@/server/qualiopi/legal/tva";
import {
  resolveEnrollmentFinancement,
  destinataireFacture,
  checkFactureParInscription,
} from "@/server/qualiopi/financements/inter-entreprises";
import { avecFichesSurvivantes } from "@/server/qualiopi/crm/fiche-survivante";
import { refusEntrepriseManquante } from "@/server/qualiopi/inscriptions/inscriptions-du-client";
import { calculerEcheanceFacture } from "@/server/qualiopi/financements/conditions-client";
import { NOM_ENTREPRISE_SANS_RAISON_SOCIALE } from "@/server/qualiopi/financements/destinataire-facture";
import {
  emettreFaitFacture,
  transactionFaitFacturation,
} from "@/server/partners-sync/producteurs/facturation";
import { retenirFacturationSession } from "@/server/qualiopi/financements/verrou-facture-session";
import {
  REFUS_EMISSION_EN_COURS,
  SELECT_REMPLACANTE,
  facturesVivantesDeLaPlace,
  refusFactureGlobale,
  refusSessionReportee,
  retenirSession,
  verrouillerInscription,
} from "@/server/qualiopi/sessions/reaffectation";

type ActionResult<T> = { data: T } | { error: string };

/** Relu sous verrou, l'état ne permet plus l'émission. Le message est affiché tel quel. */
class EmissionRefusee extends Error {}

const refusDejaFacturee = (vivantes: ReadonlyArray<{ numero: string }>): string =>
  `Cette inscription est déjà facturée (${vivantes.map((f) => f.numero).join(", ")}). ` +
  "Pour refacturer, annulez d'abord cette facture par un avoir total (hors geste commercial).";

const schema = z.object({ enrollmentId: z.string().uuid() });

/**
 * Prochain numéro de la série `AXI-FACT-YYYY-NNN` sur `factures_formation`.
 * Le dénominateur était correct (filtré par préfixe) ; la mécanique ne l'était
 * pas — un `count()` recule dès qu'une facture disparaît de la série.
 */
async function genererNumeroFacture(annee: number): Promise<string> {
  return nextNumero("facture", annee, (prefixe) =>
    prisma.factureFormation.findMany({
      where: { numero: { startsWith: prefixe } },
      select: { numero: true },
    }),
  );
}

export async function genererFactureParInscriptionAction(
  input: z.infer<typeof schema>,
): Promise<ActionResult<{ id: string; numero: string }>> {
  // Acte ENGAGEANT : émission d'une facture de formation (série AXI-FACT).
  const session = await requireHabilitation("facturer");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: parsed.data.enrollmentId },
    select: {
      id: true,
      estTestInterne: true,
      statut: true,
      financementType: true,
      clientId: true,
      numeroDossierOpco: true,
      edofVerifieAt: true,
      ftDispositif: true,
      montantHtCents: true,
      trainee: { select: { nom: true, prenom: true } },
      client: {
        select: {
          raisonSociale: true,
          siret: true,
          adresse: true,
          opco: true,
          opcoIdentifie: true,
          // Conditions de paiement du payeur (F61) — sert à poser l'échéance.
          delaiPaiementJours: true,
        },
      },
      session: {
        select: {
          id: true,
          devisId: true,
          statut: true,
          sessionRemplacement: SELECT_REMPLACANTE,
          estTestInterne: true,
          interEntreprises: true,
          financementType: true,
          clientId: true,
          numeroDossierOpco: true,
          edofVerifieAt: true,
          ftDispositif: true,
          montantHtCents: true,
          opcoSubrogation: true,
          titreSession: true,
          client: {
            select: {
              raisonSociale: true,
              siret: true,
              adresse: true,
              opco: true,
              opcoIdentifie: true,
              delaiPaiementJours: true,
            },
          },
        },
      },
    },
  });

  if (!enrollment) return { error: "Inscription introuvable" };
  if (!enrollment.session.interEntreprises) {
    return {
      error: "Session non inter-entreprises : utiliser la facturation au niveau session.",
    };
  }

  const reportee = refusSessionReportee(enrollment.session);
  if (reportee !== null) return { error: reportee };

  // Sans employeur, la facture serait adressée au client de la SESSION, donc à une autre entreprise.
  // CPF et France Travail n'en ont pas besoin. Un particulier qui paie lui-même (constat #5, plus
  // bas) porte sa propre fiche client : seule l'ABSENCE de fiche est refusée, jamais une fiche sans
  // raison sociale.
  const refusEmployeur = refusEntrepriseManquante(enrollment.session, [enrollment], {
    memeSortis: true,
  });
  if (refusEmployeur !== null) {
    return {
      error: `${refusEmployeur.motif} Si la personne paie elle-même, choisissez sa propre fiche client comme payeur.`,
    };
  }

  // Le n° de dossier et l'OPCO de la session sont ceux de SON client : ils ne valent que pour lui
  // (fiches fusionnées comprises), jamais pour un salarié d'une autre entreprise.
  const fiches = await avecFichesSurvivantes({
    interEntreprises: true,
    clientId: enrollment.session.clientId,
    enrollments: [{ clientId: enrollment.clientId }],
  });
  if (!fiches.ok) return { error: fiches.motif };
  const payeurEstLeClient =
    fiches.session.clientId !== null &&
    fiches.session.enrollments[0]?.clientId === fiches.session.clientId;

  const resolved = resolveEnrollmentFinancement(enrollment, {
    interEntreprises: true,
    financementType: enrollment.session.financementType,
    clientId: enrollment.session.clientId,
    numeroDossierOpco: payeurEstLeClient ? enrollment.session.numeroDossierOpco : null,
    edofVerifieAt: enrollment.session.edofVerifieAt,
    ftDispositif: enrollment.session.ftDispositif,
    montantHtCents: enrollment.session.montantHtCents,
  });

  const readiness = checkFactureParInscription(resolved, {
    opcoSubrogation: enrollment.session.opcoSubrogation,
  });
  if (!readiness.ok) return { error: `Facture impossible : ${readiness.raison}` };

  // 🔴 Anti-DOUBLE ÉMISSION : une place qui porte une facture vivante n'en reçoit pas une seconde
  // (chacune consomme un NUMÉRO LÉGAL et facturerait le participant deux fois). Annulée, ou
  // couverte par un avoir d'annulation total, elle laisse la place refacturable.
  // Ce premier contrôle évite un travail inutile ; celui qui FAIT FOI est refait plus bas, dans la
  // transaction et sous le verrou de l'inscription : deux clics simultanés y passent un par un.
  const dejaFacturee = await facturesVivantesDeLaPlace(prisma, enrollment.id);
  if (dejaFacturee.length > 0) return { error: refusDejaFacturee(dejaFacturee) };

  // 🔴 La subrogation décide de QUI est facturé, pas seulement de qui paie.
  // Sans elle, l'OPCO rembourse son adhérent : la facture va à l'entreprise.
  const destinataire = destinataireFacture(resolved.financementType, {
    opcoSubrogation: enrollment.session.opcoSubrogation,
  });
  // Jamais de repli sur le client de la session : c'est une autre entreprise.
  const payeur = enrollment.client;
  const traineeNom = `${enrollment.trainee.prenom} ${enrollment.trainee.nom}`;

  let destinataireNom = "À compléter";
  let destinataireSiret: string | undefined;
  let destinataireAdresse: string | undefined;
  if (destinataire === "opco") {
    // Libellé, pas slug : c'est le nom du destinataire imprimé sur la facture.
    // Cette branche est déjà gardée par `destinataire === "opco"` juste au-dessus.
    // Règle unique (lot A7a) : le premier client qui NOMME un OPCO, payeur d'abord. Le client de la
    // session ne sert de repli que s'il est l'employeur ; sinon, l'OPCO d'un autre serait facturé.
    const porteurOpco = [payeur, payeurEstLeClient ? enrollment.session.client : null].find(
      (c) => referenceOpcoDuClient(c) !== null,
    );
    if (!porteurOpco) {
      return {
        error:
          `Facture impossible : l'OPCO de ${payeur?.raisonSociale ?? "l'entreprise"} n'est pas ` +
          "renseigné. Indiquez-le sur sa fiche client, puis recommencez.",
      };
    }
    destinataireNom = nomOpcoDuClient(porteurOpco);
  } else if (destinataire === "stagiaire") {
    destinataireNom = traineeNom;
  } else if (destinataire === "france_travail") {
    destinataireNom = "France Travail";
  } else {
    destinataireNom = payeur?.raisonSociale ?? NOM_ENTREPRISE_SANS_RAISON_SOCIALE;
    destinataireSiret = payeur?.siret ?? undefined;
    destinataireAdresse = payeur?.adresse ?? undefined;
  }

  // ⚠️ NOTE (constat #5, NON corrigé ici — risque de régression) : pour un
  // financement `direct`/`mixte`, `destinataireFacture` renvoie « entreprise » même
  // pour un PARTICULIER en auto-financement (sans employeur). Un garde-fou « refuser
  // si pas de raison sociale » bloquait donc à tort une facture nominative légale.
  // Le vrai correctif est dans le MAPPING `destinataireFacture` (distinguer un
  // particulier auto-financé → destinataire « stagiaire ») — arbitrage métier/juriste,
  // pas un simple garde. Voir _AUDIT/QUALIOPI-RESTE-WILL-2026-07-24.md.

  // Garde-fou conformité : facture inter illégale si identité OF incomplète.
  const identite = await getOrganismeIdentite();
  const manquants = champsIdentiteManquants(identite, "facture");
  if (manquants.length > 0) {
    return {
      error: `Identité de l'organisme incomplète (${manquants.join(", ")}). Renseignez ces valeurs dans les paramètres Qualiopi avant de facturer.`,
    };
  }

  const annee = new Date().getFullYear();
  const lignes = [
    {
      designation: `Formation « ${enrollment.session.titreSession} » — participant ${traineeNom}`,
      quantite: 1,
      prixUnitaireHtCents: resolved.montantHtCents,
    },
  ];

  // Régime de TVA (config, évolutif) + ventilation HT/TVA/TTC. Snapshot facture.
  const regimeTvaConfig = await getQualiopiConfig("regime_tva");
  const regimeTva: RegimeTva = regimeTvaDepuisConfig(regimeTvaConfig);
  const tauxStandard = (await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
  const totaux = computeTotauxFacture(lignes, regimeTva, tauxStandard);

  // ── Émission explicite + échéance ────────────────────────────────────────
  //
  // 🔴 Ce chemin n'écrivait NI `statut`, NI `emiseAt`, NI `echeanceAt`. La ligne
  // retombait donc sur le défaut du schéma — `brouillon` — tout en ayant déjà
  // consommé un NUMÉRO LÉGAL de la série `AXI-FACT-YYYY-NNN`, en bloquant toute
  // réémission (« cette inscription est déjà facturée ») et en annonçant à
  // l'admin « Facture X générée ». Une facture émise de fait, parquée dans un
  // statut de brouillon : invisible de la balance âgée, du prévisionnel, du cron
  // de retard et donc de toute relance.
  //
  // Pourquoi émettre ICI plutôt que de laisser le brouillon à
  // `emettreFactureBrouillon` : ce dernier RÉALLOUE un numéro à l'émission. Un
  // vrai brouillon porte pour cela un provisoire `BROUILLON-<uuid>` (cf.
  // plan-recurrent.ts) ; celui-ci porte un numéro de série définitif. Le faire
  // passer par l'émission générique le renumérerait et laisserait un TROU dans
  // la séquence — exactement la rupture de continuité que le CGI 242 nonies A
  // interdit. On aligne donc l'état de la ligne sur ce que le reste du code et
  // l'interface affirment déjà : elle est émise.
  //
  // L'échéance suit le délai du PAYEUR (celui dont l'identité est imprimée sur
  // la facture), avec repli sur les 30 j par défaut. Sans elle, la facture reste
  // hors du circuit de recouvrement quel que soit son statut.
  const emiseAt = new Date();
  const echeanceAt = calculerEcheanceFacture(emiseAt, payeur?.delaiPaiementJours ?? null);

  let created: { id: string; numero: string };
  try {
    created = await withNumberRetry(async () => {
      // QNC L02 — inscription ou session d'ESSAI : numéro hors suite légale.
      const numero = estInscriptionReelle(enrollment)
        ? await genererNumeroFacture(annee)
        : numeroEssai("facture");
      // INT-T05 : l'émission et `facture.emise` vivent et meurent ensemble.
      return transactionFaitFacturation(
        prisma,
        async (tx) => {
          // Jamais pendant une émission GLOBALE de la même session : chacune lirait « rien d'émis ».
          if (!(await retenirFacturationSession(tx, enrollment.session.id))) {
            throw new EmissionRefusee(REFUS_EMISSION_EN_COURS);
          }
          // La session AVANT l'inscription : même ordre que le retour en intra, sinon les deux
          // s'interbloquent (la clé étrangère de la facture demande aussi la session).
          const sessionActuelle = await retenirSession(tx, enrollment.session.id);
          const actuelle = await verrouillerInscription(tx, enrollment.id);
          // La facture est écrite d'après une lecture faite plus haut : place, session et employeur
          // doivent être toujours les mêmes, sinon la facture de l'un suivrait la place de l'autre.
          if (actuelle === null || actuelle.sessionId !== enrollment.session.id) {
            throw new EmissionRefusee(
              "Cette place vient de changer de session. Rechargez la page, puis relancez la facture.",
            );
          }
          if (sessionActuelle?.interEntreprises !== true) {
            throw new EmissionRefusee(
              "Cette session vient de repasser en intra-entreprise : utilisez la facturation au niveau session.",
            );
          }
          const reporteeDepuis = refusSessionReportee(sessionActuelle);
          if (reporteeDepuis !== null) throw new EmissionRefusee(reporteeDepuis);
          if (actuelle.clientId !== enrollment.clientId) {
            throw new EmissionRefusee(
              "L'entreprise de cette place vient de changer. Rechargez la page, puis relancez la facture.",
            );
          }
          // Le numéro alloué plus haut n'est qu'un « prochain numéro » lu : refuser ici n'en
          // consomme aucun et ne laisse pas de trou dans la série.
          const vivantes = await facturesVivantesDeLaPlace(tx, enrollment.id);
          if (vivantes.length > 0) throw new EmissionRefusee(refusDejaFacturee(vivantes));
          const globale = await refusFactureGlobale(tx, enrollment.session.id, {
            employeur: actuelle.clientId,
            destinataire,
          });
          if (globale !== null) throw new EmissionRefusee(globale);
          // Délai des devis : celui de la session, puis ceux de l'entreprise qui paie.
          const refusDelai =
            (await refusPaiementDevis(enrollment.session.devisId, tx)) ??
            (await devisDuClientDansLeurDelai(actuelle.clientId, tx))[0];
          if (refusDelai !== undefined && refusDelai !== null) {
            throw new EmissionRefusee(refusDelai.message);
          }
          const creee = await tx.factureFormation.create({
            data: {
              numero,
              sessionId: enrollment.session.id,
              enrollmentId: enrollment.id,
              destinataire,
              destinataireNom,
              ...(destinataireSiret !== undefined ? { destinataireSiret } : {}),
              ...(destinataireAdresse !== undefined ? { destinataireAdresse } : {}),
              montantHtCents: resolved.montantHtCents,
              tvaExoneree: totaux.totalTvaCents === 0,
              regimeTva,
              montantTvaCents: totaux.totalTvaCents,
              montantTtcCents: totaux.totalTtcCents,
              lignes: lignes as never,
              subrogation:
                resolved.financementType === "opco" && enrollment.session.opcoSubrogation,
              ...(resolved.numeroDossierOpco !== null
                ? { numeroDossierOpco: resolved.numeroDossierOpco }
                : {}),
              statut: "emise",
              emiseAt,
              echeanceAt,
            },
            select: { id: true, numero: true },
          });
          await emettreFaitFacture(tx, creee.id);
          return creee;
        },
        { toujours: true },
      );
    });
  } catch (err) {
    if (err instanceof EmissionRefusee) return { error: err.message };
    return { error: "Erreur lors de la création de la facture." };
  }

  await logQualiopiActivity({
    action: "qualiopi.facture.par_inscription",
    targetType: "FactureFormation",
    targetId: created.id,
    changes: {
      numero: created.numero,
      enrollmentId: enrollment.id,
      destinataire,
      montantHtCents: resolved.montantHtCents,
    },
    session,
  });

  return { data: { id: created.id, numero: created.numero } };
}
