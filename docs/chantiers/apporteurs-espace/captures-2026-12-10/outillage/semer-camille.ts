// Semeur du « Camille Fictif » : base LOCALE jetable seulement (mêmes refus que monde.ts). Données inventées,
// e-mails en @example.test. Sortie : une ligne JSON { id, lien, lienExpire, ... }.
import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const JOUR = 86_400_000;
const now = Date.now();
const mode = process.argv[2] ?? "apporteur";

if (mode === "equipe-on") {
  for (const cle of Object.values(CLES_EQUIPE)) {
    const value = { actif: true, depuis: new Date(now - JOUR).toISOString() };
    await prisma.siteSetting.upsert({
      where: { key: cle },
      create: { key: cle, value },
      update: { value },
    });
  }
  process.stdout.write(`${JSON.stringify({ cles: Object.values(CLES_EQUIPE).length })}\n`);
  await prisma.$disconnect();
  process.exit(0);
}
if (mode === "equipe-off") {
  await prisma.siteSetting.deleteMany({ where: { key: { startsWith: "equipe." } } });
  process.stdout.write(`${JSON.stringify({ ok: true })}\n`);
  await prisma.$disconnect();
  process.exit(0);
}

const luhn = (x: string): boolean =>
  [...x].reverse().reduce((s, c, i) => {
    let d = Number(c);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    return s + d;
  }, 0) %
    10 ===
  0;
function siren(n: number): string {
  for (let i = 0; ; i++) {
    const c = String(900_000_000 + n * 1000 + i);
    if (luhn(c)) return c;
  }
}
function siret(s: string): string {
  for (let i = 1; i < 99999; i++) {
    const c = `${s}${String(i).padStart(5, "0")}`;
    if (luhn(c)) return c;
  }
  throw new Error("siret");
}

const email = "camille.fictif@example.test";
const dos = await prisma.apporteurReseau.create({
  data: {
    prenom: encryptPii("Camille")!,
    nom: encryptPii("Fictif")!,
    email: encryptPii(email)!,
    emailHash: hashEmailForLookup(email)!,
    telephone: encryptPii("0100000000")!,
    statut: "signe",
    siren: siren(1),
    denomination: "Camille Fictif Conseil",
    statutJuridique: "micro_entrepreneur",
    regimeTva: "franchise_293b",
    adresse: "1 rue de l'Exemple, 00000 Villefictive",
    iban: encryptPii("FR7630006000011234567890189")!,
    signeParApporteurAt: new Date(now - 60 * JOUR),
    signeParSocieteAt: new Date(now - 60 * JOUR),
    signatureApporteur: { version: "2.8", nom: "Camille Fictif" },
  },
  select: { id: true, versionLien: true },
});

async function presentation(n: number, nom: string, statut: "reservee" | "confirmee" | "terminee") {
  const s = siren(10 + n);
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: dos.id,
      siren: s,
      denomination: nom,
      personneNom: encryptPii("Personne Fictive")!,
      personneFonction: "Dirigeante",
      personneEmail: encryptPii(`contact${n}@example.test`)!,
      personneEmailHash: hashEmailForLookup(`contact${n}@example.test`)!,
      besoin: "Former l'équipe à l'IA (donnée inventée).",
      recueAt: new Date(now - (40 - n * 8) * JOUR),
      statut,
      ...(statut !== "reservee"
        ? {
            confirmeeAt: new Date(now - 20 * JOUR),
            protegeeJusquAt: new Date(now + (statut === "terminee" ? -5 : 150) * JOUR),
          }
        : {}),
    },
  });
  await prisma.presentationEtablissement.create({
    data: { presentationId: p.id, siret: siret(s), entreprise: true },
  });
  return { p, s };
}

const r = await presentation(1, "Boulangerie Exemple SARL", "reservee");
await prisma.presentationReservation.create({
  data: {
    presentationId: r.p.id,
    regle: "rendez_vous",
    reserveeJusquAt: new Date(now + 21 * JOUR),
  },
});
const v = await presentation(2, "Atelier Fictif SAS", "confirmee");
await prisma.presentationReservation.create({
  data: {
    presentationId: v.p.id,
    regle: "rendez_vous",
    reserveeJusquAt: new Date(now + 5 * JOUR),
    rendezVousPrisAt: new Date(now - 12 * JOUR),
    rendezVousAt: new Date(now - 7 * JOUR),
    rendezVousCle: "rencontre:exemple",
    validationSource: "rencontre",
    valideeAt: new Date(now - 7 * JOUR),
    valideeParId: "systeme",
  },
});
const t = await presentation(3, "Cabinet Imaginaire & Associés", "terminee");

