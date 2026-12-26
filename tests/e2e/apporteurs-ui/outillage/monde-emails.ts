// Monde de la recette 33 (e-mails réels), bac à sable LOCAL, données fictives. Ne fait que poser le décor en base
// (prénom accentué, dates déplacées, rendez-vous fictif) et appeler les VRAIS traitements planifiés du produit.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde-emails.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { verifierTransport } from "./transport-local";

// Avant tout import du produit : ses files ouvrent une connexion Redis dès leur chargement.
verifierTransport();

const { dateEnClairParis } = await import("@/features/apporteurs-reseau/emails-reservation-regles");
const { proposerPourRendezVous } =
  await import("@/features/apporteurs-reseau/rapprochement-rendez-vous");
const { passerReseauApporteurs } = await import("@/features/apporteurs-reseau/passage-quotidien");
const { decryptPii, encryptPii } = await import("@/lib/pii-crypto");
const { prisma } = await import("@/lib/prisma");
const { choisirRappelGarde } = await import("@/server/equipe/demandes/rappel-garde");
const { passerRappelsOffreAppel } = await import("@/server/equipe/demandes/rappel-offre-appel");
const { rejouerDecisionsMaintenues } = await import("@/server/equipe/demandes/decision-maintenue");
const { passerReponsesContacts } =
  await import("@/features/admin-submissions/reponses-entrantes-contact");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const JOUR = 86_400_000;

/** Prénom accentué (« prénom lisible » dans l'e-mail). */
async function prenommer(): Promise<unknown> {
  await prisma.apporteurReseau.update({
    where: { id: String(a["apporteurId"]) },
    data: { prenom: encryptPii(String(a["prenom"]))! },
  });
  return { ok: true };
}

/** La dernière présentation de l'apporteur, sa réservation et la date telle que l'e-mail doit la dire. */
async function presentation(): Promise<unknown> {
  const p = await prisma.presentationEntreprise.findFirst({
    where: { apporteurId: String(a["apporteurId"]) },
    orderBy: { recueAt: "desc" },
    select: {
      id: true,
      denomination: true,
      statut: true,
      recueAt: true,
      codeReservation: true,
      personneEmail: true,
    },
  });
  if (!p) return null;
  const r = await prisma.presentationReservation.findUnique({
    where: { presentationId: p.id },
    select: { reserveeJusquAt: true, echueAt: true, regle: true },
  });
  return {
    id: p.id,
    denomination: p.denomination,
    statut: p.statut,
    code: p.codeReservation,
    emailPersonne: p.personneEmail ? decryptPii(p.personneEmail) : null,
    regle: r?.regle ?? null,
    terme: r ? dateEnClairParis(r.reserveeJusquAt) : null,
  };
}

/** Déplace le terme de la réservation à « maintenant + jours » (négatif : passé) ; la déclaration recule d'autant. */
async function deplacer(): Promise<unknown> {
  const id = String(a["presentationId"]);
  const terme = new Date(Date.now() + Number(a["jours"]) * JOUR);
  await prisma.presentationReservation.update({
    where: { presentationId: id },
    data: { reserveeJusquAt: terme },
  });
  await prisma.presentationEntreprise.update({
    where: { id },
    data: { recueAt: new Date(terme.getTime() - 60 * JOUR) },
  });
  return { terme: dateEnClairParis(terme) };
}

/** Le passage quotidien du réseau d'apporteurs, tel que le worker le joue. */
async function passage(): Promise<unknown> {
  const b = await passerReseauApporteurs(new Date());
  return {
    reservationsBientotEchues: b.reservationsBientotEchues,
    reservationsEchues: b.reservationsEchues,
    erreurs: b.erreurs,
  };
}

/**
 * Un rendez-vous Calendly fictif, confirmé, pris par le lien `decl-<code>` avec une AUTRE adresse que la personne
 * déclarée ; puis le vrai rapprochement. Rend les propositions créées (présentation et motif).
 */
async function rendezVous(): Promise<unknown> {
  const u = `${Date.now()}`;
  const maintenant = new Date();
  const ev = await prisma.calendlyEvent.create({
    data: {
      eventTypeName: "Échange découverte (fictif)",
      eventTypeSlug: "diagnostic",
      startTime: new Date(maintenant.getTime() + 3 * JOUR),
      inviteeUri: `https://api.calendly.com/fictif/invitee/${u}`,
      eventUri: `https://api.calendly.com/fictif/event/${u}`,
      enrichedAt: maintenant,
      rawPayload: {
        _refreshedAt: maintenant.toISOString(),
        invitee: {
          // Domaine propre à ce rendez-vous : sinon le domaine commun des données fictives rapproche aussi par « entreprise ».
          email: `autre.personne@rdv-${u}.exemple.invalid`,
          created_at: maintenant.toISOString(),
          tracking: { utm_term: `decl-${String(a["code"])}` },
        },
      },
    },
    select: { id: true },
  });
  const creees = await proposerPourRendezVous({ calendlyEventId: ev.id });
  const propositions = await prisma.propositionRendezVousPresentation.findMany({
    where: { rendezVousCle: { contains: ev.id } },
    select: { presentationId: true, motif: true },
  });
  return { creees, propositions };
}

