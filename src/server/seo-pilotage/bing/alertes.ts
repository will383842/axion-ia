/**
 * P-bing-5 : alertes Bing (clé révoquée, quota à 80 %, réglage modifié). Détecteur PUR puis lecture.
 * Donnée absente : aucune alerte. Des noms de méthodes et des nombres seulement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  plafondCoherent,
  plafondDeclare,
  SEUIL_ALERTE_QUOTA,
} from "../adaptateur/axion-lib-seo-bing-wmt-quota";
import { CLE_QUOTA_DEBUT, debutConnu } from "../adaptateur/axion-lib-seo-bing-wmt-quota-memoire";
import type { Alerte } from "../alertes/detecteurs";
import { lireReleveBing } from "../lecture-unique/ia-bing";
import { bingElargiActif, CLE_MENSUEL_BING, type InstantaneMensuelBing } from "./releve-elargi";

export interface ReleveBingPourAlertes {
  readonly cleRefusee: number | null;
  readonly quotaRestant: number | null;
  readonly plafond: number | null;
  /** `plafond` n'est pas déclaré : c'est le plus grand restant vu ces derniers jours. */
  readonly plafondEstime?: boolean;
  /** `BING_QUOTA_GARDE_ENABLED` allumé : l'envoi s'arrête seul à 90 %. */
  readonly gardeActive?: boolean;
  readonly mensuel: Pick<InstantaneMensuelBing, "mois" | "changements"> | null;
}

export function alertesBing(r: ReleveBingPourAlertes): Alerte[] {
  const sortie: Alerte[] = [];
  if (r.cleRefusee === 1) {
    sortie.push({
      cle: "bing-cle-revoquee",
      grave: true,
      titre: "Clé Bing refusée",
      quoi: "Bing refuse la clé de l'API Webmaster (révoquée ?) : ni relevé ni soumission.",
      action:
        "Créer une nouvelle clé dans Bing Webmaster Tools et la poser dans `BING_WMT_API_KEY` (site et worker).",
    });
  }
  if (r.plafond !== null && r.quotaRestant !== null) {
    const part = (r.plafond - r.quotaRestant) / r.plafond;
    if (part >= SEUIL_ALERTE_QUOTA) {
      sortie.push({
        cle: "bing-quota-80",
        titre: "Quota de soumission Bing presque épuisé",
        quoi: `${Math.round(part * 100)} % du quota de soumission du jour est consommé${
          r.plafondEstime ? " (estimé d'après le plus grand restant vu ces derniers jours)" : ""
        }.`,
        action: r.gardeActive
          ? "Rien à soumettre à la main aujourd'hui ; à 90 % l'envoi s'arrête seul."
          : "Rien à soumettre à la main aujourd'hui. La garde de quota est éteinte (`BING_QUOTA_GARDE_ENABLED`) : l'envoi ne s'arrête pas seul.",
      });
    }
  }
  if (r.mensuel && r.mensuel.changements.length > 0) {
    sortie.push({
      // Un réglage lu plus tard dans le mois (relevé partiel) doit alerter à son tour.
      cle: `bing-reglages-${r.mensuel.mois}-${r.mensuel.changements.join("+")}`,
      repetitionS: 40 * 24 * 3600,
      titre: "Un réglage a changé chez Bing",
      quoi: `Réglages différents du mois précédent : ${r.mensuel.changements.join(", ")}.`,
      action: "Vérifier dans Bing Webmaster Tools que le changement est voulu.",
    });
  }
  return sortie;
}

export async function lireAlertesBing(
  prisma: Pick<PrismaClient, "contentGenConfig"> & Partial<Pick<PrismaClient, "seoMotifJour">>,
  maintenant: Date,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<Alerte[]> {
  if (!bingElargiActif(env)) return [];
  try {
    const releve = await lireReleveBing(prisma as never, maintenant);
    // Relevé illisible ou périmé : on se tait. La clé refusée a sa propre fraîcheur.
    const dernier = (m: string) => (releve && !releve.perime ? (releve.dernier[m] ?? null) : null);
    const restant = dernier("quota_soumission_jour");
    let plafond = plafondDeclare(env);
    let plafondEstime = false;
    if (restant !== null) {
      const repere = await prisma.contentGenConfig.findUnique({ where: { key: CLE_QUOTA_DEBUT } });
      const debut = debutConnu(repere?.value, maintenant);
      if (plafond === null) {
        // Sans plafond déclaré : le plus grand restant vu récemment (relevés et envois) en tient lieu.
        const vu = Math.max(releve?.quotaVuMax ?? 0, debut.maxRecent ?? 0);
        plafond = vu > 0 ? vu : null;
        plafondEstime = true;
      } else if (!plafondCoherent(plafond, restant, debut)) {
        plafond = null; // Plafond incohérent : pas de pourcentage inventé.
      }
    }
    const snap = await prisma.contentGenConfig.findUnique({ where: { key: CLE_MENSUEL_BING } });
    const mensuel = (snap?.value ?? null) as unknown as InstantaneMensuelBing | null;
    return alertesBing({
      cleRefusee: releve?.dernier["cle_refusee"] ?? null,
      quotaRestant: restant,
      plafond,
      plafondEstime,
      gardeActive: env["BING_QUOTA_GARDE_ENABLED"] === "true",
      // Seul le relevé du mois en cours alerte : un instantané figé ne revient pas sans fin.
      mensuel:
        mensuel?.mois === maintenant.toISOString().slice(0, 7) && Array.isArray(mensuel.changements)
          ? mensuel
          : null,
    });
  } catch {
    return [];
  }
}
