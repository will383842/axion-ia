// Données INVENTÉES de la grande vérification de l'espace apporteur. Base LOCALE jetable seulement.
// Usage : APPORTEUR_BAC_A_SABLE=1 npx tsx audit-espace/outillage/semer.ts <sortie.json>
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

import {
  creerBrouillonImporte,
  type ChallengeImporte,
} from "@/features/apporteurs-reseau/challenge-import";
import { publierChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { demarragePublie } from "@/features/apporteurs-reseau/challenge-periode-personne";
import {
  ecrireReglement,
  erreursDesReglesPropres,
} from "@/features/apporteurs-reseau/challenge-regles-propres";
import { CONTRAT_VERSION_2_13 } from "@/features/apporteurs-reseau/contrat-v2-13";
import { ajouterEntreprise, ajouterPersonne } from "@/features/apporteurs-reseau/carnet/service";
import {
  cleApercuFlyerA5,
  cleFondFlyerA5,
  CLE_R2_CATALOGUE_2027,
  CLE_R2_FICHE_COMMISSIONS,
  CLE_R2_GUIDE,
  CLE_R2_LIVRET,
} from "@/features/apporteurs-reseau/documents-prives";
import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { ajouterMois, PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";
import {
  CLE_R2_CATALOGUE_2027_IMPRIMEUR,
  PAGES_CATALOGUE,
} from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";
import { fabriquerFondA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/__tests__/fond-essai";
import { FLYERS_A5 } from "@/features/apporteurs-reseau/supports/flyers-a5/modele";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { uploadToR2 } from "@/lib/r2-storage";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { creerFicheClientFictive } from "../../tests/e2e/apporteurs-ui/outillage/fiche-client-fictive";
import { ENTREPRISES } from "./entreprises.json.mjs";

const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1" ||
  cible.hostname !== "localhost" ||
  !/e2e/.test(cible.pathname)
)
  throw new Error("bac à sable local seulement");

const JOUR = 86_400_000;
const le = (j: string) => new Date(`${j}T12:00:00+01:00`);
const monde = (c: string, a: object) =>
  JSON.parse(
    execFileSync(
      "npx",
      ["tsx", "tests/e2e/apporteurs-ui/outillage/monde.ts", c, JSON.stringify(a)],
      { encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .pop()!,
  );
let n = 0;

async function fichiers() {
  for (const f of FLYERS_A5) {
    await uploadToR2(cleFondFlyerA5(f.cle), await fabriquerFondA5(f));
    const [w, h] = f.format === "a5" ? [640, 908] : [1280, 905];
    for (const face of ["recto", "verso"] as const) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#faf8f3"/><rect width="100%" height="38%" fill="#b23f16"/><circle cx="${w * 0.7}" cy="${h * 0.55}" r="${h * 0.14}" fill="#ffb000"/><rect y="83%" width="100%" height="17%" fill="#2a2520"/><text x="40" y="120" font-family="sans-serif" font-weight="800" font-size="46" fill="#fff">${f.cle}</text><text x="40" y="175" font-family="sans-serif" font-size="28" fill="#fff">fond fabriqué, ${face}</text></svg>`;
      await uploadToR2(
        cleApercuFlyerA5(f.cle, face),
        await sharp(Buffer.from(svg)).resize(w, h).webp().toBuffer(),
        "image/webp",
      );
    }
  }
  const pdf = async (pages: number, l = 595.28, h = 841.89) => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++)
      d.addPage([l, h]).drawText(`Document fabriqué, page ${i + 1}`, {
        x: 60,
        y: h - 90,
        size: 18,
      });
    return Buffer.from(await d.save());
  };
  await uploadToR2(CLE_R2_CATALOGUE_2027, await pdf(PAGES_CATALOGUE));
  await uploadToR2(CLE_R2_CATALOGUE_2027_IMPRIMEUR, await pdf(PAGES_CATALOGUE, 612.28, 858.9));
  for (const c of [CLE_R2_FICHE_COMMISSIONS, CLE_R2_LIVRET, CLE_R2_GUIDE])
    await uploadToR2(c, await pdf(2));
}

async function challenge(
  niveau: "demarrage" | "mensuel",
  titre: string,
  debutLe: string,
  finLe: string,
  paiementJusquAu: string,
  montants: number[],
  reserve = false,
) {
  const marches = montants.map((m, i) => ({
    seuil: i + 1,
    montantHtCents: m,
    typeRecompense: "argent" as const,
    libelleRecompense: null,
    libelle: `Niveau ${i + 1}`,
  }));
  const propres = {
    dureeIndividuelleJours: niveau === "demarrage" ? 60 : null,
    departAuPlusTotLe: niveau === "demarrage" ? debutLe : null,
    entrantsJusquAu: niveau === "demarrage" ? "2027-10-31" : null,
    fenetreMois: null,
    plafondBeneficiaires: null,
  };
  const r = reserve ? await demarragePublie() : null;
  const def = {
    niveau,
    debutLe,
    finLe,
    paiementJusquAu,
    marches,
    prixNetMinimumCents: 120_000,
    carenceJours: 30,
    propres,
    reserve: r ? { dureeJours: r.dureeJours, departLe: r.departLe } : null,
  };
  const err = erreursDesReglesPropres(def);
  if (err.length) throw new Error(err.join());
  const v: ChallengeImporte = {
    niveau,
    titre,
    debutLe,
    finLe,
    paiementJusquAu,
    reglement: ecrireReglement(def),
    prixNetMinimumCents: 120_000,
    carenceJours: 30,
    ...propres,
    paliers: marches,
    reserve: r,
  };
  const id = await creerBrouillonImporte(v, "audit", "données inventées");
  if (!id) throw new Error(`${titre} : non créé`);
  const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
  const p = await publierChallenge(id, "audit", c.majAt.toISOString(), {
    aujourdhui: "2027-01-02",
    confirmeDejaCommence: true,
    confirmeAffiche: true,
  });
  console.log(titre, JSON.stringify(p));
}

type Dossier = {
  e: number;
  recue: string;
  statut?: "reservee";
  facture?: string;
  payee?: string;
  versee?: string;
};
async function personne(
  prenom: string,
  signe: string,
  o: {
    version?: string;
    page?: boolean;
    dossiers?: Dossier[];
    carnet?: boolean;
    telephone?: string;
  } = {},
) {
  n++;
  const email = `${prenom.toLowerCase()}.${n}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii(prenom)!,
      nom: encryptPii("Exemple")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      siren: "987654324",
      denomination: `${prenom} Exemple`,
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      adresse: "12 rue de l'Exemple 69001 Lyon",
      telephone: encryptPii(`06 39 98 00 0${n % 10}`)!,
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: le(signe),
      signeParSocieteAt: le(signe),
      signatureApporteur: { version: o.version ?? CONTRAT_VERSION_2_13, nom: `${prenom} Exemple` },
    },
    select: { id: true, versionLien: true },
  });
  if (o.page)
    await prisma.teamMember.create({
      data: {
        slug: `${prenom.toLowerCase()}-lyon-audit-${n}`,
        category: "apporteur",
        status: "publie",
        firstName: prenom,
        jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
        bioMd: "Je présente Axion-IA.com aux dirigeants de PME de ma région.",
        languages: ["français"],
        questionnaireVersion: "v2",
        categoryAnswers: { commun: { presenteeComme: "collaborateur" }, categorie: {} },
        citySlug: "lyon",
        departmentCode: "69",
        locationLabel: "Lyon (69)",
        afficherVille: true,
        latitude: 45.76,
        longitude: 4.84,
        publicationConsentAt: le(signe),
        publicationConsentVersion: "audit",
        consentSource: "console",
        publishedAt: le(signe),
        validatedAt: le(signe),
        apporteurReseauId: a.id,
      },
    });
  for (const d of o.dossiers ?? []) {
    const e = ENTREPRISES[d.e]!;
    const u = `${n}-${d.e}`;
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a.id,
        siren: e.siren,
        denomination: e.denomination,
        personneNom: encryptPii("Camille Exemplaire")!,
        personneFonction: "Gérant",
        personneEmail: encryptPii(`contact.${u}@exemple.invalid`)!,
        recueAt: le(d.recue),
        statut: d.statut ?? "confirmee",
        ...(d.statut
          ? {}
          : {
              confirmeeAt: new Date(le(d.recue).getTime() + 2 * JOUR),
              protegeeJusquAt: ajouterMois(le(d.recue), PROTECTION_MOIS),
            }),
      },
    });
    await prisma.presentationEtablissement.create({
      data: { presentationId: p.id, siret: e.siret, entreprise: true },
    });
    if (d.statut)
      await prisma.presentationReservation
        .create({
          data: {
            presentationId: p.id,
            regle: "reservation",
            reserveeJusquAt: new Date(le(d.recue).getTime() + 30 * JOUR),
          },
        })
        .catch((x) => console.log("réservation :", String(x).slice(-200)));
    if (!d.facture) continue;
    const ht = 149_000;
    const lignes = [
      { designation: "Journée IA", offreCode: "journee-ia", quantite: 1, prixUnitaireHtCents: ht },
    ];
    const client = await creerFicheClientFictive({
      numero: `CLI-A-${u}`,
      raisonSociale: e.denomination,
      siren: e.siren,
      siret: e.siret,
    });
    const devis = await prisma.devis.create({
      data: {
        numero: `DEV-A-${u}`,
        activite: "formation",
        clientId: client.id,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        statut: "accepte",
        dateValidite: new Date(le(d.facture).getTime() + 30 * JOUR),
        sentAt: new Date(le(d.facture).getTime() - 5 * JOUR),
        acceptedAt: new Date(le(d.facture).getTime() - 3 * JOUR),
        journeeIa: true,
      },
    });
    const f = await prisma.factureFormation.create({
      data: {
        numero: `FAC-A-${u}`,
        activite: "formation",
        clientId: client.id,
        devisId: devis.id,
        destinataire: "entreprise",
        destinataireNom: e.denomination,
        montantHtCents: ht,
        montantTvaCents: 29_800,
        montantTtcCents: 178_800,
        lignes,
        statut: d.payee ? "payee" : "emise",
        emiseAt: le(d.facture),
        paidAt: d.payee ? le(d.payee) : null,
      },
    });
    if (d.payee)
      await prisma.commissionApporteur.create({
        data: {
          apporteurId: a.id,
          presentationId: p.id,
          factureId: f.id,
          activite: "formation",
          factureHtCents: ht,
          montantCents: 12_345,
          versionContrat: o.version ?? CONTRAT_VERSION_2_13,
          regleAppliquee: "journee_ia",
          palier: "journee-ia",
          statut: d.versee ? "versee" : "due",
          ...(d.versee
            ? {
                autofactureNumero: `AXI-APP-2026-0${n}${d.e}`,
                autofactureEmiseAt: new Date(le(d.payee).getTime() + 12 * JOUR),
                verseeAt: le(d.versee),
              }
            : {}),
        },
      });
  }
  if (o.carnet)
    for (const [i, nomP] of [
      [20, "Martin"],
      [21, "Durand"],
      [22, null],
    ] as const) {
      const e = ENTREPRISES[i]!;
      const r = (await ajouterEntreprise(a.id, {
        entreprise: e.denomination,
        ville: e.ville,
        numero: e.siret,
      })) as unknown as { id?: string };
      const ligne = await prisma.apporteurListe.findFirst({
        where: { apporteurId: a.id },
        orderBy: { creeLe: "desc" },
      });
      if (!ligne) console.log("carnet :", JSON.stringify(r));
      if (nomP && ligne)
        console.log(
          "personne :",
          JSON.stringify(
            await ajouterPersonne(a.id, ligne.id, {
              prenom: "Claude",
              nom: `${nomP}-Exemple`,
              fonction: "Gérant",
              email: `claude.${i}@exemple.invalid`,
              telephone: `06 39 98 01 0${i - 20}`,
            }),
          ),
        );
    }
  monde("contrat", { apporteurId: a.id });
  return {
    prenom,
    id: a.id,
    lien: `/apporteur/dossier/${a.id}/${jetonDossier(a.id, a.versionLien)}`,
  };
}

async function main() {
  await fichiers();
  monde("semer-villes", {});
  if (!(await prisma.challengeApporteur.count())) {
    await challenge(
      "mensuel",
      "Challenge de janvier (inventé)",
      "2027-01-01",
      "2027-01-31",
      "2027-03-02",
      [2_100, 5_300, 9_700],
    );
    await challenge(
      "demarrage",
      "Premiers pas (inventé)",
      "2026-12-01",
      "2027-12-31",
      "2028-03-01",
      [3_100, 7_300, 12_700],
    );
    await challenge(
      "mensuel",
      "Challenge de février (inventé)",
      "2027-02-01",
      "2027-02-28",
      "2027-04-01",
      [3_700, 8_300, 13_100],
      true,
    );
  }
  const actif: Dossier[] = [
    { e: 0, recue: "2026-10-05", facture: "2026-11-09", payee: "2026-11-20", versee: "2026-12-08" },
    { e: 1, recue: "2026-11-07", facture: "2026-12-10", payee: "2026-12-18" },
    { e: 3, recue: "2026-12-01" },
    { e: 2, recue: "2026-12-28", statut: "reservee" },
  ];
  const decal = (k: number) => actif.map((d) => ({ ...d, e: d.e + k }));
  const sortie = {
    premierjour: await personne("Nadia", "2027-01-02"),
    troismois: await personne("Paul", "2026-10-02"),
    actif: await personne("Karim", "2026-06-15", { page: true, dossiers: actif, carnet: true }),
    ancien: await personne("Marc", "2026-03-10", {
      version: "2.8",
      page: true,
      dossiers: decal(4),
    }),
    // Comptes des quatre utilisateurs : ils modifient leurs données, les photographies n'en dépendent pas.
    testNadia: await personne("Nadia", "2027-01-02"),
    testKarim: await personne("Karim", "2026-06-15", {
      page: true,
      dossiers: decal(30),
      carnet: true,
    }),
    testSophie: await personne("Sophie", "2026-09-01", { page: true, dossiers: decal(40) }),
    testPaul: await personne("Paul", "2026-10-02"),
    une: await personne("Lea", "2026-10-02", { dossiers: [{ e: 50, recue: "2026-12-01" }] }),
    ancien2: await personne("Marc", "2026-03-10", { version: "2.8", dossiers: decal(14) }),
  };
  for (const k of ["actif", "ancien", "testKarim", "testSophie"] as const)
    console.log(
      "relevé",
      JSON.stringify(
        monde("releve", { apporteurId: sortie[k].id, periode: "2026-12", envoye: true }),
      ),
    );
  writeFileSync(process.argv[2]!, JSON.stringify(sortie, null, 1));
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
