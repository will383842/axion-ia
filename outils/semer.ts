// Sème la base LOCALE de recette (données fictives, domaine example.test) et écrit la liste des adresses du portail.
// Lancement : source env-local.sh && NODE_OPTIONS=--conditions=react-server pnpm exec tsx <ce fichier> <sortie.json>
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

import { signMagicToken } from "@/lib/magic-token";
import { prisma } from "@/lib/prisma";
import { emettreJetonPresence } from "@/server/qualiopi/confirmation-presence/jeton";
import { sha256Offre } from "@/server/qualiopi/devis/offre-calculs";
import {
  creerTokenDocument,
  revoquerTokensDocument,
} from "@/server/qualiopi/documents/signature/token-document";
import {
  creerTokenCoaching,
  creerTokenInscription,
  revoquerTokensInscription,
} from "@/server/qualiopi/emargement/token-service";
import { assurerVersionQuestionnaire } from "@/server/qualiopi/pedagogie/questionnaire-versions";
import { creerAcces, revoquerAcces } from "@/server/qualiopi/portail/portail-service";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env["DATABASE_URL"] ?? ""))
  throw new Error("base non locale : arrêt");

const JOUR = 86_400_000;
const cle = Date.now().toString(36);
const jour = (n: number) => {
  const d = new Date(Date.now() + n * JOUR);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
const a = (n: number, h: number) => new Date(jour(n).getTime() + (h - 1) * 3_600_000); // heure de Paris, hiver
/* eslint-disable @typescript-eslint/no-explicit-any */
const c = (x: unknown) => x as any;
const L = ["320", "390", "768", "1440"] as const;
let n = 0;
const num = (p: string) => `${p}-2027-${cle.slice(-4)}${String((n += 1)).padStart(3, "0")}`;

async function main() {
  // « essai » : le lot n'agit que sur les sessions du banc d'essai (états dédiés ci-dessous).
  for (const [lot, etat] of Object.entries({
    presence: "actif",
    pedagogie: "actif",
    reclamations: "actif",
    devis_formules: "actif",
    emargement: "essai",
    adaptation: "essai",
  })) {
    const key = `qualiopi.${lot}.actif`;
    await prisma.setting.upsert({
      where: { key },
      create: { key, value: { etat } },
      update: { value: { etat } },
    });
  }
  for (const [k, value] of Object.entries({
    raison_sociale: "Organisme Fictif SAS",
    email_organisme: "contact@example.test",
    telephone_organisme: "04 00 00 00 00",
  }))
    await prisma.siteSetting.upsert({
      where: { key: `qualiopi.${k}` },
      create: { key: `qualiopi.${k}`, value },
      update: { value },
    });

  const offreSite = await prisma.offreSite.create({
    data: c({
      code: num("O"),
      titreFr: "Offre fictive",
      slug: `o-${cle}`,
      formatPedagogique: "collectif_2jours",
      publicViseFr: "Équipes",
      dureeHeuresMin: 7,
      dureeHeuresMax: 14,
      tarifType: "sur_devis",
      promessePrincipaleFr: "x",
      anglePedagogiqueFr: "x",
    }),
  });
  const TITRE = "L'IA au quotidien pour les équipes administratives";
  const formation = await prisma.formation.create({
    data: c({
      numero: num("F"),
      titre: TITRE,
      slug: `f-${cle}`,
      offreSiteId: offreSite.id,
      dureeHeures: 14,
      statut: "actif",
      statutGeneration: "publie",
      objectifsPedagogiques: [
        "Rédiger une demande claire à un assistant d'IA",
        "Relire et corriger une réponse avant de l'utiliser",
        "Repérer les données à ne jamais partager",
      ],
    }),
  });
  const client = await prisma.client.create({
    data: c({
      numero: num("C"),
      raisonSociale: "Menuiserie Exemple",
      adresseVille: "Lyon",
      contactNom: "Dominique Exemple",
      contactEmail: `client.${cle}@example.test`,
    }),
  });
  const formateur = await prisma.trainer.create({
    data: c({
      nom: "Exemple",
      prenom: "Camille",
      email: `camille.${cle}@example.test`,
      statut: "sous_traitant",
      actif: true,
    }),
  });

  const session = async (debut: number, fin: number, statut: string, plus: object = {}) => {
    const s = await prisma.trainingSession.create({
      data: c({
        numero: num("SES"),
        titreSession: TITRE,
        formationId: formation.id,
        clientId: client.id,
        dateDebut: a(debut, 9),
        dateFin: a(fin, 17),
        modalite: "presentiel",
        lieuType: "sur_site",
        lieuIntitule: "Menuiserie Exemple",
        lieuAdresse: "2 rue de l'Essai",
        lieuCodePostal: "69003",
        lieuVille: "Lyon",
        montantHtCents: 150_000,
        nbParticipantsPrevus: 6,
        statut,
        formateurPrincipalId: formateur.id,
        ...plus,
      }),
    });
    for (let i = debut; i <= fin; i += 1)
      await prisma.sessionJour.create({
        data: c({
          sessionId: s.id,
          date: jour(i),
          heureDebut: "09:00",
          heureFin: "17:00",
          horairesConfirmes: true,
          trainerId: formateur.id,
        }),
      });
    return s;
  };
  const personne = (prenom: string, nom: string) =>
    prisma.trainee.create({
      data: c({
        prenom,
        nom,
        email: `${num("st")}@example.test`.toLowerCase(),
        entreprise: "Menuiserie Exemple",
      }),
    });
  const inscrire = (sessionId: string, traineeId: string, plus: object = {}) =>
    prisma.enrollment.create({ data: c({ sessionId, traineeId, ...plus }) });
  const acces = async (traineeId: string) => (await creerAcces(traineeId)).token;

  const passee = await session(-3, -2, "realisee");
  const ancienne = await session(-41, -40, "realisee", {
    titreSession: "Gagner du temps sur les devis et les relances",
  });
  const enCours = await session(-1, 1, "en_cours");
  const aVenir = await session(10, 11, "planifiee");
  const essaiAVenir = await session(12, 13, "planifiee", { estTestInterne: true });
  const essaiEnCours = await session(-1, 1, "en_cours", { estTestInterne: true });

  // ── Espace stagiaire ──
  const chaud1 = await assurerVersionQuestionnaire("satisfaction_chaud", 1);
  const chaud2 = await assurerVersionQuestionnaire("satisfaction_chaud", 2);
  const froid2 = await assurerVersionQuestionnaire("satisfaction_froid", 2);
  const quest = (enrollmentId: string, type: string, plus: object = {}) =>
    prisma.questionnaire.create({
      data: c({
        enrollmentId,
        type,
        tokenHash: hacherToken(randomBytes(32).toString("hex")),
        ...plus,
      }),
    });
  const avecQuestionnaire = async (
    sessionId: string,
    type: string,
    versionId?: string,
    plus: object = {},
  ) => {
    const t = await personne("Alix", "Durand-Essai");
    const e = await inscrire(sessionId, t.id, plus);
    await quest(e.id, type, versionId ? { versionId } : {});
    return acces(t.id);
  };
  const cookies: Record<string, unknown> = {
    positionnement: await avecQuestionnaire(aVenir.id, "positionnement"),
    adaptation: await avecQuestionnaire(essaiAVenir.id, "positionnement", undefined, {
      estTestInterne: true,
    }),
    chaud: await avecQuestionnaire(passee.id, "satisfaction_chaud", chaud2),
    chaudV1: await avecQuestionnaire(passee.id, "satisfaction_chaud", chaud1),
    froid: await avecQuestionnaire(ancienne.id, "satisfaction_froid", froid2),
  };
  // Un compte par largeur : ces envois sont définitifs.
  for (const l of L) {
    cookies[`envoiPositionnement${l}`] = await avecQuestionnaire(aVenir.id, "positionnement");
    cookies[`envoiChaud${l}`] = await avecQuestionnaire(passee.id, "satisfaction_chaud", chaud2);
    const t = await personne("Charlie", "Martin-Essai");
    await inscrire(aVenir.id, t.id);
    cookies[`compte${l}`] = await acces(t.id);
    // Deux questionnaires en attente : ce que dit l'écran quand un seul des deux est envoyé.
    const d = await personne("Alix", "Durand-Essai");
    await quest((await inscrire(passee.id, d.id)).id, "satisfaction_chaud", { versionId: chaud2 });
    await quest((await inscrire(aVenir.id, d.id)).id, "positionnement");
    cookies[`deux${l}`] = await acces(d.id);
  }

  const document = (type: string, plus: object = {}) =>
    prisma.documentGenere.create({
      data: c({
        type,
        numero: num("AXI-DOC"),
        hashSha256: createHash("sha256").update(num("h")).digest("hex"),
        pdfUrl: "http://localhost:3000/fictif.pdf",
        suppressionPrevueAt: jour(3650),
        ...plus,
      }),
    });
  const riche = await personne("Noa", "Bernard-Essai");
  const eAncienne = await inscrire(ancienne.id, riche.id, { statut: "presente" });
  await inscrire(enCours.id, riche.id, { statut: "presente" });
  await inscrire(aVenir.id, riche.id);
  await inscrire(passee.id, riche.id, {
    statut: "abandon",
    sortieAt: jour(-2),
    sortieMotif: "recette",
  });
  const attestation = await document("attestation", {
    traineeId: riche.id,
    sessionId: ancienne.id,
    qrToken: `qr${cle}`,
  });
  await prisma.enrollment.update({
    where: { id: eAncienne.id },
    data: { attestationDocumentId: attestation.id },
  });
  for (const s of [ancienne, enCours])
    for (const type of ["programme", "reglement_interieur", "livret_accueil"])
      await document(type, { sessionId: s.id });
  await document("convocation", { sessionId: enCours.id, traineeId: riche.id });
  cookies["riche"] = await acces(riche.id);
  const vide = await personne("Lou", "Petit-Essai");
  cookies["vide"] = await acces(vide.id);
  const declare = await prisma.trainee.create({
    data: c({
      prenom: "Sacha",
      nom: "Modèle",
      email: `decl.${cle}@example.test`,
      situationHandicap: true,
    }),
  });
  cookies["declare"] = await acces(declare.id);
  const perdu = await creerAcces(vide.id);
  await prisma.portailAcces.update({ where: { id: perdu.id }, data: { expiresAt: jour(-1) } });
  cookies["expire"] = perdu.token;
  const jetable = await personne("Jo", "Révoqué-Essai");
  const revoque = await creerAcces(jetable.id);
  await revoquerAcces(revoque.id);

  for (const [type, titre] of [
    ["livret_stagiaire", "Livret"],
    ["memo", "Mémo"],
    ["exercices", "Exercices"],
    ["slides_stagiaire", "Présentation"],
  ])
    await prisma.supportFormation.create({
      data: c({
        formationId: formation.id,
        type,
        titre,
        pdfKey: `fictif/${type}.pdf`,
        statut: "genere",
        version: 2,
      }),
    });

  // ── Émargement ──
  const emarger = async (s: typeof enCours, nbSignes = 0) => {
    const t = await personne("Alix", "Durand-Essai");
    const e = await inscrire(s.id, t.id, { statut: "presente" });
    let k = 0;
    for (const d of [-1, 0, 1])
      for (const demiJournee of ["matin", "apres_midi"]) {
        const p = await prisma.presenceCreneau.create({
          data: c({
            enrollmentId: e.id,
            date: jour(d),
            demiJournee,
            libelle: demiJournee,
            dureePrevueMinutes: 210,
            source: "emargement_presentiel",
          }),
        });
        if ((k += 1) <= nbSignes)
          await prisma.emargementSignature.create({
            data: c({
              contexteType: "collectif",
              creneauId: p.id,
              enrollmentId: e.id,
              date: jour(d),
              demiJournee,
              heureDebut: "09:00",
              heureFin: "17:00",
              formationIntitule: TITRE,
              modulesSnapshot: [],
              formateurNom: "Camille Exemple",
              methode: "confirmation_accessible",
              signataireNom: "Alix Durand-Essai",
              signeAt: new Date(),
              selfHash: hacherToken(p.id),
              mentionVersion: "v1",
              prevHash: k > 1 ? hacherToken(`${e.id}-${k - 1}`) : null,
            }),
          });
      }
    return e.id;
  };
  const lienE = async (enrollmentId: string, maintenant?: Date) =>
    `/fr/portail/emarger/${(await creerTokenInscription({ enrollmentId, dateFinSession: maintenant ? jour(-20) : a(1, 17), destinataireEmail: "a@example.test", ...(maintenant ? { maintenant } : {}) })).token}`;
  const eRevoque = await emarger(enCours);
  const emargerRevoque = await lienE(eRevoque);
  await revoquerTokensInscription({ enrollmentId: eRevoque, motif: "recette" });
  const seance = await prisma.coachingSession.create({
    data: c({
      trainerId: formateur.id,
      interventionSlug: "coaching-decouverte",
      dateSeance: a(2, 9),
    }),
  });

  // ── Présence ──
  const presence = async (s: typeof aVenir, plus: object = {}, reponse?: "oui" | "non") => {
    const t = await personne("Alix", "Durand-Essai");
    const e = await inscrire(s.id, t.id, plus);
    const base = { sessionId: s.id, enrollmentId: e.id, destinataire: "stagiaire" };
    const d = await prisma.remiseRetour.create({
      data: c({
        ...base,
        nature: "remise",
        canal: "email",
        objet: "presence_confirmation",
        survenuLe: jour(-1),
      }),
    });
    if (reponse)
      await prisma.remiseRetour.create({
        data: c({
          ...base,
          nature: "reponse",
          canal: "espace",
          objet: `presence_confirmation:${reponse}`,
          remiseId: d.id,
        }),
      });
    return e.id;
  };
  const lienP = async (id: string, fin = a(10, 9)) =>
    `/fr/portail/presence/${await emettreJetonPresence(id, fin)}`;
  const commencee = await session(-1, 0, "planifiee");

  // ── Enquête entreprise ──
  const enquete = async (reponduAt?: Date) => {
    const t = await personne("Alix", "Durand-Essai");
    const e = await inscrire(passee.id, t.id);
    const token = randomBytes(32).toString("hex");
    await quest(e.id, "satisfaction_entreprise", {
      tokenHash: hacherToken(token),
      ...(reponduAt ? { reponduAt, noteGlobale: 5 } : {}),
    });
    return `/fr/portail/enquete/${token}`;
  };

  // ── Signature ──
  const lignes = [
    {
      designation: "Formation « L'IA au quotidien », deux journées sur site",
      quantite: 2,
      prixUnitaireHtCents: 100_000,
    },
    {
      designation: "Préparation et adaptation des supports",
      quantite: 1,
      prixUnitaireHtCents: 50_000,
    },
  ];
  const devis = async (
    statut = "envoye",
    o: { photo?: boolean; offre?: any; validite?: number; piece?: object } = {},
  ) => {
    const dateValidite = jour(o.validite ?? 30);
    const d = await document("devis", {
      clientId: client.id,
      statutSignature: "en_attente",
      metadata:
        o.photo === false
          ? {}
          : {
              renderData: {
                data: {
                  lignes,
                  regimeTva: "assujetti",
                  tauxTvaStandardPercent: 20,
                  client: { raisonSociale: "Menuiserie Exemple" },
                  dateValidite: dateValidite.toLocaleDateString("fr-FR"),
                  conditionsParticulieres:
                    "Les deux journées ont lieu dans l'atelier.\nLe client fournit un écran.",
                },
              },
            },
      ...o.piece,
    });
    await prisma.devis.create({
      data: c({
        numero: num("AXI-DEV"),
        clientId: client.id,
        documentGenereId: d.id,
        lignes,
        montantTotalHtCents: 250_000,
        mentionTva: "TVA 20 %",
        statut,
        dateValidite,
        ...(o.offre ? { offre: o.offre, offreSha256: sha256Offre(o.offre) } : {}),
      }),
    });
    return d.id;
  };
  const lienS = async (documentGenereId: string, partie = "client", maintenant?: Date) =>
    `/fr/portail/signer/${(await creerTokenDocument({ documentGenereId, partie: c(partie), signataireNom: "Dominique Exemple", signataireEmail: "client@example.test", signataireQualite: "Gérance", borneMetier: maintenant ?? jour(30), ...(maintenant ? { maintenant } : {}) })).token}`;
  const revoqueS = async (id: string) => {
    const l = await lienS(id);
    await revoquerTokensDocument({ documentGenereId: id, motif: "recette" });
    return l;
  };
  // Offre à formules fictive, montants inventés (même forme que `offre-fixtures.spec-util.ts`).
  const offre = {
    v: 1,
    client: "professionnel",
    formulesProposees: ["achat"],
    automatisations: [
      {
        code: "auto1",
        libelle: "Relances de factures préparées",
        facultative: true,
        dependDe: [],
        prixHtCents: 50_000,
        tauxTvaBps: 2000,
        modeIA: "client_direct",
      },
    ],
    achat: {
      lignes: [{ libelle: "Mise en place", quantite: 1, prixHtCents: 100_000, tauxTvaBps: 2000 }],
      phases: [{ rang: 1, libelle: "Solde", pourcentage: 100, declencheur: "signature" }],
      hebergement: "client",
      maintenance: {
        regle: "facultative",
        moisOfferts: 0,
        mensuelHtCents: 4000,
        periodesMois: [1, 12],
      },
    },
    servicesTiers: [],
    plafondAConfirmer: null,
    garantie: { jours: 30 },
    textes: [],
  };
  const signe = await devis();
  await prisma.documentSignature.create({
    data: c({
      documentGenereId: signe,
      provider: "interne",
      partie: "client",
      signataireNom: "Dominique Exemple",
      methode: "confirmation_accessible",
      documentHashSha256: hacherToken("x"),
      selfHash: hacherToken(signe),
      hashVersion: 3,
      mentionVersion: "devis-v1",
      consentementVersion: "devis-v1",
      signeAt: new Date(),
      suppressionPrevueAt: jour(3650),
    }),
  });
  const abime = (l: string) => `${l.slice(0, -6)}AAAAAA`;
  const paire = async (f: () => Promise<string>) => ({ "320": await f(), "390": await f(), "768": await f(), "1024": await f(), "1440": await f() });
  const eOuvert = await lienE(await emarger(enCours));
  const pOuvert = await lienP(await presence(aVenir));
  const sOuvert = await lienS(await devis());

  writeFileSync(
    process.argv[2]!,
    JSON.stringify(
      {
        cookies,
        acces: {
          valide: `/fr/portail/acces/${cookies["riche"]}`,
          expire: `/fr/portail/acces/${perdu.token}`,
          revoque: `/fr/portail/acces/${revoque.token}`,
          invalide: `/fr/portail/acces/${"0".repeat(64)}`,
        },
        emarger: {
          ouvert: eOuvert,
          envoi: await paire(async () => lienE(await emarger(enCours))),
          trace: await paire(async () => lienE(await emarger(enCours))),
          signe: await lienE(await emarger(enCours, 6)),
          clos: await lienE(await emarger(essaiEnCours)),
          mixte: await lienE(await emarger(enCours, 1)),
          expire: await lienE(await emarger(enCours), jour(-10)),
          revoque: emargerRevoque,
          invalide: abime(eOuvert),
          sansInscription: `/fr/portail/emarger/${(await creerTokenCoaching({ coachingId: seance.id, role: "beneficiaire", destinataireEmail: "a@example.test", finFenetre: a(2, 12) })).token}`,
        },
        presence: {
          ouvert: pOuvert,
          envoi: await paire(async () => lienP(await presence(aVenir))),
          non: await lienP(await presence(aVenir, {}, "non")),
          commencee: await lienP(await presence(commencee)),
          sortie: await lienP(
            await presence(aVenir, {
              statut: "abandon",
              sortieAt: new Date(),
              sortieMotif: "recette",
            }),
          ),
          invalide: abime(pOuvert),
          expire: `/fr/portail/presence/${await signMagicToken({ scope: "presence_confirmation", resourceId: await presence(aVenir), ttlMs: -1000 })}`,
        },
        enquete: {
          ouvert: await enquete(),
          envoi: await paire(() => enquete()),
          concurrence: await paire(() => enquete()),
          deja: await enquete(new Date()),
          invalide: `/fr/portail/enquete/${"0".repeat(64)}`,
        },
        signer: {
          ouvert: sOuvert,
          envoi: await paire(async () => lienS(await devis())),
          trace: await paire(async () => lienS(await devis())),
          formulesDeux: await paire(async () => lienS(await devis("envoye", { offre }))),
          formulesSigne: await paire(async () => lienS(await devis("envoye", { offre }))),
          dejaSigne: await lienS(signe),
          convention: await lienS(
            (
              await document("convention", {
                sessionId: aVenir.id,
                clientId: client.id,
                statutSignature: "en_attente",
              })
            ).id,
          ),
          formules: await lienS(await devis("envoye", { offre })),
          formulesCode: await paire(async () => lienS(await devis("envoye", { offre }))),
          formulesPerimees: await lienS(await devis("envoye", { offre, validite: -3 })),
          annulee: await lienS(
            await devis("envoye", {
              piece: {
                annuleeAt: new Date(),
                annuleeMotif: "Annulée pour la recette",
                annuleePar: "recette",
              },
            }),
          ),
          accepte: await lienS(await devis("accepte")),
          brouillon: await lienS(await devis("brouillon")),
          sansPhoto: await lienS(await devis("envoye", { photo: false })),
          refuse: await revoqueS(await devis("refuse")),
          devisExpire: await lienS(await devis("expire", { validite: -3 })),
          expire: await lienS(await devis(), "client", jour(-10)),
          revoque: await revoqueS(await devis()),
          invalide: abime(sOuvert),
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
