/**
 * Devis à option de prix partenaire + acompte (B1) — logique PURE, sans I/O.
 *
 * Une « option » est un prix remisé sur UNE ligne du devis, en échange d'engagements écrits
 * (entretiens, article invité). Elle est figée dans la photo de la pièce. Le client la choisira
 * en B2 ; B1 ne livre que le calcul, le schéma et la saisie admin.
 *
 * Totaux : même fonction que `totauxDepuisPhoto` (`computeTotauxFacture`). Acompte : même
 * formule que la facturation (`acompteHtCentsDepuisPourcentage`), jamais un second arrondi.
 */

import { z } from "zod";
import { empreinteCanonique, versValeurJson } from "../../mcp/json-canonique";
import { acompteHtCentsDepuisPourcentage } from "@/server/qualiopi/financements/facture-libre-pur";
import {
  totauxDepuisPhoto,
  type PhotoDevis,
} from "@/server/qualiopi/documents/signature/photo-devis";
import {
  computeTotauxFacture,
  TAUX_TVA_STANDARD,
  type TotauxFacture,
} from "@/server/qualiopi/legal/tva";

export const optionPrixV1 = z.object({
  v: z.literal(1),
  libelle: z.string().min(1).max(120),
  ligneIndex: z.number().int().min(0),
  prixUnitaireRemiseHtCents: z.number().int().positive(),
  engagements: z.array(z.string().min(1).max(300)).min(1).max(6),
  atouts: z.array(z.string().min(1).max(200)).max(8),
});
export type OptionPrixV1 = z.infer<typeof optionPrixV1>;

export interface PrixRetenu {
  lignes: PhotoDevis["lignes"];
  totaux: TotauxFacture;
  acompte: { htCents: number; tvaCents: number; ttcCents: number } | null;
}

/**
 * Lignes, totaux et acompte du devis, avec (`acceptee`) ou sans le prix de l'option.
 * Refus (`{ erreur }`) : option illisible, ligne hors limites, quantité ≠ 1, remise ≥ prix d'origine,
 * acompte sur un devis multi-taux.
 */
export function prixRetenu(photo: PhotoDevis, acceptee: boolean): PrixRetenu | { erreur: string } {
  let lignes = photo.lignes;
  if (photo.optionPrix !== undefined && photo.optionPrix !== null) {
    const o = optionPrixV1.safeParse(photo.optionPrix);
    if (!o.success) return { erreur: "Option de prix illisible." };
    const cible = photo.lignes[o.data.ligneIndex];
    if (cible === undefined) return { erreur: "Option de prix : ligne visée inexistante." };
    if (cible.quantite !== 1) {
      return { erreur: "Option de prix : la ligne visée doit avoir une quantité de 1." };
    }
    if (o.data.prixUnitaireRemiseHtCents >= cible.prixUnitaireHtCents) {
      return { erreur: "Option de prix : la remise doit être inférieure au prix d'origine." };
    }
    if (acceptee) {
      lignes = photo.lignes.map((l, i) =>
        i === o.data.ligneIndex
          ? { ...l, prixUnitaireHtCents: o.data.prixUnitaireRemiseHtCents }
          : l,
      );
    }
  }
  const totaux = totauxDepuisPhoto({ ...photo, lignes });

  let acompte: PrixRetenu["acompte"] = null;
  if (photo.acompte !== undefined) {
    const taux = new Set(lignes.map((l) => l.tauxTvaPercent ?? null));
    if (taux.size > 1) {
      return { erreur: "Acompte impossible sur un devis multi-taux (taux ambigu)." };
    }
    const unique = [...taux][0];
    const htCents = acompteHtCentsDepuisPourcentage(totaux.totalHtCents, photo.acompte.pct);
    const t = computeTotauxFacture(
      [
        {
          quantite: 1,
          prixUnitaireHtCents: htCents,
          ...(typeof unique === "number" ? { tauxTvaPercent: unique } : {}),
        },
      ],
      photo.regimeTva,
      photo.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD,
    );
    acompte = {
      htCents,
      tvaCents: t.totalTtcCents - t.totalHtCents,
      ttcCents: t.totalTtcCents,
    };
  }
  return { lignes, totaux, acompte };
}

/** Empreinte SHA-256 (hex) de l'option canonique, comme `sha256Offre`. */
export function sha256OptionPrix(option: unknown): string {
  const v = optionPrixV1.parse(option);
  return empreinteCanonique(versValeurJson(enNfc(v))).slice("sha256:".length);
}

function enNfc(v: unknown): unknown {
  if (typeof v === "string") return v.normalize("NFC");
  if (Array.isArray(v)) return v.map(enNfc);
  if (v !== null && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>).map(([k, x]) => [k.normalize("NFC"), enNfc(x)]),
    );
  }
  return v;
}

/** Euros saisis → centimes ENTIERS, ou `null` (≤ 0, non fini, fraction de centime). */
export function eurosVersCentsStrict(euros: number): number | null {
  if (!Number.isFinite(euros) || euros <= 0) return null;
  const cents = Math.round(euros * 100);
  if (Math.abs(euros * 100 - cents) > 1e-6 || cents <= 0) return null;
  return cents;
}

export const MSG_RIB_MANQUANT =
  "Renseignez l'IBAN et le BIC dans Société > Identité avant d'envoyer un devis avec acompte";
export const MSG_OPTION_PAS_ENCORE = "Offre à option : disponible à la prochaine mise en ligne";

/**
 * Garde d'envoi (PROVISOIRE jusqu'à B2) sur les données de la photo : acompte sans RIB refusé,
 * option refusée (le côté client n'existe pas encore). `null` = envoi permis.
 */
export function refusPhotoOptionAcompte(d: {
  optionPrix?: unknown;
  acompte?: unknown;
  rib?: unknown;
}): string | null {
  if (d.optionPrix !== undefined && d.optionPrix !== null) return MSG_OPTION_PAS_ENCORE;
  if (d.acompte !== undefined && d.acompte !== null && !d.rib) return MSG_RIB_MANQUANT;
  return null;
}
