/**
 * Lecture de l'écran « origine des ventes » (lot 5-D7). Lecture SEULE : toute écriture passe par les
 * actions de l'origine (`actions-origine-console`). Appelée après la garde « super administrateur ».
 */
import {
  compteAuxChallenges,
  ORIGINES_VENTE,
  OBJET_HISTORIQUE_ORIGINE,
} from "@/features/apporteurs-reseau/origine-vente";
import { compteDansLaCommande } from "@/features/apporteurs-reseau/commandes";
import { horsGesteCommercial } from "@/features/apporteurs-reseau/geste-commercial";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { analyserLignesJourneeIa } from "@/features/apporteurs-reseau/regles";
import {
  dernierJourDeCreation,
  finEffective,
  jourParisDe,
  reglementExclutVentesAxion,
} from "@/features/apporteurs-reseau/challenge-regles";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export type Raison =
  | "formation_declaree"
  | "activite_a_classer"
  | "valeur_inconnue"
  | "deuxieme_commande"
  | "sans_entreprise"
  | "sans_devis"
  | "case_non_cochee"
  | "lignes_illisibles"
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
  /** La commande a déjà une ligne : on corrige. Sinon on pose. */
  posee: boolean;
  /** Valeur enregistrée ; `null` : aucune ligne. Une ligne qui écarte l'emporte. */
  origine: string | null;
  /** La même valeur sur toutes les lignes de la commande. */
  uniforme: boolean;
  /** Seule la reprise a écrit : la même valeur peut être choisie pour la confirmer. */
  confirmable: boolean;
  /** Rendue à l'apporteur quand la création des primes d'un challenge était finie. */
  primeAVerifier: boolean;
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
const COMPTE_SUPPRIME = "Compte supprimé";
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

