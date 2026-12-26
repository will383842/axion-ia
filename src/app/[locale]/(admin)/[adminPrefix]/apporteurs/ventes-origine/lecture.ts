/**
 * Lecture de l'écran « origine des ventes » (lot 5-D7). Lecture SEULE : toute écriture passe par les
 * actions de l'origine (`actions-origine-console`). Appelée après la garde « super administrateur ».
 */
import {
  ORIGINES_VENTE,
  OBJET_HISTORIQUE_ORIGINE,
} from "@/features/apporteurs-reseau/origine-vente";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export type Raison =
  | "valeur_inconnue"
  | "deuxieme_commande"
  | "sans_entreprise"
  | "sans_devis"
  | "reprise"
  | "jamais_confirmee";

export interface Evenement {
  le: string;
  avant: string | null;
  apres: string | null;
  auteur: string;
  evenement: string;
}

export interface Vente {
  /** Facture à commission visée par les actions. */
  factureId: string;
  numeros: string[];
  jour: string;
  apporteurs: string[];
  entreprise: string | null;
  journee: boolean;
  /** Toutes les factures à commission ont leur ligne : on corrige. Sinon on pose. */
  posee: boolean;
  /** Valeur enregistrée ; `null` : aucune ligne. Une ligne qui écarte l'emporte. */
  origine: string | null;
  /** La même valeur partout : la choisir de nouveau serait refusé. */
  uniforme: boolean;
  poseePar: string | null;
  poseeLe: string | null;
  preuve: string | null;
  motif: string | null;
  historique: Evenement[];
  /** Vide : une personne a confirmé l'origine. */
  raisons: Raison[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PASSAGE = "Passage automatique";
const unique = <T>(l: readonly T[]) => [...new Set(l)];
const valeur = (j: unknown): string | null => {
  const o = (j as { origine?: unknown } | null | undefined)?.origine;
  return typeof o === "string" ? o : null;
};
const connue = (o: string) => (ORIGINES_VENTE as readonly string[]).includes(o);

export async function nomsApporteurs(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const lus = await prisma.apporteurReseau.findMany({
    where: { id: { in: unique(ids) } },
    select: { id: true, prenom: true, nom: true },
  });
  return new Map(
    lus.map((a) => [
      a.id,
      [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim() || "Apporteur",
    ]),
  );
}

/** Toutes les ventes à commission, les plus douteuses d'abord puis les plus récentes. */
export async function lireVentes(): Promise<Vente[]> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee"] },
    },
    select: { apporteurId: true, factureId: true, presentationId: true },
  });
  if (commissions.length === 0) return [];
  const champs = { id: true, numero: true, devisId: true, emiseAt: true } as const;
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: unique(commissions.map((c) => c.factureId)) } },
    select: champs,
  });
  const devisIds = unique(factures.map((f) => f.devisId).filter((d): d is string => !!d));
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: champs,
      })
    : [];
  const toutes = new Map([...soeurs, ...factures].map((f) => [f.id, f]));
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, journeeIa: true },
      })
    : [];
  const journees = new Set(devis.filter((d) => d.journeeIa).map((d) => d.id));
  const ids = [...toutes.keys()];
  const lignes = await prisma.venteOrigine.findMany({ where: { factureId: { in: ids } } });
  const historique = await prisma.challengeHistorique.findMany({
    where: { objetType: OBJET_HISTORIQUE_ORIGINE, objetId: { in: ids } },
    orderBy: { creeAt: "asc" },
  });
  const auteurs = unique(
    [...lignes.map((l) => l.poseePar), ...historique.map((h) => h.auteur)].filter(
      (a): a is string => !!a && UUID.test(a),
    ),
  );
  const admins = auteurs.length
    ? await prisma.adminUser.findMany({
        where: { id: { in: auteurs } },
        select: { id: true, name: true },
      })
    : [];
  const nomAdmin = new Map(admins.map((a) => [a.id, a.name]));
  const auteurDe = (a: string | null) => (a ? (nomAdmin.get(a) ?? PASSAGE) : PASSAGE);
  const presentations = unique(
    commissions.map((c) => c.presentationId).filter((p): p is string => !!p),
  );
  const entreprises = new Map(
    (presentations.length
      ? await prisma.presentationEntreprise.findMany({
          where: { id: { in: presentations } },
          select: { id: true, denomination: true },
        })
      : []
    ).map((p) => [p.id, p.denomination]),
  );
  const apporteurs = await nomsApporteurs(commissions.map((c) => c.apporteurId));

  // Une commande = un devis ; une facture sans devis est sa propre commande.
  const commandes = new Map<string, typeof commissions>();
  for (const c of commissions) {
    const f = toutes.get(c.factureId);
    if (!f) continue; // complément ou reprise : aucune facture derrière
    const cle = f.devisId ?? f.id;
    commandes.set(cle, [...(commandes.get(cle) ?? []), c]);
  }

  const vues = new Set<string>(); // entreprises déclarées déjà passées commande
  const jourDe = (siennes: typeof commissions) =>
    siennes
      .map((c) => toutes.get(c.factureId)!.emiseAt)
      .filter((d): d is Date => !!d)
      .map((d) => jourParisDe(d))
      .sort()[0] ?? "";
  const ventes = [...commandes.entries()]
    .map(([cle, siennes]) => ({ cle, siennes, jour: jourDe(siennes) }))
    .sort((a, b) => a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle))
    .map(({ siennes, jour }): Vente => {
      const factureIds = unique(siennes.map((c) => c.factureId));
      const devisId = toutes.get(factureIds[0]!)!.devisId;
      const commande = devisId ? ids.filter((i) => toutes.get(i)!.devisId === devisId) : factureIds;
      const siennesLignes = lignes.filter((l) => commande.includes(l.factureId));
      const ligne =
        siennesLignes.find((l) => l.origine !== "trouvee_par_apporteur") ?? siennesLignes[0];
      const journal = historique.filter((h) => commande.includes(h.objetId));
      const parFacture = factureIds.map((i) => ({
        ligne: siennesLignes.find((l) => l.factureId === i),
        dernier: journal.filter((h) => h.objetId === i).at(-1),
      }));
      const posee = parFacture.every((p) => p.ligne);
      const confirmee =
        posee &&
        siennesLignes.every((l) => connue(l.origine)) &&
        parFacture.every((p) => p.dernier?.motif === "pose" || p.dernier?.motif === "correction");
      const declarees = unique(
        siennes.map((c) => c.presentationId).filter((p): p is string => !!p),
      );
      const journee = !!devisId && journees.has(devisId);
      const raisons: Raison[] = [];
      if (!confirmee) {
        if (ligne && !connue(ligne.origine)) raisons.push("valeur_inconnue");
        if (journee && declarees.some((p) => vues.has(p))) raisons.push("deuxieme_commande");
        if (journee && declarees.length === 0) raisons.push("sans_entreprise");
        if (!devisId) raisons.push("sans_devis");
        if (parFacture.some((p) => p.dernier?.motif === "reprise")) raisons.push("reprise");
        if (raisons.length === 0) raisons.push("jamais_confirmee");
      }
      for (const p of declarees) vues.add(p);
      return {
        factureId: factureIds[0]!,
        numeros: factureIds.map((i) => toutes.get(i)!.numero).sort(),
        jour,
        apporteurs: unique(siennes.map((c) => apporteurs.get(c.apporteurId) ?? "Apporteur")),
        entreprise: declarees.map((p) => entreprises.get(p)).find(Boolean) ?? null,
        journee,
        posee,
        origine: ligne?.origine ?? null,
        uniforme: posee && unique(parFacture.map((p) => p.ligne!.origine)).length === 1,
        poseePar: ligne ? auteurDe(ligne.poseePar) : null,
        poseeLe: ligne ? jourParisDe(ligne.poseeLe) : null,
        preuve: ligne?.preuve ?? null,
        motif: ligne?.motif ?? null,
        historique: journal.map((h) => ({
          le: jourParisDe(h.creeAt),
          avant: valeur(h.avant),
          apres: valeur(h.apres),
          auteur: auteurDe(h.auteur),
          evenement: h.motif ?? "",
        })),
        raisons,
      };
    });
  const doute = (v: Vente) =>
    v.raisons.some((r) => r !== "jamais_confirmee" && r !== "reprise") ? 1 : 0;
  return ventes.sort((a, b) => doute(b) - doute(a) || b.jour.localeCompare(a.jour));
}

/** Numéro de la facture (ou du devis) derrière une Journée écartée. */
export async function numerosDesCibles(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const where = { id: { in: unique(ids) } };
  const select = { id: true, numero: true } as const;
  const [factures, devis] = await Promise.all([
    prisma.factureFormation.findMany({ where, select }),
    prisma.devis.findMany({ where, select }),
  ]);
  return new Map([...factures, ...devis].map((x) => [x.id, x.numero]));
}
