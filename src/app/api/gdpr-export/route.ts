// API /api/gdpr-export — RGPD self-service export (Sprint 24 / D2 + audit B5 2026-05-15).
//
// POST { email, token } : valide token signé HMAC-SHA256 (lib gdpr-token),
// vérifie que l'email du token = l'email du body (anti-replay), rate-limit
// 3/jour/email, retourne JSON avec :
//   - submissions: tous les Submission où contactEmail = email
//   - newsletter: ligne NewsletterSubscriber si elle existe
//   - bookings: les Booking liés via Submission (interventions ferme + cancelled)
//
// **Tables explicitement EXCLUES de l'export (logs techniques RGPD art. 23) :**
//   - generation_logs : audit trail content-gen (provider, model, tokens).
//     Lié à un `job_id` éditorial, jamais à un email visiteur. PII visiteur
//     impossible : les prompts content-gen sont éditoriaux (titres,
//     intent SEO, ville) et passent par le helper `pii-safe` côté Telegram.
//     Cf. politique-confidentialite § « IA générative et transparence ».
//   - cost_ledger : montants USD provider IA + tokens. Aucune PII.
//   - web_vital_samples : RUM agrégé, sessionId anonyme client.
//   - content_gen_jobs : pipeline interne, lié à templates éditoriaux.
//
// 2026-10-07 (Will : « coupe tous les effacements ») : `retention-purge-worker.ts`
// ne purge plus que des tables techniques (generation_logs, web_vital_samples,
// funnel_events, caches du chatbot, file CRM acquittée) ; cost_ledger est conservé.
//
// Le token est obtenu via POST /api/gdpr-export/request {email} qui envoie
// le lien par email (cf. request/route.ts).

