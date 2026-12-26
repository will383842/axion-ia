// Monde du parcours « demandes reçues depuis la page d'un collaborateur » (bac à sable LOCAL, données fictives).
// Crée en base locale : un apporteur signé AVEC sa page d'équipe publiée, les interrupteurs, une entreprise
// déjà suivie par un autre, un recul d'horloge. Les écrans, eux, sont toujours pilotés par le navigateur.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde-demandes.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` et `monde.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { VERSION_ACCORD_V3 } from "@/server/equipe/chef/accord";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const JOUR = 86_400_000;
const uniq = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

function luhn(x: string): boolean {
  return (
    [...x].reverse().reduce((s, c, i) => {
      let d = Number(c);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      return s + d;
    }, 0) %
      10 ===
    0
  );
}
function sirenFictif(): string {
  for (;;) {
    const c = String(900_000_000 + Math.floor(Math.random() * 99_999_999));
    if (luhn(c)) return c;
  }
}
function siretDe(siren: string): string {
  for (let i = 1; i < 100000; i++) {
    const c = `${siren}${String(i).padStart(5, "0")}`;
    if (luhn(c)) return c;
  }
  throw new Error("pas de siret");
}

/** Apporteur fictif signé + sa page d'équipe publiée (accord de publication v3 : il peut être informé). */
async function collab(): Promise<unknown> {
  const court = String(a["court"] ?? "collab");
  const email = `${court}.${uniq()}@exemple.invalid`;
  const maintenant = new Date();
  const statut = (["resilie", "refuse"] as const).find((x) => x === a["statut"]) ?? "signe";
  const r = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Camille")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut,
      ...(statut === "resilie" ? { resilieAt: maintenant } : {}),
      ...(statut === "refuse" ? { refuseAt: maintenant } : {}),
      siren: String(a["siren"] ?? sirenFictif()),
      denomination: "Apporteur Fictif",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      adresse: "12 rue de l'Exemple 69001 Lyon",
      signeParApporteurAt: new Date(maintenant.getTime() - 20 * JOUR),
      signeParSocieteAt: new Date(maintenant.getTime() - 19 * JOUR),
      signatureApporteur: { version: "2.8", nom: `Test ${court}` },
      // `sansEmpreinte` : fiche sans contrat archivé, pour voir un refus de proposition à l'écran.
      contratSigneSha256: a["sansEmpreinte"] === true ? null : "0".repeat(64),
    },
    select: { id: true, versionLien: true },
  });
  const slug = `demandes-${uniq()}`;
  const membre = await prisma.teamMember.create({
    data: {
      slug,
      category: "apporteur",
      status: "publie",
      firstName: "Camille",
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: "Je présente Axion-IA.com aux dirigeants de PME de ma région.",
      languages: ["français"],
      questionnaireVersion: "v2",
      categoryAnswers: {
        commun: { presenteeComme: "collaboratrice" },
        categorie: {
          etape_1_periode: "2009 – 2024",
          etape_1_texte: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
        },
      },
      citySlug: "lyon",
      departmentCode: "69",
      locationLabel: "Lyon (69)",
      afficherVille: true,
      latitude: 45.76,
      longitude: 4.84,
      publicationConsentAt: maintenant,
      publicationConsentVersion: VERSION_ACCORD_V3,
      consentSource: "console",
      publishedAt: maintenant,
      validatedAt: maintenant,
      apporteurReseauId: r.id,
    },
    select: { id: true },
  });
  if (a["pause"] === true) {
    await prisma.teamMemberReglage.create({
      data: {
        memberId: membre.id,
        information: "pause",
        motif: "demande_collaborateur",
        depuisAt: maintenant,
        parId: "e2e",
      },
    });
  }
  return {
    id: r.id,
    memberId: membre.id,
    slug,
    email,
    lien: `/apporteur/dossier/${r.id}/${jetonDossier(r.id, r.versionLien)}`,
  };
}