/** Toutes les ventes à commission : formations déclarées sans origine, puis les douteuses, puis les récentes. */
export async function lireVentes(): Promise<Vente[]> {
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee"] },
    },
    select: { apporteurId: true, factureId: true, presentationId: true, activite: true },
  });
  if (commissions.length === 0) return [];
  const champs = {
    id: true,
    numero: true,
    devisId: true,
    emiseAt: true,
    lignes: true,
    statut: true,
    avoirDeId: true,
    montantHtCents: true,
  } as const;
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
  const avoirs = await prisma.factureFormation.findMany({
    where: { avoirDeId: { in: [...toutes.keys()] }, ...(await horsGesteCommercial()) },
    select: champs,
  });
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, journeeIa: true, lignes: true },
      })
    : [];
  const journees = new Set(devis.filter((d) => d.journeeIa).map((d) => d.id));
  const lignesDuDevis = new Map(devis.map((d) => [d.id, d.lignes]));
  // Challenges qui écartent les ventes trouvées par Axion-IA.com, avec leur période.
  const challenges = (
    await prisma.challengeApporteur.findMany({
      where: { statut: { in: ["publie", "archive"] } },
    })
  )
    .filter((c) => reglementExclutVentesAxion(c.reglement))
    .map((c) => {
      const iso = (d: Date) => d.toISOString().slice(0, 10);
      const debutLe = iso(c.debutLe);
      const finLe = iso(c.finLe);
      const fin = finEffective({
        debutLe,
        finLe,
        statut: c.statut,
        archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
      });
      const paiementJusquAu = c.paiementJusquAu ? iso(c.paiementJusquAu) : null;
      return { id: c.id, debutLe, fin, dernier: dernierJourDeCreation({ finLe, paiementJusquAu }) };
    });
  const aujourdhui = jourParisDe(new Date());
  const ids = [...toutes.keys()];
  // Une prime à valider ou décidée qui compte déjà la vente : plus rien à vérifier.
  const primes = challenges.length
    ? await prisma.challengePrime.findMany({
        where: {
          challengeId: { in: challenges.map((c) => c.id) },
          statut: { in: ["a_valider", "validee", "a_reprendre"] },
        },
        select: { challengeId: true, preuves: true },
      })
    : [];
  const dejaComptee = (challengeId: string, commande: readonly string[]) =>
    primes.some(
      (p) =>
        p.challengeId === challengeId &&
        Array.isArray(p.preuves) &&
        (p.preuves as Array<{ factureId?: string; factureCleId?: string } | null>).some(
          (x) => commande.includes(x?.factureId ?? "") || commande.includes(x?.factureCleId ?? ""),
        ),
    );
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
  const auteurDe = (a: string | null) =>
    a && UUID.test(a) ? (nomAdmin.get(a) ?? COMPTE_SUPPRIME) : PASSAGE;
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
  // Même date que le constat : la PREMIÈRE facture de la commande qui compte. La commission, elle, est
  // portée par la dernière (acompte puis solde).
  const jourDe = (siennes: typeof commissions) => {
    const cle = toutes.get(siennes[0]!.factureId)!;
    const commande = cle.devisId
      ? [...toutes.values()].filter((f) => f.devisId === cle.devisId)
      : [cle];
    return (
      commande
        .filter(
          (f) =>
            f.avoirDeId === null &&
            f.statut !== "brouillon" &&
            f.statut !== "annulee" &&
            compteDansLaCommande(f, avoirs),
        )
        .map((f) => f.emiseAt)
        .filter((d): d is Date => !!d)
        .map((d) => jourParisDe(d))
        .sort()[0] ?? ""
    );
  };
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
      // Comme le serveur : une ligne sur une seule facture vaut pour toute la commande.
      const posee = siennesLignes.length > 0;
      const uniforme = posee && unique(siennesLignes.map((l) => l.origine)).length === 1;
      const parUnePersonne = journal.some((h) => h.motif === "pose" || h.motif === "correction");
      const confirmee = uniforme && connue(siennesLignes[0]!.origine) && parUnePersonne;
      const ecritures = journal.filter((h) => siennesLignes.some((l) => l.factureId === h.objetId));
      const declarees = unique(
        siennes.map((c) => c.presentationId).filter((p): p is string => !!p),
      );
      const journee = !!devisId && journees.has(devisId);
      const raisons: Raison[] = [];
      if (!confirmee) {
        // La reprise n'écrit rien sur elle : on dit pourquoi elle attend.
        const attend = (activite: string) =>
          !posee &&
          !journee &&
          declarees.length > 0 &&
          siennes.some((c) => c.activite === activite);
        if (attend("formation")) raisons.push("formation_declaree");
        if (attend("inconnue")) raisons.push("activite_a_classer");
        if (ligne && !connue(ligne.origine)) raisons.push("valeur_inconnue");
        if (declarees.some((p) => vues.has(p))) raisons.push("deuxieme_commande");
        if (journee && declarees.length === 0) raisons.push("sans_entreprise");
        if (!devisId) raisons.push("sans_devis");
        // Les doutes de la reprise : une Journée dans les lignes sans la case, ou des lignes illisibles.
        if (!journee) {
          const lues = analyserLignesJourneeIa(
            devisId ? lignesDuDevis.get(devisId) : toutes.get(factureIds[0]!)!.lignes,
          );
          if (lues.journees >= 1) raisons.push("case_non_cochee");
          if (lues.ambigue) raisons.push("lignes_illisibles");
        }
        if (ecritures.some((h) => h.motif === "reprise")) raisons.push("reprise");
        if (raisons.length === 0) raisons.push("jamais_confirmee");
      }
      for (const p of declarees) vues.add(p);
      const rendueLe = journal
        .filter((h) => {
          const avant = valeur(h.avant);
          return !!avant && !compteAuxChallenges(avant) && compteAuxChallenges(valeur(h.apres));
        })
        .map((h) => jourParisDe(h.creeAt))
        .at(-1);
      const primeAVerifier =
        journee &&
        !!rendueLe &&
        compteAuxChallenges(ligne?.origine) &&
        challenges.some(
          (c) =>
            jour >= c.debutLe &&
            jour <= c.fin &&
            aujourdhui > c.dernier &&
            rendueLe >= c.dernier &&
            !dejaComptee(c.id, commande),
        );
      return {
        factureId: factureIds[0]!,
        numeros: factureIds.map((i) => toutes.get(i)!.numero).sort(),
        jour,
        apporteurs: unique(siennes.map((c) => apporteurs.get(c.apporteurId) ?? "Apporteur")),
        entreprise: declarees.map((p) => entreprises.get(p)).find(Boolean) ?? null,
        journee,
        posee,
        origine: ligne?.origine ?? null,
        uniforme,
        confirmable:
          uniforme && ecritures.length > 0 && ecritures.every((h) => h.motif === "reprise"),
        primeAVerifier,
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
  const doute = (v: Vente) => {
    if (v.raisons.includes("formation_declaree") || v.raisons.includes("activite_a_classer"))
      return 2;
    return v.raisons.some((r) => r !== "jamais_confirmee" && r !== "reprise") ? 1 : 0;
  };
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