import { NextResponse, type NextRequest } from "next/server";
import { exporterCandidaturesPour } from "@/server/careers/candidature-rgpd";
import { trouverDemandesPodcast } from "@/features/podcast-request/rgpd";
import { exporterDemandesTour } from "@/features/tour-de-france/rgpd";
import { decryptPiiObject } from "@/lib/pii-crypto";
import { CLE_IDENTITE, lireIdentiteDetails } from "@/server/contact/identite-contact";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { extractAnswersText } from "@/server/calendly/api";
import { verifyGdprToken } from "@/lib/gdpr-token";
import { propagateGdprToCrm } from "@/server/crm-sync/gdpr";
import { checkRateLimit } from "@/lib/rate-limit";
import { consommerJtiExport } from "@/lib/gdpr-jti";
import { exportKbDataForEmail } from "@/lib/knowledge/rgpd-export";
import { exportChatDataForEmail } from "@/lib/rgpd-export-chat";
import {
  exporterArriveesRendezVousPour,
  exporterDemandesRendezVousPour,
  exporterDossierClientPour,
  noticeExclusionsDossier,
} from "@/lib/rgpd-dossier-client";
import { HORS_COPIE_APPORTEUR } from "@/lib/rgpd-apporteur-tables";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";
import {
  exporterAppelsPour,
  exporterDemandesGardePour,
} from "@/server/equipe/demandes/export-client";
import { exporterGuideReseauPour } from "@/lib/rgpd-guide-reseau";
import { exporterFormateurIndependantPour } from "@/lib/rgpd-formateur-independant";
import { exporterAvisPour } from "@/lib/rgpd-avis";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { ipVisiteurOuNull } from "@/lib/client-ip";
import {
  AVERTISSEMENT_ENVOIS_AUTRE_DEMANDE,
  exporterEmailsNonRanges,
  exporterReponsesEnvoyees,
  exporterReponsesRecues,
} from "@/lib/rgpd-echanges";
import { exporterEnvoisRetenusPour } from "@/server/securite/envois-pieges-lecture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  token: z.string().min(20),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }
  const { email, token } = parsed.data;

  const v = await verifyGdprToken(token);
  if (!v.ok) {
    return NextResponse.json({ ok: false, error: v.reason }, { status: 401 });
  }
  if (v.email !== email) {
    return NextResponse.json({ ok: false, error: "email_mismatch" }, { status: 401 });
  }

  // Rate limit 3/jour/email — APRÈS le contrôle du jeton (comme gdpr-erase) : un faux jeton ne
  // doit pas consommer les essais de la personne.
  const rl = await checkRateLimit(`gdpr:export:${email}`, {
    limit: 3,
    windowSec: 86_400,
    surPanne: "refuser",
  });
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  // Usage unique : le `jti` est consommé après la vérification et AVANT la collecte.
  const usage = await consommerJtiExport(v.jti);
  if (usage === "indisponible") {
    return NextResponse.json({ ok: false, error: "service_indisponible" }, { status: 503 });
  }
  if (usage === "deja_utilise") {
    return NextResponse.json({ ok: false, error: "token_already_used" }, { status: 409 });
  }

  // 🔴 On interroge l'EMPREINTE, jamais `contactEmail`. Cette colonne est
  // chiffrée avec un IV aléatoire : l'égalité SQL qui se trouvait ici ne
  // pouvait JAMAIS correspondre, et l'export art. 15 renvoyait donc une liste
  // VIDE présentée comme complète. Le repli sur `contactEmail` couvre les
  // lignes stockées en clair et celles antérieures au remplissage rétroactif.
  const lookupHash = hashEmailForLookup(email);
  const submissions = await prisma.submission.findMany({
    where: {
      OR: [...(lookupHash ? [{ contactEmailHash: lookupHash }] : []), { contactEmail: email }],
    },
    orderBy: { submittedAt: "desc" },
    select: {
      id: true,
      type: true,
      status: true,
      locale: true,
      companyName: true,
      sector: true,
      contactName: true,
      contactRole: true,
      contactEmail: true,
      contactPhone: true,
      employeesCount: true,
      address: true,
      details: true,
      submittedAt: true,
    },
  });

  // 🔴 `D5-5-02` (2026-08-24) — LES MESSAGES QU'ON VOUS A ENVOYÉS SONT VOS DONNÉES.
  //
  // `email_logs` et `email_outbox` n'étaient ni exportés, ni déclarés dans
  // `excludedTables` — une liste qui se présente pourtant comme la liste
  // exhaustive de ce qui manque. C'est le défaut que le commentaire de `crm`,
  // vingt lignes plus bas, nomme lui-même : « on ne présente JAMAIS un export
  // amputé comme complet ».
  //
  // On exporte le QUOI et le QUAND, pas le corps du message : un envoi groupé
  // peut nommer d'autres personnes, et le corps se reconstitue de toute façon à
  // partir du gabarit. Ce que l'art. 15 doit rendre est « quels messages
  // m'avez-vous adressés, quand, et sont-ils arrivés ».
  //
  // 2026-09-27 — depuis que la COPIE de l'e-mail envoyé est conservée
  // (`email_log_contents`, 12 mois), elle est rendue ici : objet, texte et noms
  // des pièces jointes du message que CETTE personne a reçu, liens personnels
  // masqués. Le texte plutôt que le HTML : c'est la version lisible, et elle
  // porte le même contenu. Une copie conservée et non exportée serait le
  // défaut `D5-5-02` recommencé.
  const [emailsEnvoyes, emailsEnAttente] = await Promise.all([
    prisma.emailLog.findMany({
      where: { recipient: email },
      select: {
        template: true,
        locale: true,
        status: true,
        sentAt: true,
        failedAt: true,
        bounceType: true,
        bouncedAt: true,
        createdAt: true,
        contenu: { select: { subject: true, text: true, attachmentNames: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.emailOutbox.findMany({
      where: { recipient: email, effaceLe: null },
      select: {
        template: true,
        sujet: true,
        statut: true,
        approuveAt: true,
        refuseAt: true,
        envoyeAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const newsletter = await prisma.newsletterSubscriber.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      locale: true,
      status: true,
      source: true,
      confirmedAt: true,
      unsubscribedAt: true,
      consentFormRef: true,
      consentVersion: true,
      // Lot L6 — les champs d'engagement (vides tant qu'aucune lettre ne part)
      // sont des données sur la personne : l'art. 15 les couvre aussi.
      lastSentAt: true,
      lastClickAt: true,
      softBounceCount: true,
      lastSoftBounceAt: true,
      createdAt: true,
    },
  });

  // Lot L6 (relecture du 2026-09-25) — une lecture qui échoue n'est plus
  // avalée en « liste vide » (`.catch(() => [])`) : l'export présenterait
  // comme complet un résultat amputé. L'échec est DIT, dans l'export même.
  const avertissements: string[] = [];
  const ouAvertir = async <T>(nom: string, lecture: Promise<T[]>): Promise<T[]> => {
    try {
      return await lecture;
    } catch {
      avertissements.push(
        `${nom} : lecture impossible au moment de l'export — cette rubrique peut être incomplète. ` +
          "Écrivez à contact@axion-ia.com pour une vérification manuelle.",
      );
      return [];
    }
  };

  // Lot L2 (2026-09-24) — demandes du guide IA : ce qui a été demandé, d'où,
  // quand c'est parti et quand le guide a été ouvert. Le jeton du lien
  // personnel n'est PAS exporté : c'est un secret d'accès, pas une donnée
  // (déclaré dans `excludedTables`).
  const guide = await ouAvertir(
    "guide",
    prisma.guideRequest.findMany({
      where: { email },
      select: {
        aimant: true,
        origine: true,
        source: true,
        locale: true,
        version: true,
        createdAt: true,
        queuedAt: true,
        sentAt: true,
        sendCount: true,
        firstSeenAt: true,
        firstClickAt: true,
        lastClickAt: true,
        derniereDemandeFormulaireAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  );

  // 🔴 `D5-5-03` (2026-08-20) — LES CANDIDATURES ÉTAIENT ABSENTES DE L'EXPORT.
  //
  // Même cause que pour l'effacement : `JobApplication.email` est chiffré avec
  // un IV aléatoire, donc la candidature était INTROUVABLE par son adresse.
  // Elle porte pourtant le CV, la photo et le téléphone — les données les plus
  // sensibles que ce site détienne sur une personne.
  //
  // Le `notice.excludedTables` plus bas énumère ce qui est volontairement hors
  // export, et les candidatures n'y figuraient pas : elles n'étaient donc ni
  // incluses, ni déclarées exclues. Un export qui omet sans le dire se présente
  // comme complet.
  const candidatures = await exporterCandidaturesPour(email);
  // `D5-5-04` — les demandes de podcast manquaient AUX DEUX droits, comme les
  // candidatures avant elles. Un export qui omet une table que le site detient
  // n'est pas un export partiel : c'est une reponse fausse a l'art. 15.
  const podcast = await trouverDemandesPodcast(email);
  // Tour France IA (2026-10-27) : la mini-demande avant la visio, chiffrée à IV aléatoire,
  // retrouvée par l'empreinte de l'adresse (`features/tour-de-france/rgpd.ts`).
  const demandesTour = await exporterDemandesTour(email);
  // Envois de formulaire retenus par le contrôle invisible, gardés à part (journal, chiffrés).
  const envoisRetenus = lookupHash
    ? await ouAvertir("envoisRetenus", (async () => exporterEnvoisRetenusPour(lookupHash))())
    : [];

  // Sprint Correctif S+1 (P0-S1-2) : KB data RGPD art. 15 (bookmarks).
  const kb = await exportKbDataForEmail(email);

  // Données chatbot RGPD art. 15 (T-23) : conversations + messages + escalades.
  const chat = await exportChatDataForEmail(email);

  // Chantier visio (2026-09-29) — le dossier client : sa fiche, ses
  // participations, SES paroles, les faits la concernant (énoncé seul quand
  // un tiers les a dits), ses preuves d'accord, les questions reçues. Rien de
  // ce qui ne concerne que d'autres personnes. Détail et exclusions déclarées
  // dans `src/lib/rgpd-reseau-apporteur.ts`.
  const dossierClient = await exporterDossierClientPour(email);

  // C7a — page et canal d'arrivée de ses rendez-vous (table `rendez_vous_arrivees`, vide tant que
  // l'interrupteur est éteint). Une lecture impossible est DITE, jamais tue.
  const arriveesLues = await exporterArriveesRendezVousPour(email);
  if (arriveesLues === null) {
    avertissements.push(
      "arriveesRendezVous : lecture impossible au moment de l'export — cette rubrique peut être incomplète.",
    );
  }
  const arriveesRendezVous = arriveesLues ?? [];

  // Ce qu'elle a écrit dans le formulaire de rendez-vous (entreprise, « un mot », porte), déchiffré.
  const demandesLues = await exporterDemandesRendezVousPour(email);
  if (demandesLues === null) {
    avertissements.push(
      "demandesRendezVous : lecture impossible au moment de l'export — cette rubrique peut être incomplète.",
    );
  }
  const demandesRendezVous = demandesLues ?? [];

  // Page « Recevoir le guide » (lot S2) : le contact laissé depuis un réseau, prénom déchiffré.
  const guideReseau = await exporterGuideReseauPour(email);
  avertissements.push(...guideReseau.avertissements);

  // RGPD C3 : ce que le régime « garde » des demandes écrit sur la personne (heure de l'appel déclaré, e-mail
  // témoin, créneau ; les colonnes « témoin » et « rien reçu » sont des données anciennes, plus écrites). Ni vérification, ni dérogation, ni apporteur : notes internes et tiers.
  const demandesGarde = await ouAvertir(
    "demandesGarde",
    exporterDemandesGardePour(submissions.map((s) => s.id)),
  );

  // Régime « appel » : ses demandes et les déclarations d'appel qui la concernent (date, moyen, suite, motif,
  // personne jointe, note). Ni l'apporteur, ni `saisi_par`, ni le contrôle : notes internes et tiers.
  const demandesAppel = await ouAvertir(
    "demandesAppel",
    exporterAppelsPour(submissions.map((s) => s.id)),
  );

  // Réseau d'apporteurs (2026-10-05) : le dossier de l'apporteur, ou qui a présenté la personne.
  const reseauApporteurs = await exporterReseauApporteurPour(email);
  for (const nom of reseauApporteurs.apporteur?.autresRubriques.illisibles ?? []) {
    avertissements.push(
      `reseauApporteurs.apporteur.autresRubriques.${nom} : lecture impossible au moment de l'export — cette rubrique peut être incomplète. ` +
        "Écrivez à contact@axion-ia.com pour une vérification manuelle.",
    );
  }

  // Lot 39 — la fiche « Équipe » de l'apporteur (page demandée depuis l'espace) : ce qu'elle dit de la
  // personne, l'état de sa photo, ses accords et la date d'effacement prévue. Ni le chemin du fichier
  // photo (privé), ni l'adresse chiffrée, ni l'empreinte : ce ne sont pas des données de la personne.
  const fichesEquipe = lookupHash
    ? await ouAvertir(
        "fichesEquipe",
        (async () =>
          // Par l'adresse, ET par le dossier apporteur de cette adresse (`apporteurReseauId`) : une fiche reliée
          // au dossier doit sortir même si son empreinte d'adresse a changé ou manque.
          prisma.teamMember.findMany({
            where: {
              OR: [
                { contactEmailHash: lookupHash },
                {
                  apporteurReseauId: {
                    in: (
                      await prisma.apporteurReseau.findMany({
                        where: { emailHash: lookupHash },
                        select: { id: true },
                      })
                    ).map((d) => d.id),
                  },
                },
              ],
            },
            orderBy: { createdAt: "desc" },
            select: {
              category: true,
              status: true,
              firstName: true,
              jobTitle: true,
              bioMd: true,
              languages: true,
              publicationConsentAt: true,
              publicationConsentVersion: true,
              pageClauseAccordAt: true,
              pageClauseAccordVersion: true,
              photoConsentAt: true,
              photoConsentVersion: true,
              photoEtat: true,
              photoValideeAt: true,
              photoRefusMotif: true,
              photoEffaceeAt: true,
              afficherVille: true,
              effacementPrevuAt: true,
              withdrawnAt: true,
              createdAt: true,
              // Ce que la fiche dit encore de la personne : lieu, réponses propres à la catégorie, adresse de la page.
              slug: true,
              locationLabel: true,
              citySlug: true,
              departmentCode: true,
              categoryAnswers: true,
              // Les réponses reçues (texte, version, état). Ni l'empreinte d'IP, ni le navigateur, ni le chemin
              // du fichier photo, ni la note interne de relecture.
              submissions: {
                orderBy: { submittedAt: "desc" },
                select: {
                  questionnaireVersion: true,
                  answers: true,
                  status: true,
                  submittedAt: true,
                  reviewedAt: true,
                },
              },
            },
          }))(),
      )
    : [];

  // A0-01 — l'historique des photos de l'apporteur (déposées, refusées, publiées, retirées) : états, motifs, dates,
  // verdict de l'examen automatique. Ni les octets, ni le chemin de l'original (privé), ni le jeton, ni l'empreinte.
  const photosEquipe = lookupHash
    ? await ouAvertir(
        "photosEquipe",
        (async () => {
          const dossiers = (
            await prisma.apporteurReseau.findMany({
              where: { emailHash: lookupHash },
              select: { id: true },
            })
          ).map((d) => d.id);
          const fiches = (
            await prisma.teamMember.findMany({
              where: {
                OR: [{ contactEmailHash: lookupHash }, { apporteurReseauId: { in: dossiers } }],
              },
              select: { id: true },
            })
          ).map((f) => f.id);
          return prisma.teamMemberPhoto.findMany({
            where: { OR: [{ memberId: { in: fiches } }, { apporteurId: { in: dossiers } }] },
            orderBy: { creeAt: "desc" },
            select: {
              etat: true,
              origine: true,
              format: true,
              largeur: true,
              hauteur: true,
              examenVerdict: true,
              examenCodes: true,
              refusMotif: true,
              raisonNonPublication: true,
              examenModele: true,
              examenAt: true,
              publieeAt: true,
              remplaceeAt: true,
              retireeAt: true,
              retraitOrigine: true,
              retraitMotif: true,
              creeAt: true,
            },
          });
        })(),
      )
    : [];

  // Les invitations au questionnaire de page : par SES fiches ou SON adresse (invitation sans fiche). Dates et état
  // seulement : ni le jeton, ni les empreintes, ni l'adresse chiffrée, ni l'administrateur.
  const invitationsQuestionnaire = lookupHash
    ? await ouAvertir(
        "invitationsQuestionnaire",
        (async () => {
          const dossiers = (
            await prisma.apporteurReseau.findMany({
              where: { emailHash: lookupHash },
              select: { id: true },
            })
          ).map((d) => d.id);
          const fiches = (
            await prisma.teamMember.findMany({
              where: {
                OR: [{ contactEmailHash: lookupHash }, { apporteurReseauId: { in: dossiers } }],
              },
              select: { id: true },
            })
          ).map((f) => f.id);
          return prisma.teamQuestionnaireInvite.findMany({
            where: { OR: [{ emailHash: lookupHash }, { memberId: { in: fiches } }] },
            orderBy: { createdAt: "desc" },
            select: {
              category: true,
              questionnaireVersion: true,
              source: true,
              createdAt: true,
              sentAt: true,
              expiresAt: true,
              firstOpenedAt: true,
              usedAt: true,
              revokedAt: true,
            },
          });
        })(),
      )
    : [];

  // Lot L16a — formateur indépendant : sa fiche, IBAN MASQUÉ, pièces sans
  // octets. `null` tant que `formateurs.dossier_en_ligne` est éteint.
  const formateurIndependant = await exporterFormateurIndependantPour(email);

  // Chantier « Avis » (L12) — vos avis (clients ET collaborateurs, deux listes distinctes) et les
  // invitations à en donner un. Jamais l'adresse chiffrée ni l'empreinte d'IP.
  const avis = await exporterAvisPour(email);
  avertissements.push(...avis.avertissements);

  // Registre de consentements (lot L4) — la PREUVE de ce que la personne a
  // accepté, et quand. Elle fait partie de « toutes les données la concernant ».
  const consentEvents = lookupHash
    ? await prisma.consentEvent.findMany({
        where: { personKey: lookupHash },
        orderBy: { occurredAt: "desc" },
        select: {
          formRef: true,
          consentVersion: true,
          action: true,
          occurredAt: true,
          // L6 — les empreintes font partie de la preuve, donc de ses données :
          // l'IP et l'agent navigateur, tous deux hachés (jamais en clair).
          ipHash: true,
          userAgent: true,
        },
      })
    : [];

  // L6 — liste d'opposition : la seule trace de la personne est l'empreinte
  // de son adresse. Elle lui est rendue avec la date et l'origine.
  const oppositions = lookupHash
    ? await ouAvertir(
        "oppositions",
        prisma.emailOpposition.findMany({
          where: { emailHash: lookupHash },
          select: { emailHash: true, source: true, template: true, createdAt: true },
        }),
      )
    : [];

  // L6 — file vers le CRM : quels événements la concernant sont partis (ou
  // attendent), et quand. La charge elle-même est déclarée dans les exclusions.
  const fileCrm = lookupHash
    ? await ouAvertir(
        "fileCrm",
        prisma.crmSyncOutbox.findMany({
          where: { payload: { path: ["person", "person_key"], equals: lookupHash } },
          select: {
            eventType: true,
            status: true,
            createdAt: true,
            sentAt: true,
            crmResult: true,
          },
          orderBy: { createdAt: "desc" },
        }),
      )
    : [];

  // ART. 15 BI-SYSTÈME (lot L4) — le CRM détient peut-être aussi des données.
  // NON BLOQUANT : s'il ne répond pas, l'export local part quand même. Rendre
  // une réponse partielle vaut infiniment mieux que rendre une erreur.
  const crm = await propagateGdprToCrm({ action: "export", personKey: lookupHash ?? "", email });

  // Activity log RGPD : tracé de l'export self-service
  await prisma.activityLog.create({
    data: {
      adminUserId: null,
      action: "gdpr.export.delivered",
      targetType: "self_service",
      // 🔴 L13 : la cible du journal est une colonne UUID, le `jti` du jeton fait 24 caractères
      // hexadécimaux. L'écrire dans la cible faisait lever Prisma APRÈS la collecte : l'export
      // rendait un 500 sans corps et la personne n'obtenait rien. Le `jti` va dans `changes`.
      changes: {
        jti: v.jti,
        // 🔴 `D5-5-05` — même correctif que sur l'effacement : l'adresse en
        // clair a disparu du journal, qui est désormais conservé cinq ans.
        // `lookupHash` est déjà calculé plus haut pour la recherche.
        emailHash: lookupHash,
        submissionsCount: submissions.length,
        newsletterPresent: !!newsletter,
        kbBookmarksCount: kb.bookmarks.length,
        chatConversationsCount: chat.conversations.length,
        chatEscalationsCount: chat.escalations.length,
        consentEventsCount: consentEvents.length,
        crmStatus: crm.status,
      },
      // Était `x-forwarded-for` BRUT, non découpé : en production, le relais
      // Cloudflare. La preuve porte désormais l'IP du visiteur.
      ipAddress: ipVisiteurOuNull(req.headers),
    },
  });

  // 🔴 `D5-5-02` (2026-08-20) — L'EXPORT ART. 15 RENDAIT DU CHIFFRÉ.
  //
  // `contactName`, `contactEmail` et `contactPhone` reçoivent des valeurs
  // CHIFFRÉES (`enc:v1:iv:ct:tag`, AES-256-GCM) dès que `PII_ENCRYPTION_KEY` est
  // active — le schéma Prisma le dit en toutes lettres. Elles partaient telles
  // quelles dans la réponse.
  //
  // La personne qui exerce son droit d'accès recevait donc, à la place de son
  // nom et de son adresse, une centaine de caractères de charabia. Un export
  // illisible n'est pas un export : l'art. 15 exige une communication
  // « sous une forme concise, transparente, compréhensible » (art. 12.1).
  //
  // 🔑 `decryptPiiObject` existait dans `lib/pii-crypto.ts` — écrit pour
  // exactement ce cas, et utilisé par PERSONNE. C'est le même motif que le
  // webhook de rebonds : la solution était écrite, jamais branchée.
  //
  // ⚠️ `decryptPii` est TOLÉRANT : une valeur sans le préfixe `enc:v1:` est
  // rendue telle quelle. Les enregistrements antérieurs au chiffrement passent
  // donc sans dommage — c'est ce qui permet de brancher la fonction sans
  // migration de données.
  //
  // `details.identite` (civilité, prénom, nom de famille) porte des valeurs
  // chiffrées imbriquées, que `decryptPiiObject` ne parcourt pas : on la
  // remplace par sa lecture déchiffrée (`lireIdentiteDetails`, tolérante).
  const submissionsLisibles = submissions.map((s) => {
    const lisible = decryptPiiObject(s);
    const details = s.details;
    if (
      details &&
      typeof details === "object" &&
      !Array.isArray(details) &&
      CLE_IDENTITE in details
    ) {
      return {
        ...lisible,
        details: { ...details, [CLE_IDENTITE]: lireIdentiteDetails(details) },
      };
    }
    return lisible;
  });

  // `inviteeEmail` est en `@db.Citext` et indexé : la recherche est directe et
  // insensible à la casse, contrairement aux candidatures dont l'adresse est
  // chiffrée avec un IV aléatoire et exige un balayage déchiffrant borné. Aucun
  // plafond ici, donc aucun avertissement de troncature à émettre.
  /**
   * 🔴 ON NE CHERCHE **PAS** L'ADRESSE DANS LA CHARGE BRUTE. Révoqué le
   * 2026-08-31, le jour même où ce chemin avait été élargi — voir le bloc
   * jumeau dans `src/lib/rgpd-erase.ts`, les deux vont ensemble.
   *
   * L'élargissement visait une réservation non enrichie dont la colonne serait
   * nulle pendant que le JSON porterait l'adresse : **0 ligne sur 18** en
   * production, et le cas est structurellement impossible (une capture
   * navigateur ne transporte que deux URI, une ligne enrichie a sa colonne
   * remplie).
   *
   * ⚠️ Ce qu'il ouvrait était réel : `rawPayload` contient `event_guests`. Un
   * invité ajouté par le prospect s'authentifie légitimement — le jeton part à
   * SA propre adresse — et obtenait la fiche complète du prospect : nom,
   * téléphone, notes internes écrites sur lui, et surtout `cancelUrl` /
   * `rescheduleUrl`, des URL-capacités qui annulent le rendez-vous d'autrui
   * **sans aucune authentification**.
   *
   * 🔑 `inviteeEmail` désigne le TITULAIRE, jamais ses invités. Verrou :
   * `src/lib/__tests__/un-invite-ne-voit-pas-la-fiche-du-prospect.spec.ts`.
   */
  const rendezVous = await ouAvertir(
    "rendezVous",
    prisma.calendlyEvent.findMany({
      where: { inviteeEmail: email },
      orderBy: { capturedAt: "desc" },
      select: {
        eventTypeName: true,
        status: true,
        startTime: true,
        endTime: true,
        timezone: true,
        inviteeName: true,
        inviteeEmail: true,
        inviteePhone: true,
        location: true,
        capturedAt: true,
        cancelUrl: true,
        rescheduleUrl: true,
        pageUrl: true,
        // ── Ajoutés le 2026-08-31 ────────────────────────────────────────
        // Ces champs étaient tus alors que la notice d'exclusions plus bas
        // n'en déclarait aucun : l'export se donnait pour « complet sauf la
        // liste ci-dessous » avec une liste incomplète. `notes` est une
        // appréciation écrite SUR la personne : l'article 15 y donne accès,
        // et c'est précisément le genre de champ qu'on n'a pas le droit
        // d'omettre en silence.
        notes: true,
        referrer: true,
        utmSource: true,
        utmMedium: true,
        utmCampaign: true,
        utmContent: true,
        source: true,
        // Les réponses libres au formulaire ne vivent QUE là — aucune colonne
        // ne les porte. Les omettre reviendrait à taire ce que la personne a
        // elle-même écrit.
        rawPayload: true,
        // Le point fait après l'appel (2026-09-27) : sa note est une
        // appréciation écrite sur la personne — même raison que `notes`.
        // 2026-09-28 — `decision` et `noteSur20` : l'issue d'un échange
        // apporteur et sa note /20, appréciations sur la personne.
        suivi: {
          select: {
            issue: true,
            suite: true,
            suiteLe: true,
            note: true,
            decision: true,
            noteSur20: true,
            renseigneLe: true,
          },
        },
      },
    }),
  );

  // 2026-09-27 — les réponses que la personne a envoyées par e-mail à son
  // invitation d'apporteur, relevées dans la boîte Zoho : ce que NOUS en
  // gardons (date, objet, extrait). Par l'empreinte de l'expéditeur, posée à
  // l'enregistrement : c'est la clé que l'effacement utilise aussi.
  // Lot L7 — la personne a droit au texte ENTIER de ses réponses (`corps_chiffre`,
  // déchiffré) et à celles que nous lui avons envoyées (`submission_replies`).
  // Lues par l'empreinte de l'expéditeur ET par les fiches de la personne.
  const idsFiches = submissions.map((s) => s.id);
  const reponsesRecuesLues = await ouAvertir(
    "reponsesRecues",
    prisma.submissionInboundReply.findMany({
      where: {
        OR: [
          ...(lookupHash ? [{ fromEmailHash: lookupHash }] : []),
          ...(idsFiches.length > 0 ? [{ submissionId: { in: idsFiches } }] : []),
        ],
      },
      orderBy: { receivedAt: "desc" },
      select: {
        receivedAt: true,
        fromEmailHash: true,
        subject: true,
        excerpt: true,
        corpsChiffre: true,
        auto: true,
        piecesJointes: true,
      },
    }),
  );
  const reponsesRecues = exporterReponsesRecues(reponsesRecuesLues, lookupHash);
  avertissements.push(...reponsesRecues.avertissements);
  const reponsesEnvoyeesLues =
    idsFiches.length > 0
      ? await ouAvertir(
          "reponsesEnvoyees",
          prisma.submissionReply.findMany({
            where: { submissionId: { in: idsFiches } },
            orderBy: { repliedAt: "desc" },
            select: {
              repliedAt: true,
              sentAt: true,
              toEmail: true,
              subject: true,
              bodyText: true,
              deliveryStatus: true,
              failedAt: true,
              internalNote: true,
              livraisonEvenement: true,
              livraisonLe: true,
              livraisonMotif: true,
            },
          }),
        )
      : [];
  const reponsesEnvoyees = exporterReponsesEnvoyees(reponsesEnvoyeesLues, lookupHash);
  avertissements.push(...reponsesEnvoyees.avertissements);
  // `toEmail` est chiffré sans empreinte : les envois partis depuis la fiche
  // d'une autre demande ne sont pas cherchables (les reçus le sont, par empreinte).
  avertissements.push(AVERTISSEMENT_ENVOIS_AUTRE_DEMANDE);

  // Lot « e-mails non rangés » (2026-12-28) — ses messages que nous gardons sans les avoir rattachés à une
  // fiche, par l'empreinte de l'expéditeur. Lignes mises à l'écart comprises : elles sont toujours détenues.
  const emailsNonRanges = exporterEmailsNonRanges(
    lookupHash
      ? await ouAvertir(
          "emailsNonRanges",
          prisma.emailNonRange.findMany({
            where: { fromEmailHash: lookupHash },
            orderBy: { recuLe: "desc" },
            select: {
              recuLe: true,
              dossier: true,
              adresseChiffree: true,
              nomChiffre: true,
              objetChiffre: true,
              extraitChiffre: true,
              categorie: true,
              destinataire: true,
              aPieceJointe: true,
              traiteLe: true,
              ecarteLe: true,
            },
          }),
        )
      : [],
  );
  avertissements.push(...emailsNonRanges.avertissements);

  return NextResponse.json({
    ok: true,
    exportedAt: new Date().toISOString(),
    email,
    submissions: submissionsLisibles,
    newsletter,
    /** Demandes du guide IA entreprise. */
    guide,
    kb,
    chat,
    /**
     * Dossier client : votre fiche dans l'entreprise, vos rendez-vous, vos
     * paroles, les faits vous concernant, les preuves de votre accord.
     */
    dossierClient,
    /** Page et canal d'arrivée de vos rendez-vous, si vous avez accepté le cookie de provenance. */
    arriveesRendezVous,
    /** Ce que vous avez écrit dans le formulaire de rendez-vous : entreprise, « un mot », porte. */
    demandesRendezVous,
    guideReseau: { contacts: guideReseau.contacts, origines: guideReseau.origines },
    reseauApporteurs,
    /** Le suivi de vos demandes écrites depuis la page d'un collaborateur (dates d'appel, créneau, réponses). */
    demandesGarde,
    /** Vos demandes au régime « appel » et les déclarations d'appel qui les concernent. */
    demandesAppel,
    /** Votre fiche « Équipe » (page demandée depuis l'espace apporteur), si vous en avez une. */
    fichesEquipe,
    /** L'historique de vos photos (états, motifs, dates), sans les fichiers. */
    photosEquipe,
    /** Vos invitations à remplir le questionnaire de page (dates et état), sans le lien. */
    invitationsQuestionnaire,
    ...(formateurIndependant ? { formateurIndependant } : {}),
    /** Vos avis clients, vos avis collaborateurs (séparés) et les invitations à donner un avis. */
    avis: {
      avisClients: avis.avisClients,
      avisCollaborateurs: avis.avisCollaborateurs,
      invitations: avis.invitations,
    },
    consentEvents,
    /** Liste d'opposition : l'empreinte de votre adresse, si vous vous êtes opposé(e). */
    oppositions,
    /** Événements vous concernant transmis (ou à transmettre) à notre outil de suivi client. */
    fileCrm,
    ...(avertissements.length > 0 ? { avertissements } : {}),
    /** Messages qui vous ont été adressés : quoi, quand, et s'ils sont arrivés. */
    emailsEnvoyes,
    /** Messages vous concernant en attente d'envoi ou de validation interne. */
    emailsEnAttente,
    /**
     * Vos réponses par e-mail à nos messages : date, objet, extrait et TEXTE
     * ENTIER déchiffré (pièces jointes : leur nombre seulement, elles ne sont
     * pas copiées). Conservées tant que votre dossier existe, avec une revue au
     * plus tard 3 ans après le dernier échange ; jamais supprimées automatiquement.
     */
    reponsesRecues: reponsesRecues.reponses,
    /** Les réponses que nous vous avons envoyées depuis la console : date, objet, texte, état. */
    reponsesEnvoyees: reponsesEnvoyees.reponses,
    /** Vos messages reçus dans notre boîte et pas encore rattachés à un dossier : date, objet, court extrait. */
    emailsNonRanges: emailsNonRanges.emails,
    candidatures: candidatures.candidatures,
    /** Demandes de tournage de podcast deposees via le formulaire public. */
    podcast: podcast.demandes,
    /** Demandes du Tour France IA (mini-demande faite avant la visio). */
    tourFranceIa: demandesTour,
    envoisRetenus,
    /**
     * Rendez-vous réservés depuis /appel.
     *
     * 🔴 ABSENTS DE CET EXPORT JUSQU'AU 2026-08-28 — et c'est ce qui rendait
     * l'omission fautive plutôt que distraite : la notice ci-dessous ÉNUMÈRE ses
     * exclusions, toutes présentées comme dépourvues de PII visiteur. Cette
     * table n'était ni dans les données rendues, ni dans la liste des
     * exclusions. La personne recevait donc un export qui se donne pour
     * « complet sauf cette liste », avec une liste incomplète.
     *
     * `rawPayload` est volontairement écarté : il contient la charge Calendly
     * brute, dont les réponses libres sont déjà restituées par `reponses`, et il
     * porte des clés techniques internes. `cancelUrl` et `rescheduleUrl` SONT
     * restituées — ce sont les liens de la personne, elle a le droit de les
     * avoir.
     */
    rendezVous: rendezVous.map((r) => ({
      type: r.eventTypeName,
      statut: r.status,
      debut: r.startTime,
      fin: r.endTime,
      fuseau: r.timezone,
      nom: r.inviteeName,
      email: r.inviteeEmail,
      telephone: r.inviteePhone,
      lieu: r.location,
      reserveLe: r.capturedAt,
      lienAnnulation: r.cancelUrl,
      lienReport: r.rescheduleUrl,
      pageOrigine: r.pageUrl,
      // Ajoutés le 2026-08-31 : sélectionnés en base mais jamais rendus, ils
      // étaient invisibles à l'export sans figurer dans les exclusions.
      notesInternes: r.notes,
      siteReferent: r.referrer,
      origineCampagne:
        [r.utmSource, r.utmMedium, r.utmCampaign, r.utmContent].filter(Boolean).join(" / ") || null,
      canalDeCapture: r.source,
      // Restituées avec la MÊME fonction que celle qui les envoie dans l'alerte
      // interne — importée, jamais recopiée : la personne reçoit exactement ce
      // que nous lisons d'elle. Le filtre « question de téléphone » de cette
      // fonction ne retire rien ici : le numéro est déjà rendu ci-dessus.
      reponses: extractAnswersText(
        (r.rawPayload as { invitee?: { questions_and_answers?: unknown } } | null)?.invitee
          ?.questions_and_answers,
      ),
      // Le point fait après l'appel (2026-09-27). Lu en base plus haut, et
      // RENDU ici : un champ sélectionné mais jamais restitué est le défaut que
      // ce bloc corrigeait déjà le 2026-08-31.
      pointApresAppel: r.suivi
        ? {
            constat: r.suivi.issue,
            suite: r.suivi.suite,
            echeance: r.suivi.suiteLe,
            note: r.suivi.note,
            decision: r.suivi.decision,
            noteSur20: r.suivi.noteSur20,
            noteLe: r.suivi.renseigneLe,
          }
        : null,
    })),
    ...(podcast.tronque
      ? {
          podcastAvertissement:
            "La recherche des demandes de podcast anciennes a atteint sa limite d'examen : cette liste peut être incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.",
        }
      : {}),
    // ⚠️ Une recherche TRONQUÉE qui se présente comme complète est pire qu'une
    // recherche refusée. Le repli déchiffrant est borné : s'il a mordu son
    // plafond, la personne doit le savoir.
    ...(candidatures.tronque
      ? {
          candidaturesAvertissement:
            "La recherche des candidatures anciennes a atteint sa limite d'examen : cette liste peut être incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.",
        }
      : {}),
    // Volet CRM : soit son contenu (`status: "ok"`), soit la raison honnête
    // pour laquelle il est absent. On ne présente JAMAIS un export amputé comme
    // complet — c'est exactement le défaut qui rendait l'art. 15 muet avant.
    crm,
    notice: {
      excludedTables: [
        "generation_logs (audit trail technique content-gen, sans PII visiteur)",
        "cost_ledger (montants USD provider IA, sans PII)",
        "web_vital_samples (RUM agrégé, sessionId client anonyme)",
        "content_gen_jobs (pipeline interne éditorial)",
        // ⚠️ Le CORPS des messages, et lui seul. Les métadonnées d'envoi sont
        // exportées ci-dessus (`emailsEnvoyes`, `emailsEnAttente`) : les omettre
        // sans le dire était le défaut `D5-5-02`.
        "email_outbox.payload (corps du message : un envoi groupé peut nommer d'autres personnes ; le contenu se reconstitue depuis le gabarit, disponible sur demande)",
        // ⚠️ Déclaré, parce que la charge brute EST écartée alors que la ligne,
        // elle, est exportée ci-dessus. Taire une exclusion partielle sur une
        // table présente serait exactement le défaut que cette notice existe
        // pour éviter.
        "calendly_events.raw_payload (charge technique renvoyée par Calendly : les réponses au formulaire y figurent, et elles sont restituées ci-dessus sous forme lisible)",
        // L6 (relecture du 2026-09-25) — déclarés, jamais tus.
        "crm_sync_outbox.payload (copie des données déjà restituées ci-dessus — demandes, inscription — envoyée à notre outil de suivi client ; ses métadonnées sont exportées sous « fileCrm »)",
        "newsletter_subscribers.confirm_token, newsletter_subscribers.unsubscribe_token, guide_requests.download_token (jetons d'accès : les exporter reviendrait à remettre une clé, pas une donnée ; ils ne décrivent rien de vous)",
        // Chantier visio — déclarées, jamais tues (`EXCLUSIONS_EXPORT_DOSSIER`).
        ...noticeExclusionsDossier(),
        // Apporteur : dit seulement à qui a un dossier.
        ...(reseauApporteurs.apporteur ? HORS_COPIE_APPORTEUR : []),
      ],
      excludedReason:
        "Logs techniques RGPD art. 23 — voir politique-confidentialite § IA générative et transparence.",
      contactDpo: "contact@axion-ia.com",
    },
  });
}