/** Interrupteurs `equipe.*` : `{ "contact_page": true, … }` ; les clés non citées ne bougent pas. */
async function interr(): Promise<unknown> {
  const depuis = new Date(Date.now() - 2 * JOUR).toISOString();
  for (const [court, actif] of Object.entries(a)) {
    const key = `equipe.${court}`;
    const value = { actif: actif === true, depuis: actif === true ? depuis : null };
    await prisma.siteSetting.upsert({
      where: { key },
      create: { key, value, category: "general", description: "e2e demandes" },
      update: { value },
    });
  }
  return { ok: true };
}

/** Valeur actuelle des interrupteurs `equipe.<clé>` cités (`{ cles: [...] }`) ; absente = null. */
async function interrLire(): Promise<unknown> {
  const cles = (a["cles"] as string[]).map((c) => `equipe.${c}`);
  const lignes = await prisma.siteSetting.findMany({ where: { key: { in: cles } } });
  const rendu: Record<string, unknown> = {};
  for (const c of a["cles"] as string[]) {
    rendu[c] = lignes.find((l) => l.key === `equipe.${c}`)?.value ?? null;
  }
  return rendu;
}

/** Remet les valeurs relevées par `interr_lire` ; une valeur null : la ligne créée par la tranche est retirée. */
async function interrRestaurer(): Promise<unknown> {
  for (const [court, valeur] of Object.entries(a["avant"] as Record<string, unknown>)) {
    const key = `equipe.${court}`;
    if (valeur === null) {
      await prisma.siteSetting.deleteMany({ where: { key } });
    } else {
      const value = valeur as object;
      await prisma.siteSetting.upsert({
        where: { key },
        create: { key, value, category: "general", description: "e2e demandes" },
        update: { value },
      });
    }
  }
  return { ok: true };
}

/** Une entreprise (SIREN) déjà présentée et protégée pour un AUTRE apporteur. */
async function suivie(): Promise<unknown> {
  const siren = String(a["siren"] ?? sirenFictif());
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: String(a["apporteurId"]),
      siren,
      denomination: String(a["denomination"] ?? `Entreprise Suivie ${uniq()}`),
      personneNom: encryptPii("Dupont Fictif")!,
      personneEmail: encryptPii(
        `contact.${uniq()}@exemple.invalide`.replace("invalide", "invalid"),
      )!,
      recueAt: new Date(Date.now() - 10 * JOUR),
      statut: "confirmee",
      confirmeeAt: new Date(Date.now() - 8 * JOUR),
      protegeeJusquAt: new Date(Date.now() + 170 * JOUR),
    },
    select: { id: true },
  });
  await prisma.presentationEtablissement.create({
    data: { presentationId: p.id, siret: siretDe(siren), entreprise: true },
  });
  return { siren, siret: siretDe(siren), presentationId: p.id };
}

/** SIRET fictif valide, avec son SIREN. */
function siret_(): unknown {
  const siren = sirenFictif();
  return { siren, siret: siretDe(siren) };
}

/** Les demandes d'un apporteur (état en base, sans aucune donnée de contact). */
async function demandes(): Promise<unknown> {
  const l = await prisma.teamMemberDemande.findMany({
    where: { apporteurId: String(a["apporteurId"]) },
    orderBy: { creeAt: "asc" },
    select: {
      id: true,
      informe: true,
      siret: true,
      rappelSouhaite: true,
      transmiseAt: true,
      fenetreRappelFinAt: true,
      rappelPersonneAt: true,
      repriseAt: true,
      repriseMotif: true,
      regime: true,
    },
  });
  return l;
}

/** Nombre de soumissions portant un e-mail donné (anti double clic). */
async function soumissions(): Promise<unknown> {
  const hash = hashEmailForLookup(String(a["email"]));
  const n = await prisma.submission.count({ where: { contactEmailHash: hash! } });
  return { n };
}

