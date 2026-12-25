// Monde du parcours 28 (gestes d'appel de l'espace), bac à sable LOCAL, données fictives.
// Pose une demande du régime « appel_v4 » pour un apporteur déjà semé (`semer`), décale ses heures limites,
// relit les lignes. Aucun interrupteur n'est touché. Les écrans sont toujours pilotés par le navigateur.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde-appel.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { encryptPii } from "@/lib/pii-crypto";
import { heureLimiteGarde } from "@/lib/equipe/garde-demande";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const MIN = 60_000;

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

/**
 * Une demande « appel_v4 » : à prendre, reçue maintenant. L'heure limite est celle que le site pose lui-même
 * (`heureLimiteGarde`), pour que la carte sache en déduire la limite de départ (phrase du second essai).
 * Un membre fictif porte la demande : les traces d'équipe s'écrivent pour de bon (clé étrangère respectée).
 */
async function demande(): Promise<unknown> {
  const u = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `client.${u}@exemple.invalid`;
  const entreprise = `Boulangerie Fictive ${u}`;
  const maintenant = new Date();
  const garde = heureLimiteGarde(maintenant);
  const membre = await prisma.teamMember.upsert({
    where: { slug: "membre-fictif-appel" },
    update: {},
    create: {
      slug: "membre-fictif-appel",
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
      contactPhone: encryptPii("+33612345678")!,
      details: { unifiedType: "contact", message: `Bonjour, un essai ${u}.` },
    },
    select: { id: true },
  });
  const d = await prisma.teamMemberDemande.create({
    data: {
      submissionId: s.id,
      memberId: membre.id,
      informe: "avec_coordonnees",
      apporteurId: String(a["apporteurId"]),
      siren: sirenFictif(),
      regime: "appel_v4",
      transmiseAt: maintenant,
      creeAt: maintenant,
      gardeJusquAt: garde,
      promesseClientAt: new Date(garde.getTime() + 60 * MIN),
    },
    select: { id: true },
  });
  return { id: d.id, entreprise };
}

/** Fait passer l'heure limite : `gardeJusquAt` et, si la demande est prise, `appelJusquAt` sont mis `minutes` minutes dans le PASSÉ. */
async function echeance(): Promise<unknown> {
  const passe = new Date(Date.now() - Number(a["minutes"] ?? 5) * MIN);
  const id = String(a["demandeId"]);
  const l = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id },
    select: { appelEtat: true },
  });
  await prisma.teamMemberDemande.update({
    where: { id },
    data: { gardeJusquAt: passe, ...(l.appelEtat ? { appelJusquAt: passe } : {}) },
  });
  return { ok: true };
}

/**
 * Fait passer l'heure limite DE DÉPART sans fermer la demande en cours (elle a déjà été prolongée par un 1er essai) :
 * la réception recule de 10 jours, la limite de garde est recalculée comme le site la calcule (donc lisible par la
 * carte), et la prise et l'essai déjà notés sont reculés juste avant elle.
 */
async function departPasse(): Promise<unknown> {
  const id = String(a["demandeId"]);
  const creeAt = new Date(Date.now() - 10 * 24 * 60 * MIN);
  const garde = heureLimiteGarde(creeAt);
  const avant = (min: number) => new Date(garde.getTime() - min * MIN);
  await prisma.teamMemberDemande.update({
    where: { id },
    data: { creeAt, gardeJusquAt: garde, appelPrisAt: avant(30) },
  });
  await prisma.teamMemberDemandeAppel.updateMany({
    where: { demandeId: id, nature: "essai" },
    data: { faitAt: avant(10), declareAt: avant(10) },
  });
  return { ok: true };
}

async function lire(): Promise<unknown> {
  const l = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id: String(a["demandeId"]) },
    select: { appelEtat: true, appelProlongations: true, regime: true, appelContactId: true },
  });
  // Traces d'équipe : les gestes écrivent « demande.appel_* » avec l'identifiant de la demande (jamais de donnée du client).
  const traces = await prisma.teamMemberEvent.findMany({
    where: {
      action: { startsWith: "demande.appel" },
      details: { path: ["demandeId"], equals: String(a["demandeId"]) },
    },
    select: { action: true },
  });
  const j = await prisma.teamMemberDemandeAppel.findMany({
    where: { demandeId: String(a["demandeId"]) },
    select: { nature: true, controle: true },
  });
  return {
    ...l,
    traces: traces.map((t) => t.action).sort(),
    journal: j.map((x) => x.nature).sort(),
    retenues: j
      .filter((x) => x.controle !== "non_retenue")
      .map((x) => x.nature)
      .sort(),
  };
}

const commandes: Record<string, () => Promise<unknown>> = { demande, echeance, departPasse, lire };
const f = commande ? commandes[commande] : undefined;
if (!f) throw new Error(`commande inconnue : ${commande}`);
// eslint-disable-next-line no-console -- sortie voulue de l'outil : une ligne JSON de données fictives, lue par le parcours
console.log(JSON.stringify(await f()));
await prisma.$disconnect();
