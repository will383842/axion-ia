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
import { gesteCommercialDisponible } from "@/features/apporteurs-reseau/geste-commercial";
import { lirePaiementsIntegrauxParFacture } from "@/features/apporteurs-reseau/paiement-integral";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { PREFIXE_PALIER_REPRISE } from "@/features/apporteurs-reseau/resiliation";
import { departementDepuisAdresse } from "@/lib/equipe/departement-depuis-adresse";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";

/** Au plus dix ans de jours par apporteur. */
export const JOURS_MAX = 3660;
/** Borne d'un montant journalier : le plus grand entier d'une colonne de montant (Int32). */
export const CA_MAX_CENTIMES_PAR_JOUR = 2_147_483_647;

export type AnomalieVentes =
  | "apporteur_inconnu"
  | "paiement_sans_date"
  | "lecture_incomplete"
  | "adresse_illisible"
  | "devis_incoherent"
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

// Les deux seules listes lues sur la fiche apporteur (figées par la garde du dossier client).
const SELECT_IDENTITE_VENTES = { id: true, adresse: true } as const;
const SELECT_FILLEUL_VENTES = { parrainId: true } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `illisible` n'est pas « sans département » : l'appelant en fait une anomalie. */
function departementDe(adresse: string | null): { departement: string | null } | "illisible" {
  if (!adresse) return { departement: null };
  try {
    const claire = decryptPii(adresse);
    if (claire === PII_DECRYPT_PLACEHOLDER) return "illisible";
    return { departement: departementDepuisAdresse(claire) };
  } catch {
    // Jamais journalisé : le message pourrait porter la valeur.
    return "illisible";
  }
}

function grouper<T>(lignes: readonly T[], cle: (l: T) => string): Map<string, T[]> {
  const groupes = new Map<string, T[]>();
  for (const l of lignes) {
    const k = cle(l);
    const groupe = groupes.get(k);
    if (groupe) groupe.push(l);
    else groupes.set(k, [l]);
  }
  return groupes;
}

async function lire(ids: string[]): Promise<Map<string, ResultatVentes>> {
  // Sans la colonne, les gestes commerciaux ne peuvent pas être écartés : rien ne sort.
  if (!(await gesteCommercialDisponible())) throw new Error("geste_commercial indisponible");
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: SELECT_IDENTITE_VENTES,
  });
  const filleuls = await prisma.apporteurReseau.findMany({
    where: {
      parrainId: { in: ids },
      statut: { in: ["signe", "resilie"] },
      signeParSocieteAt: { not: null },
    },
    select: SELECT_FILLEUL_VENTES,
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
  // Les factures d'ESSAI sont écartées, comme dans le passage quotidien.
  const facturesCles: Facture[] = cles.length
    ? await prisma.factureFormation.findMany({
        where: { ...FACTURE_HORS_ESSAI, id: { in: cles } },
        select: SELECT_FACTURE,
      })
    : [];
  const factureCle = new Map(facturesCles.map((f) => [f.id, f]));
  // Écartée parce que d'essai (la commande est ignorée) ou introuvable (anomalie) ?
  const absentes = cles.filter((id) => !factureCle.has(id));
  const essais = new Set(
    absentes.length
      ? (
          await prisma.factureFormation.findMany({
            where: { id: { in: absentes } },
            select: { id: true },
          })
        ).map((f) => f.id)
      : [],
  );
  const devisIds = [...new Set(facturesCles.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds } },
        select: { id: true, montantTotalHtCents: true },
      })
    : [];
  const duDevis: Facture[] = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { ...FACTURE_HORS_ESSAI, devisId: { in: devisIds } },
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
        where: { avoirDeId: { in: idsMembres }, gesteCommercial: false },
        select: SELECT_FACTURE,
      })
    : [];
  // Lecture stricte : une requête échouée lève, jamais « pas payé ».
  const paiements = await lirePaiementsIntegrauxParFacture([...factureCle.keys()]);

  const totauxDevis = new Map(devis.map((d) => [d.id, d.montantTotalHtCents]));
  const connus = new Map(apporteurs.map((a) => [a.id, a]));
  const commissionsPar = grouper(reelles, (c) => c.apporteurId);
  const filleulsPar = grouper(filleuls, (f) => f.parrainId ?? "");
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
    for (const c of commissionsPar.get(id) ?? []) {
      if (essais.has(c.factureId)) continue;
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
      // Devis à zéro ou négatif mais facturé : incohérent, jamais un saut muet.
      if (total !== undefined && total <= 0 && membres.some((m) => m.montantHtCents > 0)) {
        anomalie = "devis_incoherent";
        break;
      }
      // Seul le facturé PAYÉ couvre la base : un solde non facturé, ou émis puis éteint par un
      // avoir, ne fait pas une vente. Une facture éteinte puis refaite et payée en fait une.
      const paye = membres
        .filter((m) => m.statut === "payee")
        .reduce((s, m) => s + m.montantHtCents, 0);
      if (etat.netCibleCents <= 0 || etat.enAttente || paye < etat.baseCents) continue;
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
    const lieu = departementDe(apporteur.adresse);
    resultats.set(
      id,
      anomalie || lieu === "illisible"
        ? { anomalie: anomalie ?? "adresse_illisible" }
        : {
            departement: lieu.departement,
            cooptations: filleulsPar.get(id)?.length ?? 0,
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
  const demandes = [...new Set(apporteurIds)];
  // Un identifiant qui n'est pas un UUID ferait échouer la requête de tous : jamais envoyé.
  const ids = [...new Set(demandes.filter((id) => UUID.test(id)).map((id) => id.toLowerCase()))];
  const rendre = (lus: ReadonlyMap<string, ResultatVentes>) =>
    new Map<string, ResultatVentes>(
      demandes.map((id) => [
        id,
        lus.get(id.toLowerCase()) ?? { anomalie: "apporteur_inconnu" as const },
      ]),
    );
  if (ids.length === 0) return rendre(new Map());
  try {
    return rendre(await lire(ids));
  } catch (e) {
    // Code seulement : le message d'une erreur de base peut porter des données.
    const code = (e as { code?: unknown } | null)?.code;
    console.error(
      `[crm-ventes] lecture échouée : ${typeof code === "string" ? code.slice(0, 32) : "erreur_interne"}`,
    );
    return rendre(new Map(ids.map((id) => [id, { anomalie: "lecture_incomplete" }])));
  }
}