/** Recule l'horloge d'une demande : fin de fenêtre dépassée de `minutes`. */
async function depasser(): Promise<unknown> {
  const n = await prisma.teamMemberDemande.updateMany({
    where: { id: String(a["demandeId"]) },
    data: { fenetreRappelFinAt: new Date(Date.now() - Number(a["minutes"] ?? 30) * 60_000) },
  });
  return { n: n.count };
}

/** Ce que l'attribution a écrit (comptes seulement, aucune donnée de contact) : pour la comparer à l'écran. */
async function attributionEtat(): Promise<unknown> {
  const demandeId = String(a["demandeId"]);
  const apporteurId = String(a["apporteurId"]);
  const siren = String(a["siren"]);
  const d = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: { presentationId: true },
  });
  return {
    affectations: await prisma.apporteurAffectationForcee.count({ where: { demandeId } }),
    presentations: await prisma.presentationEntreprise.count({ where: { apporteurId, siren } }),
    presentationsToutes: await prisma.presentationEntreprise.count({ where: { siren } }),
    demandeLiee: d?.presentationId != null,
  };
}

/** Nombre de commissions d'un apporteur (aucune donnée de montant lue). */
async function commissions(): Promise<unknown> {
  return {
    n: await prisma.commissionApporteur.count({ where: { apporteurId: String(a["apporteurId"]) } }),
  };
}

/** Avenant « option d'appel » accepté et notifié (texte fictif) : ce que `avenantAppelEnVigueur` lit. */
async function avenantAppel(): Promise<unknown> {
  const hier = new Date(Date.now() - JOUR);
  await prisma.teamPageAvenant.create({
    data: {
      apporteurId: String(a["apporteurId"]),
      version: "option-appel-v1",
      texte: "Avenant fictif de bac à sable.",
      texteSha256: "0".repeat(64),
      statut: "accepte",
      proposeAt: new Date(Date.now() - 3 * JOUR),
      accepteAt: hier,
      preuve: { notifieAt: new Date(Date.now() - 2 * JOUR).toISOString() },
    },
  });
  return { ok: true };
}

/** Une demande de rappel reçue maintenant, fenêtre ouverte pour 3 h, pour un apporteur déjà semé. */
async function fenetre(): Promise<unknown> {
  const u = uniq();
  const email = `client.${u}@exemple.invalid`;
  const entreprise = `Boulangerie Fictive ${u}`;
  const maintenant = new Date();
  const membre = await prisma.teamMember.upsert({
    where: { slug: "membre-fictif-fenetre" },
    update: {},
    create: {
      slug: "membre-fictif-fenetre",
      category: "apporteur",
      status: "brouillon",
      firstName: "Fictif",
      jobTitle: "Apporteur fictif",
    },
    select: { id: true },
  });
  const s = await prisma.submission.create({
    data: {
      type: "contact",
      locale: "fr",
      companyName: entreprise,
      contactName: encryptPii("Alice Fictive")!,
      contactEmail: encryptPii(email)!,
      contactEmailHash: hashEmailForLookup(email)!,
      details: { unifiedType: "contact", message: `Bonjour, un essai ${u}.` },
    },
    select: { id: true },
  });
  await prisma.teamMemberDemande.create({
    data: {
      submissionId: s.id,
      memberId: membre.id,
      apporteurId: String(a["apporteurId"]),
      informe: "avec_coordonnees",
      creeAt: maintenant,
      transmiseAt: maintenant,
      fenetreRappelFinAt: new Date(maintenant.getTime() + 3 * 3_600_000),
    },
  });
  return { entreprise };
}

const table: Record<string, () => Promise<unknown> | unknown> = {
  avenant_appel: avenantAppel,
  commissions,
  attribution_etat: attributionEtat,
  collab,
  fenetre,
  interr,
  interr_lire: interrLire,
  interr_restaurer: interrRestaurer,
  suivie,
  siret: siret_,
  demandes,
  soumissions,
  depasser,
};
const f = commande ? table[commande] : undefined;
if (!f) throw new Error(`commande inconnue : ${String(commande)}`);
process.stdout.write(`${JSON.stringify(await f())}\n`);
await prisma.$disconnect();
