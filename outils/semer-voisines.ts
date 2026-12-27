// Sème la base LOCALE pour les pages voisines du portail (espace ressources, attestations, questionnaires). Données fictives.
// Lancement : source env-local.sh && NODE_OPTIONS=--conditions=react-server pnpm exec tsx <ce fichier> <sortie.json>
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { encode } from "next-auth/jwt";

import { getAllInterventions } from "@/content/intervention-documents-catalog";
import { chiffrerParole } from "@/lib/chiffrer-parole";
import { signFormateurSession } from "@/lib/formateur-session";
import { prisma } from "@/lib/prisma";
import {
  cheminQuestionnaire,
  jetonArretRelancesPreaudit,
} from "@/server/visio/questionnaire-en-ligne/jeton";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env["DATABASE_URL"] ?? ""))
  throw new Error("base non locale : arrêt");
/* eslint-disable @typescript-eslint/no-explicit-any */
const c = (x: unknown) => x as any;
const cle = Date.now().toString(36);
let n = 0;
const num = (p: string) => `${p}-2027-${cle.slice(-4)}${String((n += 1)).padStart(3, "0")}`;

async function main() {
  // ── Espace ressources ──
  const dest = async (nom: string, role: string) => {
    const d = await prisma.documentRecipient.create({
      data: c({ email: `${role}.${num("r")}@example.test`.toLowerCase(), nom, role }),
    });
    return signFormateurSession(d.id, "ressources");
  };
  const [a, b] = getAllInterventions();
  for (const [i, slot, titre] of [
    [a, "programme", "Programme détaillé de la formation"],
    [a, "guide_animation", "Guide d'animation, déroulé des deux journées et consignes des ateliers"],
    [b, "programme", "Trame de préparation"],
  ] as const) {
    const cleDoc = { interventionSlug: i!.slug, slot };
    if (await prisma.interventionDocument.findFirst({ where: cleDoc })) continue;
    const d = await prisma.interventionDocument.create({
      data: c({
        ...cleDoc,
        famille: i!.famille,
        categorie: "formateur",
        titre,
        visibilite: "formateur",
      }),
    });
    const v = await prisma.interventionDocumentVersion.create({
      data: c({
        documentId: d.id,
        version: 3,
        pdfKey: "fictif/a.pdf",
        sourceKey: slot === "programme" ? "fictif/a.docx" : null,
        sourceFormat: slot === "programme" ? "docx" : null,
        changeNote: slot === "programme" ? "Horaires de l'après-midi précisés." : null,
        statut: "publie",
        publishedAt: new Date(),
      }),
    });
    await prisma.interventionDocument.update({
      where: { id: d.id },
      data: { currentVersionId: v.id },
    });
  }
  const formateur = await dest("Camille Exemple", "formateur");
  const vide = await dest("Lou Exemple", "commercial");

  const admin = await prisma.adminUser.create({
    data: c({
      name: "Compte Exemple",
      email: `compte.${cle}@example.test`,
      passwordHash: "aucun",
      role: "reader",
    }),
  });
  const sel = "authjs.session-token";
  const connecte = await encode({
    token: { sub: admin.id, id: admin.id, role: "reader", email: admin.email, name: admin.name },
    secret: process.env["AUTH_SECRET"]!,
    salt: sel,
  });

  for (const [type, titre, audience] of [
    ["guide", "Guide d'exemple : préparer ses données", "client"],
    ["help_article", "Aide d'exemple", "public"],
    ["guide", "Second guide d'exemple, avec un titre assez long pour passer sur deux lignes", "client"],
  ] as const)
    await prisma.knowledgeEntry.create({
      data: c({
        type,
        domain: "client",
        audience,
        status: "published",
        slug: num("kb").toLowerCase(),
        publishedAt: new Date(),
        translations: {
          create: {
            locale: "fr",
            title: titre,
            slug: num("kb").toLowerCase(),
            excerpt: "Une ligne qui dit à quoi il sert.",
            body: "x",
          },
        },
      }),
    });

  // ── Attestations ──
  const [trainee, session] = [
    await prisma.trainee.findFirst({ where: { nom: "Bernard-Essai" } }),
    await prisma.trainingSession.findFirst({ where: { statut: "realisee" } }),
  ];
  const attestation = async (plus: object) => {
    const qrToken = randomBytes(32).toString("hex");
    await prisma.documentGenere.create({
      data: c({
        type: "attestation",
        numero: num("AXI-ATT"),
        hashSha256: createHash("sha256").update(qrToken).digest("hex"),
        pdfUrl: "http://localhost:3000/fictif.pdf",
        suppressionPrevueAt: new Date(Date.now() + 3650 * 86_400_000),
        traineeId: trainee!.id,
        sessionId: session!.id,
        qrToken,
        ...plus,
      }),
    });
    return `/fr/verifier-attestation/${qrToken}`;
  };
  const verifier = {
    valide: await attestation({}),
    copie: await attestation({ estCopie: true }),
    annule: await attestation({
      annuleeAt: new Date(),
      annuleeMotif: "Erreur sur le nombre d'heures",
      annuleePar: "recette",
      remplaceeParNumero: "AXI-ATT-2027-0099",
    }),
    remplace: await attestation({ remplaceeParNumero: "AXI-ATT-2027-0099" }),
    introuvable: `/fr/verifier-attestation/${"0".repeat(64)}`,
  };

  // ── Questionnaires clients ──
  const client = await prisma.client.findFirstOrThrow({ where: { raisonSociale: "Menuiserie Exemple" } });
  const questionnaire = async (statut = "copie") => {
    const projet = await prisma.projet.create({
      data: c({ numero: num("P"), clientId: client.id, titre: "Projet fictif" }),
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
        modele: "questions_ecrites_par_williams",
        questions: {
          create: [
            "Quels outils utilisez-vous aujourd'hui (Excel, logiciel de devis, messagerie, papier) ? Cochez tout ce qui sert.",
            "Quelle tâche répétitive vous prend le plus de temps chaque semaine ? Un exemple suffit.",
            "Qui prépare les devis et qui les relit avant l'envoi ?",
            "Combien de personnes utiliseraient la solution au quotidien ?",
            "Y a-t-il des documents à ne jamais sortir de l'entreprise ?",
          ].map((t, i) => ({ ordre: i + 1, texte: chiffrerParole(t), typeVise: "activite" })),
        },
      }),
    });
    return cheminQuestionnaire(q.id)!;
  };
  const id = randomUUID();
  const rappels = `/questionnaire/rappels/${id}/${jetonArretRelancesPreaudit(id)}`;
  writeFileSync(
    process.argv[2]!,
    JSON.stringify(
      {
        sessions: { formateur, vide, connecte, nomConnecte: sel },
        verifier,
        questionnaire: {
          ouvert: await questionnaire(),
          envoi: Object.fromEntries(
            await Promise.all(["320", "390", "768", "1440"].map(async (l) => [l, await questionnaire()])),
          ),
          deja: await questionnaire("reponse_recue"),
          invalide: `/questionnaire/${id}/${"A".repeat(43)}`,
        },
        rappels: {
          question: rappels,
          erreur: `${rappels}?erreur=panne`,
          fait: `${rappels}?fait=1`,
          essai: `${rappels}?essai=1`,
        },
      },
      null,
      1,
    ),
  );
  console.log("voisines semées");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
