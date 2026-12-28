/**
 * Challenges d'apporteurs — reprise de l'origine des ventes existantes (lot 5-C1). Relançable : une
 * commande qui a déjà sa ligne n'est pas touchée. Aucune commission n'est modifiée.
 *
 * Journée dont l'entreprise a été déclarée par l'apporteur : « trouvée par l'apporteur » ; vente sans
 * aucune Journée : « trouvée par Axion ». Dans le doute (Journée sans entreprise déclarée, Journée dans
 * les lignes sans la case du devis, lignes illisibles), rien n'est écrit : la vente est listée « à
 * vérifier », à chaque passage, jusqu'à ce qu'une personne pose, corrige ou confirme son origine.
 */
import { prisma } from "@/lib/prisma";

import {
  compteAuxChallenges,
  DELAIS,
  historique,
  OBJET_HISTORIQUE_ORIGINE,
  verrouOrigine,
  type OrigineVente,
} from "./origine-vente";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";
import { analyserLignesJourneeIa } from "./regles";

export interface BilanReprise {
  /** Factures : une ligne écrite par facture qui porte une commission. */
  posees: number;
  dejaPosees: number;
  /** Une facture par commande incertaine : à vérifier par une personne. */
  aVerifier: string[];
}

export async function reprendreOrigines(adminId: string, maintenant: Date): Promise<BilanReprise> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee"] },
    },
    select: { factureId: true, presentationId: true, activite: true },
  });
  const ids = [...new Set(commissions.map((c) => c.factureId))];
  const bilan: BilanReprise = { posees: 0, dejaPosees: 0, aVerifier: [] };
  if (ids.length === 0) return bilan;
  // Un complément ou une reprise n'a aucune facture derrière : il n'est pas repris.
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: { id: true, devisId: true, lignes: true },
  });
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, journeeIa: true, lignes: true },
      })
    : [];
  const journees = new Set(devis.filter((d) => d.journeeIa).map((d) => d.id));
  const lignesDuDevis = new Map(devis.map((d) => [d.id, d.lignes]));
  // Une origine vaut pour toute la commande : posée sur n'importe laquelle de ses factures, elle suffit.
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: { id: true, devisId: true },
      })
    : [];
  const toutes = [...new Set([...ids, ...soeurs.map((f) => f.id)])];
  const posees = await prisma.venteOrigine.findMany({
    where: { factureId: { in: toutes } },
    select: { factureId: true, origine: true },
  });
  const ecritures = await prisma.challengeHistorique.findMany({
    where: { objetType: OBJET_HISTORIQUE_ORIGINE, objetId: { in: posees.map((o) => o.factureId) } },
    select: { objetId: true, motif: true },
  });
  const vuesParUnePersonne = new Set(
    ecritures.filter((h) => h.motif !== "reprise").map((h) => h.objetId),
  );

  const commandes = new Map<string, typeof factures>();
  for (const f of factures) {
    const cle = f.devisId ?? f.id;
    commandes.set(cle, [...(commandes.get(cle) ?? []), f]);
  }
  for (const [cle, siennes] of commandes) {
    const premiere = siennes[0]!;
    const devisId = premiere.devisId;
    const factureIds = siennes.map((f) => f.id);
    const commandeIds = devisId
      ? soeurs.filter((f) => f.devisId === devisId).map((f) => f.id)
      : factureIds;
    const journee = !!devisId && journees.has(devisId);
    const declaree = commissions.some(
      (c) => c.presentationId !== null && factureIds.includes(c.factureId),
    );
    const lues = analyserLignesJourneeIa(devisId ? lignesDuDevis.get(devisId) : premiere.lignes);
    // Une formation déclarée par l'apporteur n'est jamais écrite « Axion » d'office. « inconnue » : activité
    // pas encore classée, ce peut être une formation.
    const formation =
      declaree &&
      commissions.some(
        (c) => ["formation", "inconnue"].includes(c.activite) && factureIds.includes(c.factureId),
      );
    const incertaine = journee ? !declaree : formation || lues.journees >= 1 || lues.ambigue;
    const deja = posees.filter((o) => commandeIds.includes(o.factureId));
    if (deja.length > 0) {
      bilan.dejaPosees += factureIds.length;
      // Écrite par un passage, jamais vue par une personne : une Journée écartée ou douteuse reste signalée.
      const jamaisVue = !deja.some((o) => vuesParUnePersonne.has(o.factureId));
      const ecartee = journee && deja.some((o) => !compteAuxChallenges(o.origine));
      if (jamaisVue && (incertaine || ecartee)) bilan.aVerifier.push(premiere.id);
      continue;
    }
    if (incertaine) {
      bilan.aVerifier.push(premiere.id);
      continue;
    }
    const origine: OrigineVente = journee ? "trouvee_par_apporteur" : "trouvee_par_axion";
    const ecrite = await prisma.$transaction(async (tx) => {
      await verrouOrigine(tx, cle);
      // Relue SOUS le verrou : une personne ou un autre passage a pu poser l'origine entre-temps.
      const entreTemps = await tx.venteOrigine.findMany({
        where: { factureId: { in: commandeIds } },
        select: { factureId: true },
      });
      if (entreTemps.length > 0) return false;
      for (const factureId of factureIds) {
        await tx.venteOrigine.create({
          data: { factureId, origine, poseePar: adminId, poseeLe: maintenant },
        });
        await tx.challengeHistorique.create({
          data: historique(factureId, null, origine, adminId, "reprise"),
        });
      }
      return true;
    }, DELAIS);
    bilan[ecrite ? "posees" : "dejaPosees"] += factureIds.length;
  }
  return bilan;
}
