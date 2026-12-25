// Monde du parcours 29 (demande d'appel, de bout en bout par l'interface), bac à sable LOCAL, données fictives.
// Le client écrit par le vrai formulaire ; ces commandes ne font que poser le décor en base locale :
//  · `promouvoir` donne à la demande née du formulaire le régime « appel_v4 » en appelant le vrai moteur de réception
//    (`poserGarde`), puis place son horloge à un instant choisi (durées conservées : jamais d'attente réelle) ;
//  · `passage` joue le passage planifié d'échéance (celui du worker, qui ne tourne pas dans le bac à sable) ;
//  · `etat` relit la ligne et les prises en charge.
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde-parcours-appel.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { heureLimiteGarde, promesseClient } from "@/lib/equipe/garde-demande";
import { prisma } from "@/lib/prisma";
import {
  apresClotureAutreDeclaration,
  cloreDemandesPourAutreDeclaration,
  lireDemandesAppelOuvertes,
} from "@/features/apporteurs-reseau/cloture-autre-declaration";
import { passerEcheancesAppel } from "@/server/equipe/demandes/echeance-appel";
import { poserGarde } from "@/server/equipe/demandes/garde";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const MIN = 60_000;

/**
 * Pose l'offre d'appel sur une demande déjà écrite par le formulaire.
 * `recue` : l'instant fictif de réception (ex. « 2026-12-15T10:00:00+01:00 », un mardi) ;
 * `maintenant` : l'instant fictif où se joue le scénario (ex. « …T11:00:00+01:00 »).
 * Les écarts sont conservés, la ligne est replacée autour de l'heure RÉELLE.
 * `sansDecalage: true` : les heures posées par le moteur à l'heure réelle sont gardées telles quelles (la carte de l'espace
 * ne rouvre le 2e essai que si l'heure limite est celle que la règle calcule pour la réception).
 */
async function promouvoir(): Promise<unknown> {
  const id = String(a["demandeId"]);
  const recue = new Date(String(a["recue"]));
  const fictifMaintenant = new Date(String(a["maintenant"] ?? a["recue"]));
  const reel = new Date();
  const l = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id },
    select: { memberId: true, apporteurId: true, siren: true, siret: true, submissionId: true },
  });
  await prisma.teamMemberDemande.update({
    where: { id },
    data: {
      regime: "appel_v4",
      informe: "avec_coordonnees",
      gardeJusquAt: null,
      promesseClientAt: null,
      fenetreRappelFinAt: null,
      repriseAt: null,
      repriseMotif: null,
    },
  });
  const issue = await poserGarde(
    {
      id,
      memberId: l.memberId,
      apporteurId: l.apporteurId,
      siren: l.siren,
      siret: l.siret,
      regime: "appel_v4",
    },
    reel,
    null,
  );
  if (issue.statut === "garde" && a["sansDecalage"] !== true) {
    const decalage = reel.getTime() - fictifMaintenant.getTime();
    const limite = heureLimiteGarde(recue);
    await prisma.teamMemberDemande.update({
      where: { id },
      data: {
        creeAt: new Date(recue.getTime() + decalage),
        transmiseAt: new Date(recue.getTime() + decalage),
        gardeJusquAt: new Date(limite.getTime() + decalage),
        promesseClientAt: new Date(promesseClient(limite).getTime() + decalage),
      },
    });
  }
  return { statut: issue.statut, ...(await etat(id)) };
}