/** Met la fin de l'offre dans `minutes` minutes, puis joue le passage du rappel avant la fin (A2). */
async function rappelOffre(): Promise<unknown> {
  if (a["minutes"] !== undefined) {
    await prisma.teamMemberDemande.update({
      where: { id: String(a["demandeId"]) },
      data: { gardeJusquAt: new Date(Date.now() + Number(a["minutes"]) * 60_000) },
    });
  }
  const r = await passerRappelsOffreAppel(new Date());
  return { mis: r.mis, echecs: r.echecs.map((e) => e.name) };
}

/** Pose à la main un code de réservation (pour éprouver l'interrupteur éteint sur une ligne qui en porte un). */
async function poserCode(): Promise<unknown> {
  await prisma.presentationEntreprise.update({
    where: { id: String(a["presentationId"]) },
    data: { codeReservation: String(a["code"]) },
  });
  return { ok: true };
}

/** Le choix « rappel une heure avant », posé par la fonction du produit que la case de l'espace appelle. */
async function cocherRappel(): Promise<unknown> {
  return { ok: await choisirRappelGarde(String(a["apporteurId"]), true) };
}

/** La dernière ligne d'appel notée par l'apporteur sur une demande. */
async function ligneAppel(): Promise<unknown> {
  return prisma.teamMemberDemandeAppel.findFirst({
    where: { demandeId: String(a["demandeId"]), auteur: "apporteur" },
    orderBy: { declareAt: "desc" },
    select: { id: true, controle: true },
  });
}

/** Le journal des e-mails d'une adresse : gabarit et état (aucune adresse, aucun contenu en sortie). */
async function journal(): Promise<unknown> {
  return prisma.emailLog.findMany({
    where: { recipient: String(a["adresse"]) },
    orderBy: { createdAt: "asc" },
    select: { template: true, status: true, error: true },
  });
}

/** Le rejeu des décisions d'examen non parties, comme le worker, `minutes` minutes plus tard (délai du 1er essai). */
async function rejeuDecisions(): Promise<unknown> {
  const r = await rejouerDecisionsMaintenues(
    new Date(Date.now() + Number(a["minutes"] ?? 0) * 60_000),
  );
  return { rejouees: r.rejouees, abandons: r.abandons, echecs: r.echecs.map((e) => e.name) };
}

/**
 * Le VRAI relevé des réponses des contacts, avec une FAUSSE boîte Zoho (aucune connexion) qui contient un seul message
 * écrit depuis l'adresse du client de la demande.
 */
async function reponseClient(): Promise<unknown> {
  const u = `${Date.now()}`;
  const message = {
    messageId: u,
    folderId: "1",
    fromAddress: `Client Fictif <${String(a["adresse"])}>`,
    subject: "Re: votre message (essai fictif)",
    summary: "Oui, rappelez-moi.",
    receivedAt: new Date(),
  };
  const r = await passerReponsesContacts({
    env: { CONTACTS_REPONSES_RECUES_ENABLED: "true" },
    client: {
      listerMessagesRecus: async () => ({ messages: [message], complet: true }),
      listerMessagesIndesirables: async () => ({ messages: [], complet: true }),
      lireEntetes: async () => ({}),
      lireContenu: async () => "<p>Oui, rappelez-moi.</p>",
    },
  });
  return { enregistrees: r.enregistrees, erreurs: r.erreurs, suspendu: r.suspendu ?? null };
}

const commandes: Record<string, () => Promise<unknown>> = {
  prenommer,
  presentation,
  deplacer,
  passage,
  rendezVous,
  poserCode,
  cocherRappel,
  rappelOffre,
  rejeuDecisions,
  reponseClient,
  ligneAppel,
  journal,
};
const f = commande ? commandes[commande] : undefined;
if (!f) throw new Error(`commande inconnue : ${String(commande)}`);
process.stdout.write(`\n${JSON.stringify(await f())}\n`);
await prisma.$disconnect();
// Le produit importé ouvre des connexions de file : on sort sans les attendre.
process.exit(0);
