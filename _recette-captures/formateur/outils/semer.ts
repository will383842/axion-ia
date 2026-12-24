// Sème la base LOCALE de recette (données fictives, domaine example.test) et écrit la liste des adresses à ouvrir.
// Lancement : source env-local.sh && NODE_OPTIONS=--conditions=react-server pnpm exec tsx <ce fichier> <sortie.json>
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

import { chiffrerParole } from "@/lib/chiffrer-parole";
import { signFormateurSession } from "@/lib/formateur-session";
import { signMagicToken } from "@/lib/magic-token";
import { prisma } from "@/lib/prisma";
import {
  empreinteSessionFormateur,
  versionSessionFormateur,
} from "@/server/qualiopi/formateurs-independants/version-session";
import {
  jetonArretRelancesPreaudit,
  jetonQuestionnaire,
} from "@/server/visio/questionnaire-en-ligne/jeton";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env["DATABASE_URL"] ?? ""))
  throw new Error("base non locale : arrêt");

const JOUR = 86_400_000;
const cle = Date.now().toString(36);
const hex = (s: string) => createHash("sha256").update(s).digest("hex");
const jour = (n: number) => {
  const d = new Date(Date.now() + n * JOUR);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
const a = (n: number, h: number) => new Date(jour(n).getTime() + (h - 1) * 3_600_000); // heure de Paris, hiver
/* eslint-disable @typescript-eslint/no-explicit-any */
const c = (x: unknown) => x as any;

async function main() {
  for (const k of ["formateurs.choix_cartes", "formateurs.affectation_sure"])
    await prisma.setting.upsert({
      where: { key: k },
      create: { key: k, value: { actif: true }, description: "recette" },
      update: { value: { actif: true } },
    });

  const offre = await prisma.offreSite.create({
    data: c({
      code: `REC-${cle}`,
      titreFr: "Offre fictive",
      slug: `rec-${cle}`,
      formatPedagogique: "collectif_2jours",
      publicViseFr: "Équipes",
      dureeHeuresMin: 7,
      dureeHeuresMax: 14,
      tarifType: "sur_devis",
      promessePrincipaleFr: "x",
      anglePedagogiqueFr: "x",
    }),
  });
  const formation = await prisma.formation.create({
    data: c({
      numero: `REC-F-${cle}`,
      titre: "L'IA au quotidien pour les équipes administratives",
      slug: `rec-f-${cle}`,
      offreSiteId: offre.id,
      dureeHeures: 14,
      statut: "actif",
      statutGeneration: "publie",
    }),
  });
  const client = await prisma.client.create({
    data: c({
      numero: `REC-C-${cle}`,
      raisonSociale: "Menuiserie Exemple",
      adresseVille: "Lyon",
      contactNom: "Dominique Exemple",
      contactEmail: `client.${cle}@example.test`,
    }),
  });

  const formateur = (prenom: string, nom: string, statut: string) =>
    prisma.trainer.create({
      data: c({
        nom,
        prenom,
        email: `${prenom}.${cle}@example.test`.toLowerCase(),
        statut,
        actif: true,
        tarifJourneeHtCents: 40_000,
        regimeTvaHonoraires: "franchise_293b",
        activationValideeSource: "anterieure_au_controle",
        activationValideeAt: jour(-10),
      }),
    });
  const camille = await formateur("Camille", "Exemple", "sous_traitant");
  const sacha = await formateur("Sacha", "Modèle", "salarie");
  const cookie = (t: typeof camille) =>
    signFormateurSession(
      t.id,
      "formateur",
      undefined,
      versionSessionFormateur(t),
      empreinteSessionFormateur(t.email) ?? undefined,
    );

  let n = 0;
  const session = async (o: {
    titre: string;
    debut: number;
    statut: string;
    trainer: string;
    role?: string;
    distanciel?: boolean;
  }) => {
    n += 1;
    const s = await prisma.trainingSession.create({
      data: c({
        numero: `SES-2027-${cle.slice(-3)}${n}`,
        titreSession: o.titre,
        formationId: formation.id,
        clientId: client.id,
        dateDebut: a(o.debut, 9),
        dateFin: a(o.debut + 1, 17),
        modalite: o.distanciel ? "distanciel" : "presentiel",
        lieuType: o.distanciel ? "distanciel" : "sur_site",
        ...(o.distanciel
          ? {
              lieuVisioUrl:
                "https://visio.example.test/salle/formation-ia-equipes-administratives-groupe-a?acces=participant-0123456789",
            }
          : {
              lieuIntitule: "Menuiserie Exemple",
              lieuAdresse: "2 rue de l'Essai",
              lieuCodePostal: "69003",
              lieuVille: "Lyon",
              lieuSalle: "Salle de réunion, 1er étage",
              contactSurPlaceNom: "Dominique Exemple",
              contactSurPlaceTelephone: "04 00 00 00 00",
              consignesAcces: "Sonner à l'accueil.\nParking visiteurs à gauche du portail.",
            }),
        montantHtCents: 150_000,
        nbParticipantsPrevus: 6,
        statut: o.statut,
        formateurPrincipalId: o.role ? null : o.trainer,
      }),
    });
    await prisma.sessionFormateur.create({
      data: c({ sessionId: s.id, trainerId: o.trainer, role: o.role ?? "principal" }),
    });
    for (const i of [0, 1])
      await prisma.sessionJour.create({
        data: c({
          sessionId: s.id,
          date: jour(o.debut + i),
          heureDebut: "09:00",
          heureFin: "17:00",
        }),
      });
    return s;
  };
  const mission = (sessionId: string, trainerId: string, plus: object = {}) =>
    prisma.missionFormateur.create({
      data: c({
        sessionId,
        trainerId,
        solliciteAt: jour(-1),
        emailEnvoyeAt: jour(-1),
        echeanceReponseAt: a(4, 18),
        tarifHtCents: 40_000,
        forfaitDeplacementParJourHtCents: 5_000,
        regimeTvaFige: "franchise_293b",
        ...plus,
      }),
    });
  const jetonMission = (id: string, t: typeof camille, ttlMs = 30 * JOUR) =>
    signMagicToken({
      scope: "formateur_mission",
      resourceId: id,
      ttlMs,
      version: versionSessionFormateur(t),
      ...(empreinteSessionFormateur(t.email)
        ? { empreinte: empreinteSessionFormateur(t.email)! }
        : {}),
    });
  const M = async (id: string, t: typeof camille, ttl?: number) =>
    `/fr/espace-formateur/mission/${await jetonMission(id, t, ttl)}`;

  const titre = "L'IA au quotidien pour les équipes administratives";
  const enCours = await session({ titre, debut: -1, statut: "en_cours", trainer: camille.id });
  const aVenir = await session({
    titre: "Gagner du temps sur les devis et les relances",
    debut: 21,
    statut: "planifiee",
    trainer: camille.id,
  });
  const aVenir2 = await session({ titre, debut: 28, statut: "planifiee", trainer: camille.id });
  const aVenir3 = await session({ titre, debut: 35, statut: "planifiee", trainer: camille.id });
  const aVenir4 = await session({ titre, debut: 42, statut: "planifiee", trainer: camille.id });
  const distance = await session({
    titre: "Écrire avec l'IA, à distance",
    debut: 14,
    statut: "planifiee",
    trainer: camille.id,
    role: "co_formateur",
    distanciel: true,
  });
  const sSalarie = await session({ titre, debut: 49, statut: "planifiee", trainer: sacha.id });

  const gens = [
    ["Alix", "Durand-Essai", "Assistante de direction", 100],
    ["Charlie", "Martin-Essai", "Comptable", 75],
    ["Noa", "Bernard-Essai", "Responsable administrative et financière", 100],
    ["Lou", "Petit-Essai", null, null],
  ] as const;
  let i = 0;
  for (const s of [enCours, aVenir])
    for (const [prenom, nom, fonction, taux] of gens) {
      i += 1;
      const t = await prisma.trainee.create({
        data: c({
          prenom,
          nom,
          email: `st${i}.${cle}@example.test`,
          fonction,
          entreprise: "Menuiserie Exemple",
        }),
      });
      const e = await prisma.enrollment.create({
        data: c({
          sessionId: s.id,
          traineeId: t.id,
          statut: s === enCours ? "presente" : "planifiee",
          tauxPresencePct: s === enCours ? taux : null,
          besoinAdaptationDeclareAt: prenom === "Charlie" ? new Date() : null,
          adaptationsRealisees:
            prenom === "Charlie" ? "Supports agrandis, pauses plus fréquentes" : null,
        }),
      });
      for (const d of [0, 1])
        for (const dj of ["matin", "apres_midi"]) {
          const date = jour((s === enCours ? -1 : 21) + d);
          const p = await prisma.presenceCreneau.create({
            data: c({
              enrollmentId: e.id,
              date,
              demiJournee: dj,
              libelle: dj,
              dureePrevueMinutes: 210,
              source: "emargement_presentiel",
            }),
          });
          if (s === enCours && d === 0 && dj === "matin")
            await prisma.emargementSignature.create({
              data: c({
                contexteType: "collectif",
                creneauId: p.id,
                enrollmentId: e.id,
                recueilliParTrainerId: camille.id,
                date,
                demiJournee: dj,
                heureDebut: "09:00",
                heureFin: "17:00",
                formationIntitule: titre,
                modulesSnapshot: [],
                formateurNom: "Camille Exemple",
                methode: "confirmation_accessible",
                signataireNom: `${prenom} ${nom}`,
                signeAt: a(-1, 12),
                selfHash: hex(p.id),
                mentionVersion: "v1",
              }),
            });
        }
    }

  const mNormale = await mission(aVenir.id, camille.id);
  const mAccepter = await mission(aVenir2.id, camille.id);
  const mDepassee = await mission(aVenir3.id, camille.id, {
    solliciteAt: jour(-9),
    echeanceReponseAt: jour(-2),
  });
  const mRefusee = await mission(aVenir4.id, camille.id, {
    statut: "refusee",
    reponduAt: jour(-1),
  });
  const mSalarie = await mission(sSalarie.id, sacha.id, {
    tarifHtCents: null,
    forfaitDeplacementParJourHtCents: null,
    regimeTvaFige: null,
  });
  await mission(enCours.id, camille.id, {
    statut: "acceptee",
    reponduAt: jour(-15),
    solliciteAt: jour(-20),
  });

  const suivi = (o: object) =>
    prisma.coachingSession.create({
      data: c({
        trainerId: camille.id,
        interventionSlug: "dirigeant-vision-strategique",
        dateSeance: a(-3, 10),
        statut: "realisee",
        beneficiaireNom: "Dominique Exemple",
        beneficiaireEntreprise: "Menuiserie Exemple",
        ...o,
      }),
    });
  const complet = await suivi({
    cartographie: {
      create: {
        taches: [
          {
            tache: "Rédiger les devis",
            frequence: "Chaque jour",
            tempsParOccurrenceMin: 40,
            valeurAjoutee: "Moyenne",
          },
          {
            tache: "Relancer les factures",
            frequence: "Chaque semaine",
            tempsParOccurrenceMin: 90,
            valeurAjoutee: "Faible",
          },
        ],
        chronophages: "Ressaisie des mêmes informations dans trois fichiers.",
        irritants: "Recherche des anciens devis.",
        donneesSensibles: "Coordonnées des clients.",
        contraintes: "Connexion lente à l'atelier.",
      },
    },
    optimisations: {
      create: [
        {
          type: "automatisation",
          titre: "Relances de factures préparées par l'IA",
          situationActuelle: "Relances écrites une par une.",
          piste: "Modèle de relance, relecture humaine.",
          gainTempsMinParOcc: 45,
          occurrencesSemaine: 1,
          facilite: 4,
          priorite: 1,
          retenue: true,
        },
        {
          type: "outillage",
          titre: "Trame de devis unique",
          situationActuelle: "Trois trames.",
          gainTempsMinParOcc: 15,
          occurrencesSemaine: 5,
          facilite: 3,
          priorite: 2,
        },
      ],
    },
    plan: {
      create: {
        objectifs: "Consacrer deux heures de plus par semaine aux chantiers.",
        optimisationsRetenues: [
          {
            optimisation: "Relances préparées",
            comment: "Modèle partagé",
            gainAttendu: "45 min",
            quand: "Janvier",
          },
        ],
        prochainesEtapes: [{ etape: "Tester sur dix factures", echeance: "15 janvier" }],
        pointsVigilance: "Relire avant tout envoi.",
        gainTempsHSemaine: 2,
        suiviPropose: "Un point par mois",
      },
    },
    comptesRendus: {
      create: [
        {
          dateSeance: a(-3, 10),
          dureeMinutes: 120,
          objectifs: "Cartographier la semaine type.",
          misesEnSituation: [
            { cas: "Relance", usageIa: "Rédaction", resultat: "Bon", autonomie: "Partielle" },
          ],
          planRemis: true,
          suite: "Prochaine séance en janvier",
        },
      ],
    },
    journaux: {
      create: [
        {
          periode: "Décembre",
          acquisitions: "Rédige ses demandes seul.",
          blocages: "Manque de temps le lundi.",
          prochainsFocus: "Trame de devis.",
          gainTempsCumuleHSem: 1.5,
          engagement: 4,
        },
      ],
    },
  });
  const vide = await suivi({
    interventionSlug: "coaching-decouverte",
    statut: "planifiee",
    dateSeance: a(6, 14),
    beneficiaireNom: null,
    beneficiaireEntreprise: null,
  });
  const autrui = await prisma.coachingSession.create({
    data: c({ trainerId: sacha.id, interventionSlug: "coaching-decouverte", dateSeance: a(2, 9) }),
  });

  const questions = [
    "Quel est votre rôle dans l'entreprise ? En une phrase.",
    "Quels outils utilisez-vous déjà (tableur, logiciel de devis, messagerie, agenda partagé) ? Pour partir de l'existant.",
    "Quelles tâches vous prennent le plus de temps chaque semaine ?",
    "Qu'aimeriez-vous avoir changé dans six mois ? Un exemple concret suffit.",
  ];
  const questionnaire = async (statut: string) => {
    n += 1;
    const projet = await prisma.projet.create({
      data: c({ numero: `REC-P-${cle}-${n}`, clientId: client.id, titre: "Projet fictif" }),
    });
    const q = await prisma.questionnaireCadrage.create({
      data: c({
        projetId: projet.id,
        clientId: client.id,
        version: 1,
        mode: "en_ligne",
        statut,
        genereLe: new Date(),
        copieLe: new Date(),
        ...(statut === "reponse_recue" ? { reponseRecueLe: new Date() } : {}),
        questions: {
          create: questions.map((t, k) => ({
            ordre: k + 1,
            texte: chiffrerParole(t),
            typeVise: "besoin",
          })),
        },
      }),
    });
    return `/questionnaire/${q.id}/${jetonQuestionnaire(q.id)}`;
  };
  const qOuvert = await questionnaire("copie");
  // Un par largeur : l'envoi est unique et définitif.
  const qEnvoi = { pc: await questionnaire("copie"), mobile: await questionnaire("copie") };
  const qDeja = await questionnaire("reponse_recue");
  const qClos = await questionnaire("clos");
  const idRappel = "11111111-1111-4111-8111-111111111111";
  const rappels = `/questionnaire/rappels/${idRappel}/${jetonArretRelancesPreaudit(idRappel)}`;

  const rdv = async (num: string, plus: object = {}, type = "google_conference") =>
    (
      await prisma.calendlyEvent.create({
        data: c({
          eventTypeName: "Échange projet",
          eventTypeSlug: "appel",
          startTime: a(12, 10),
          endTime: a(12, 11),
          inviteeName: "Dominique Exemple",
          inviteeEmail: `rdv${num}.${cle}@example.test`,
          inviteePhone: "+33400000000",
          location:
            type === "outbound_call"
              ? "+33400000000"
              : type === "physical"
                ? "2 rue de l'Essai, 69003 Lyon"
                : "https://visio.example.test/x",
          eventUri: `https://api.calendly.com/scheduled_events/aaaaaaaa-0000-4000-8000-000000000${num}`,
          inviteeUri: `https://api.calendly.com/x/${cle}-${num}`,
          rescheduleUrl: `https://calendly.com/reschedulings/fictif-${num}`,
          eventTypeUri: "https://api.calendly.com/event_types/RECETTE-TYPE-appel",
          typeRendezVous: "echange_projet",
          rawPayload: { event: { location: { type } } },
          ...plus,
        }),
      })
    ).id;
  const lien = async (geste: "cancel" | "reschedule", id: string, ttlMs = 20 * JOUR) =>
    `/fr/appel/${geste === "cancel" ? "annuler" : "reporter"}?t=${encodeURIComponent(await signMagicToken({ scope: geste, resourceId: id, ttlMs }))}`;
  const visio = await rdv("101"),
    tel = await rdv("102", {}, "outbound_call"),
    place = await rdv("103", {}, "physical"),
    annule = await rdv("104", { status: "canceled" });
  const muet = await rdv("500"),
    sansType = await rdv("105", {
      eventTypeUri: null,
      typeRendezVous: "apporteur",
      eventTypeName: "Échange apporteur",
    });
  const aAnnuler = { pc: await rdv("201"), mobile: await rdv("202") },
    aReporter = { pc: await rdv("203"), mobile: await rdv("204") };
  const paire = async (g: "cancel" | "reschedule", o: { pc: string; mobile: string }) => ({
    pc: await lien(g, o.pc),
    mobile: await lien(g, o.mobile),
  });

  const S = (id: string) => `/fr/espace-formateur/sessions/${id}`,
    E = (id: string) => `/fr/espace-formateur/seances/${id}`;
  const absent = "00000000-0000-4000-8000-000000000000";
  writeFileSync(
    process.argv[2]!,
    JSON.stringify(
      {
        cookie: await cookie(camille),
        mission: {
          normale: await M(mNormale.id, camille),
          accepter: { pc: await M(mAccepter.id, camille), id: mAccepter.id },
          depassee: await M(mDepassee.id, camille),
          refusee: await M(mRefusee.id, camille),
          salarie: await M(mSalarie.id, sacha),
          expire: await M(mNormale.id, camille, -1000),
          invalide: "/fr/espace-formateur/mission/jeton-faux",
        },
        session: {
          enCours: S(enCours.id),
          aVenir: S(aVenir.id),
          distance: S(distance.id),
          autrui: S(sSalarie.id),
        },
        seance: {
          complet: E(complet.id),
          vide: E(vide.id),
          autrui: E(autrui.id),
          absent: E(absent),
        },
        questionnaire: {
          ouvert: qOuvert,
          envoi: qEnvoi,
          deja: qDeja,
          clos: qClos,
          invalide: `${qOuvert.slice(0, -3)}AAA`,
        },
        rappels: { normal: rappels, invalide: `${rappels.slice(0, -3)}AAA` },
        annuler: {
          visio: await lien("cancel", visio),
          telephone: await lien("cancel", tel),
          surPlace: await lien("cancel", place),
          dejaAnnule: await lien("cancel", annule),
          introuvable: await lien("cancel", "inconnu"),
          expire: await lien("cancel", visio, -1000),
          mauvaisGeste: (await lien("reschedule", visio)).replace("reporter", "annuler"),
          invalide: "/fr/appel/annuler?t=abime",
          muet: await lien("cancel", muet),
          envoi: await paire("cancel", aAnnuler),
        },
        reporter: {
          visio: await lien("reschedule", visio),
          surPlace: await lien("reschedule", place),
          dejaAnnule: await lien("reschedule", annule),
          introuvable: await lien("reschedule", "inconnu"),
          expire: await lien("reschedule", visio, -1000),
          mauvaisGeste: (await lien("cancel", visio)).replace("annuler", "reporter"),
          invalide: "/fr/appel/reporter?t=abime",
          sansCalendrier: await lien("reschedule", sansType),
          envoi: await paire("reschedule", aReporter),
        },
      },
      null,
      1,
    ),
  );
  console.log("semé");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
