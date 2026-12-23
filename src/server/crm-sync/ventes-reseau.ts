/**
 * Ventes par apporteur, pour le CRM (CRM10, partie 1) : le CALCUL seul. Rien n'est envoyé ni
 * branché.
 *
 * Une vente = une COMMANDE (devis, sinon facture seule) entièrement payée, une fois par apporteur ;
 * son montant est le HT payé net des avoirs (`etatDeLaCommande`), son jour celui du paiement
 * intégral à Paris. Aucune somme due à l'apporteur, aucune donnée bancaire ni adresse ne sort.
 *
 * Jamais un zéro silencieux : ce qui ne se calcule pas rend une anomalie, sans aucune donnée pour
 * l'apporteur. Lectures groupées. Atteignable par le worker : aucun `server-only`.
 */
import {
  etatDeLaCommande,
  PREFIXE_PALIER_COMPLEMENT,
  type FactureDeCommande,
} from "@/features/apporteurs-reseau/commandes";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { horsGesteCommercial } from "@/features/apporteurs-reseau/geste-commercial";
import { lirePaiementsIntegrauxParFacture } from "@/features/apporteurs-reseau/paiement-integral";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { PREFIXE_PALIER_REPRISE } from "@/features/apporteurs-reseau/resiliation";
import { departementDepuisAdresse } from "@/lib/equipe/departement-depuis-adresse";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

/** Au plus dix ans de jours par apporteur. */
export const JOURS_MAX = 3660;
/** Borne d'un montant journalier : le plus grand entier d'une colonne de montant (Int32). */
export const CA_MAX_CENTIMES_PAR_JOUR = 2_147_483_647;

export type AnomalieVentes =
  | "apporteur_inconnu"
  | "paiement_sans_date"
  | "lecture_incomplete"
  | "trop_de_jours"
  | "montant_hors_bornes"
  | "jour_en_double";

export interface VenteDuJour {
  jour: string;
  nombre: number;
  ca_centimes: number;
}

export interface VentesApporteur {
  departement: string | null;
  cooptations: number;
  ventes: VenteDuJour[];
}

export type ResultatVentes = VentesApporteur | { anomalie: AnomalieVentes };

/** Le jour (Paris) d'une vente : celui du paiement INTÉGRAL de sa commande. */
export function jourDeLaVente(
  paiements: ReadonlyMap<string, Date | null>,
  factureId: string,
): string | null {
  const paye = paiements.get(factureId);
  return paye ? jourParisDe(paye) : null;
}

/** Dernier contrôle de ce qui sort. */
export function validerVentes(ventes: readonly VenteDuJour[]): AnomalieVentes | null {
  if (ventes.length > JOURS_MAX) return "trop_de_jours";
  const bornee = (n: number, max: number) => Number.isInteger(n) && n > 0 && n <= max;
  if (
    ventes.some(
      (v) =>
        !bornee(v.ca_centimes, CA_MAX_CENTIMES_PAR_JOUR) ||
        !bornee(v.nombre, Number.MAX_SAFE_INTEGER),
    )
  )
    return "montant_hors_bornes";
  if (new Set(ventes.map((v) => v.jour)).size !== ventes.length) return "jour_en_double";
  return null;
}

const SELECT_FACTURE = {
  id: true,
  devisId: true,
  statut: true,
  avoirDeId: true,
  montantHtCents: true,
  emiseAt: true,
  paidAt: true,
} as const;

type Facture = FactureDeCommande & { paidAt: Date | null };

function departementDe(adresse: string | null): string | null {
  try {
    return departementDepuisAdresse(decryptPii(adresse));
  } catch {
    // Jamais journalisé : le message pourrait porter la valeur.
    return null;
  }
}