// Une commission fictive sur l'entreprise validée : client, devis accepté, facture payée, commission due.
const client = await prisma.client.create({
  data: {
    numero: "CLI-FICTIF-1",
    raisonSociale: "Atelier Fictif SAS",
    siren: v.s,
    siret: siret(v.s),
  },
});
const lignes = [{ designation: "Prestation fictive", quantite: 1, prixUnitaireHtCents: 149_000 }];
const devis = await prisma.devis.create({
  data: {
    numero: "DEV-FICTIF-1",
    activite: "formation",
    clientId: client.id,
    lignes,
    montantTotalHtCents: 149_000,
    mentionTva: "TVA 20 %",
    statut: "accepte",
    dateValidite: new Date(now + 30 * JOUR),
    sentAt: new Date(now - 10 * JOUR),
    acceptedAt: new Date(now - 5 * JOUR),
    journeeIa: false,
  },
});
const facture = await prisma.factureFormation.create({
  data: {
    numero: "FAC-FICTIF-1",
    activite: "formation",
    clientId: client.id,
    devisId: devis.id,
    destinataire: "entreprise",
    destinataireNom: client.raisonSociale,
    montantHtCents: 149_000,
    montantTvaCents: 29_800,
    montantTtcCents: 178_800,
    lignes,
    statut: "payee",
    emiseAt: new Date(now - 4 * JOUR),
    paidAt: new Date(now - 1 * JOUR),
  },
});
await prisma.commissionApporteur.create({
  data: {
    apporteurId: dos.id,
    presentationId: v.p.id,
    factureId: facture.id,
    activite: "formation",
    factureHtCents: 149_000,
    montantCents: 50_000,
    statut: "due",
  },
});

// Page collaborateur publiée + deux candidats (demandes reçues via la page).
const membre = await prisma.teamMember.create({
  data: {
    apporteurReseauId: dos.id,
    slug: "camille-fictif",
    category: "apporteur",
    status: "publie",
    firstName: "Camille",
    jobTitle: "Apporteuse d'affaires indépendante (inventée)",
    headline: "Page d'exemple, données inventées",
    photoKind: "avatar",
    publishedAt: new Date(now - 30 * JOUR),
    validatedAt: new Date(now - 30 * JOUR),
  },
});
for (const [i, nom] of ["Candidat Fictif Un", "Candidate Fictive Deux"].entries()) {
  const mail = `candidat${i + 1}@example.test`;
  const sub = await prisma.submission.create({
    data: {
      type: "contact",
      locale: "fr",
      companyName: i ? "Garage Exemple" : "Studio Imaginaire",
      contactName: encryptPii(nom)!,
      contactEmail: encryptPii(mail)!,
      contactEmailHash: hashEmailForLookup(mail)!,
      details: { unifiedType: "contact", message: "Message inventé : j'aimerais en savoir plus." },
    },
  });
  await prisma.teamMemberDemande.create({
    data: {
      submissionId: sub.id,
      memberId: membre.id,
      apporteurId: dos.id,
      rappelSouhaite: i === 0,
      informe: "avec_coordonnees",
      transmiseAt: new Date(now - (i + 1) * JOUR),
      fenetreRappelFinAt: new Date(now + (3 - i) * JOUR),
    },
  });
}

const jeton = jetonDossier(dos.id, dos.versionLien);
const jetonFaux = jeton.slice(0, -4) + (jeton.endsWith("abcd") ? "wxyz" : "abcd");
process.stdout.write(
  `${JSON.stringify({ id: dos.id, lien: `/apporteur/dossier/${dos.id}/${jeton}`, lienExpire: `/apporteur/dossier/${dos.id}/${jetonFaux}`, presentations: { r: r.p.id, v: v.p.id, t: t.p.id } })}\n`,
);
await prisma.$disconnect();
process.exit(0);