async function etat(idDemande?: string): Promise<Record<string, unknown>> {
  const id = idDemande ?? String(a["demandeId"]);
  const d = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id },
    select: {
      regime: true,
      informe: true,
      siren: true,
      siret: true,
      appelEtat: true,
      appelProlongations: true,
      appelContactId: true,
      repriseAt: true,
      repriseMotif: true,
      gardeJusquAt: true,
      appelJusquAt: true,
      rappelPersonneAt: true,
      campagneExclueAt: true,
      apporteurId: true,
    },
  });
  const j = await prisma.teamMemberDemandeAppel.findMany({
    where: { demandeId: id },
    select: { nature: true, controle: true, auteur: true },
  });
  const prises = d.siren
    ? await prisma.priseEnChargeSociete.findMany({
        where: { siren: d.siren },
        select: { siren: true, enregistreeAt: true },
      })
    : [];
  const presentations = d.siren
    ? await prisma.presentationEntreprise.findMany({
        where: { siren: d.siren },
        select: { statut: true, apporteurId: true },
      })
    : [];
  return {
    ...d,
    presentations: presentations
      .map((p) => `${p.statut}:${p.apporteurId === d.apporteurId ? "lui" : "autre"}`)
      .sort(),
    journal: j.map((x) => `${x.auteur}:${x.nature}:${x.controle}`).sort(),
    retenues: j.filter((x) => x.controle !== "non_retenue").length,
    prisesEnCharge: prises.length,
  };
}

/** Le passage planifié d'échéance (celui que le worker joue toutes les quelques minutes). */
async function passage(): Promise<unknown> {
  const r = await passerEcheancesAppel(new Date());
  return {
    reprises: r.reprises,
    sansOffre: r.sansOffre,
    repares: r.repares,
    echecs: r.echecs.length,
  };
}

/** Décale `delta` minutes (négatif : vers le passé) les heures limites de la demande. */
async function decaler(): Promise<unknown> {
  const id = String(a["demandeId"]);
  const delta = Number(a["minutes"]) * MIN;
  const d = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id },
    select: { gardeJusquAt: true, appelJusquAt: true },
  });
  await prisma.teamMemberDemande.update({
    where: { id },
    data: {
      ...(d.gardeJusquAt ? { gardeJusquAt: new Date(d.gardeJusquAt.getTime() + delta) } : {}),
      ...(d.appelJusquAt ? { appelJusquAt: new Date(d.appelJusquAt.getTime() + delta) } : {}),
    },
  });
  return etat(id);
}

/** Met la page du collaborateur « en pause » (réglage de l'information), comme le fait la console. */
async function pause(): Promise<unknown> {
  await prisma.teamMemberReglage.create({
    data: {
      memberId: String(a["memberId"]),
      information: "pause",
      motif: "demande_collaborateur",
      depuisAt: new Date(),
      parId: "e2e",
    },
  });
  return { ok: true };
}

/** Désactive le dossier de l'apporteur (résilié), comme une résiliation. */
async function resilier(): Promise<unknown> {
  await prisma.apporteurReseau.update({
    where: { id: String(a["apporteurId"]) },
    data: { statut: "resilie", resilieAt: new Date() },
  });
  return { ok: true };
}

/**
 * Un AUTRE apporteur (fictif) déclare et réserve l'entreprise de la demande : les vrais outils de clôture, appelés comme
 * `creerPresentation` les appelle (transaction Serializable, lecture puis clôture), puis la trace après la transaction.
 */
async function declarationAutre(): Promise<unknown> {
  const id = String(a["demandeId"]);
  const d = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { id },
    select: { siren: true, siret: true },
  });
  const maintenant = new Date();
  const closes = await prisma.$transaction(
    async (tx) => {
      const ouvertes = await lireDemandesAppelOuvertes(tx, {
        siren: String(d.siren),
        siret: d.siret,
        maintenant,
      });
      return cloreDemandesPourAutreDeclaration(tx, {
        ouvertes,
        apporteurId: "00000000-0000-4000-8000-0000000000e2",
        recueAt: maintenant,
      });
    },
    { isolationLevel: "Serializable" },
  );
  await apresClotureAutreDeclaration(closes);
  return { closes: closes.length, ...(await etat(id)) };
}

const commandes: Record<string, () => Promise<unknown>> = {
  declarationAutre,
  pause,
  resilier,
  promouvoir,
  passage,
  decaler,
  etat: () => etat(),
};
const f = commande ? commandes[commande] : undefined;
if (!f) throw new Error(`commande inconnue : ${String(commande)}`);
process.stdout.write(`${JSON.stringify(await f())}\n`);
await prisma.$disconnect();
// Le moteur importé peut ouvrir une connexion de file : on sort sans l'attendre.
process.exit(0);