async function lire(ids: string[]): Promise<Map<string, ResultatVentes>> {
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, adresse: true },
  });
  const filleuls = await prisma.apporteurReseau.findMany({
    where: {
      parrainId: { in: ids },
      statut: { in: ["signe", "resilie"] },
      signeParSocieteAt: { not: null },
    },
    select: { parrainId: true },
  });
  // Mêmes filtres que `lireJournees` (challenge-constat.ts), sans celui de la « Journée IA ».
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId: { in: ids },
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      statut: { notIn: ["annulee", "reprise", "retenue"] },
    },
    select: { apporteurId: true, factureId: true, palier: true, factureHtCents: true },
  });
  const reelles = commissions.filter(
    (c) =>
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT) &&
      !(c.palier ?? "").startsWith(PREFIXE_PALIER_REPRISE) &&
      (c.factureHtCents ?? 0) > 0,
  );

  const cles = [...new Set(reelles.map((c) => c.factureId))];
  const facturesCles: Facture[] = cles.length
    ? await prisma.factureFormation.findMany({
        where: { id: { in: cles } },
        select: SELECT_FACTURE,
      })
    : [];
  const devisIds = [...new Set(facturesCles.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, montantTotalHtCents: true },
      })
    : [];
  const duDevis: Facture[] = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: SELECT_FACTURE,
      })
    : [];
  const membresParCommande = new Map<string, Facture[]>();
  const cleDeCommande = (f: Facture) => (f.devisId ? `devis:${f.devisId}` : `facture:${f.id}`);
  for (const f of [...duDevis, ...facturesCles.filter((x) => !x.devisId)]) {
    if (f.avoirDeId !== null || f.statut === "brouillon" || f.statut === "annulee") continue;
    membresParCommande.set(cleDeCommande(f), [
      ...(membresParCommande.get(cleDeCommande(f)) ?? []),
      f,
    ]);
  }
  const idsMembres = [...membresParCommande.values()].flat().map((f) => f.id);
  // Les avoirs ne portent pas `devisId` : lus par `avoirDeId`, gestes commerciaux écartés.
  const avoirs: Facture[] = idsMembres.length
    ? await prisma.factureFormation.findMany({
        where: { avoirDeId: { in: idsMembres }, ...(await horsGesteCommercial()) },
        select: SELECT_FACTURE,
      })
    : [];
  // Lecture stricte : une requête échouée lève, jamais « pas payé ».
  const paiements = await lirePaiementsIntegrauxParFacture(cles);

  const totauxDevis = new Map(devis.map((d) => [d.id, d.montantTotalHtCents]));
  const factureCle = new Map(facturesCles.map((f) => [f.id, f]));
  const connus = new Map(apporteurs.map((a) => [a.id, a]));
  const resultats = new Map<string, ResultatVentes>();

  for (const id of ids) {
    const apporteur = connus.get(id);
    if (!apporteur) {
      resultats.set(id, { anomalie: "apporteur_inconnu" });
      continue;
    }
    const parJour = new Map<string, VenteDuJour>();
    const vues = new Set<string>();
    let anomalie: AnomalieVentes | null = null;
    for (const c of reelles.filter((r) => r.apporteurId === id)) {
      const f = factureCle.get(c.factureId);
      if (!f || !paiements.has(c.factureId) || (f.devisId && !totauxDevis.has(f.devisId))) {
        anomalie = "lecture_incomplete";
        break;
      }
      const cle = cleDeCommande(f);
      if (vues.has(cle)) continue;
      vues.add(cle);
      const membres = membresParCommande.get(cle) ?? [];
      const total = f.devisId ? totauxDevis.get(f.devisId) : undefined;
      const etat = etatDeLaCommande(membres, avoirs, total);
      const facture = membres.reduce((s, m) => s + m.montantHtCents, 0);
      // `facture < base` : un acompte payé seul, solde pas encore facturé, n'est pas une vente
      // (même règle que `commandesSoldees`).
      if (etat.netCibleCents <= 0 || etat.enAttente || facture < etat.baseCents) continue;
      const jour = jourDeLaVente(paiements, c.factureId);
      // `lirePaiementsIntegrauxParFacture` ignore les dates absentes : contrôlé ici, facture par facture.
      if (!jour || membres.some((m) => m.statut === "payee" && !m.paidAt)) {
        anomalie = "paiement_sans_date";
        break;
      }
      const cumul = parJour.get(jour) ?? { jour, nombre: 0, ca_centimes: 0 };
      cumul.nombre += 1;
      cumul.ca_centimes += etat.netCibleCents;
      parJour.set(jour, cumul);
    }
    const ventes = [...parJour.values()].sort((a, b) => a.jour.localeCompare(b.jour));
    anomalie ??= validerVentes(ventes);
    resultats.set(
      id,
      anomalie
        ? { anomalie }
        : {
            departement: departementDe(apporteur.adresse),
            cooptations: filleuls.filter((x) => x.parrainId === id).length,
            ventes,
          },
    );
  }
  return resultats;
}

/** Un résultat par identifiant demandé. Ne lève pas : une lecture en échec est une anomalie. */
export async function calculerVentesReseau(
  apporteurIds: readonly string[],
): Promise<Map<string, ResultatVentes>> {
  const ids = [...new Set(apporteurIds)];
  if (ids.length === 0) return new Map();
  try {
    return await lire(ids);
  } catch (e) {
    // Code seulement : le message d'une erreur de base peut porter des données.
    const code = (e as { code?: unknown } | null)?.code;
    console.error(
      `[crm-ventes] lecture échouée : ${typeof code === "string" ? code.slice(0, 32) : "erreur_interne"}`,
    );
    return new Map(ids.map((id) => [id, { anomalie: "lecture_incomplete" }]));
  }
}
