/**
 * Disjoncteur GLOBAL de l'équipe d'agents SEO (P-autonomie-10). ARMÉ par défaut ; il ne sait
 * qu'ARRÊTER : aucun chemin de ce module n'ouvre un mode, un budget ou un droit.
 *
 * Il se déclenche quand, depuis le dernier réarmement :
 *   - au moins 2 modifications « nuisibles » (dégradation confirmée à J+28) en 31 jours glissants ;
 *     les pages du registre des recettes corrigées ensemble (même PR, même cause) en font UNE ;
 *   - OU 1 retour arrière automatique raté sur la même période ;
 *   - OU une dépense comptée STRICTEMENT au-delà d'un plafond (jour, semaine, mois) ;
 *   - OU un doute : état, journal ou registre de dépense illisible (échec FERMÉ).
 *
 * Déclenché : plus de verrou de passage, plus de réservation de dépense, le pilotage du worker se
 * comporte comme en `observation`. Conclure un verrou, solder une dépense et poster un rapport
 * restent permis : ce sont des fermetures. La validation humaine d'une proposition aussi.
 *
 * L'état est RETENU dans `content_gen_config` (aucune migration) : l'équipe ne repart pas seule
 * quand le mois change. Un doute n'est pas retenu : il arrête tant qu'il dure.
 *
 * Réarmement : réservé au dirigeant, par la variable d'environnement
 * `SEO_EQUIPE_DISJONCTEUR_REARME_LE` (date ISO, UTC), sur le site ET le worker. Aucune route ne
 * réarme : l'agent, qui n'a que les routes, ne peut pas se remettre en marche. Les faits antérieurs
 * à cette date sont oubliés ; une date invalide ou future est ignorée. Une dépense encore au-delà du
 * plafond redéclenche aussitôt.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { TYPE_PAGE_CORRIGEE } from "../actions/types-mesures";
import { estTableAbsente } from "../interrupteur";
import { lireCumuls } from "./depense/cumuls";
import { enDixMilliemes, type Cumuls } from "./depense/decider";
import { plafondsEquipe, type PlafondsEquipe } from "./plafonds";

export const CLE_DISJONCTEUR = "seo_equipe_disjoncteur";
export const VARIABLE_REARMEMENT = "SEO_EQUIPE_DISJONCTEUR_REARME_LE";
export const SEUIL_NUISIBLES = 2;
export const FENETRE_JOURS = 31;
/** `mesure-effets` ne reprend jamais une modification appliquée depuis plus de 90 jours. */
const HISTORIQUE_MESURE_JOURS = 90;
const MS_JOUR = 24 * 3_600_000;

/** Codes fermés, sans chiffre : ils passent tels quels dans `refus` et dans les journaux publics. */
const RAISONS_RETENUES = ["nuisibles", "retour_rate", "cout_depasse"] as const;
type RaisonRetenue = (typeof RAISONS_RETENUES)[number];
export type RaisonDisjoncteur = RaisonRetenue | "illisible" | "table_absente";

export type EtatDisjoncteur =
  { readonly declenche: false } | { readonly declenche: true; readonly raison: RaisonDisjoncteur };

export interface DepsDisjoncteur {
  readonly prisma: Pick<PrismaClient, "contentGenConfig" | "seoModification" | "$queryRaw">;
  readonly maintenant?: Date | undefined;
  /** Défaut : variables d'environnement. `null` = absents : la réservation refuse déjà toute dépense. */
  readonly plafonds?: PlafondsEquipe | null | undefined;
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Prévient le dirigeant, au déclenchement seulement (défaut : Telegram). */
  readonly alerter?: ((raison: RaisonRetenue) => Promise<void>) | undefined;
}

/** Retours qui ne sont PAS un échec : annulée, déjà annulée par un humain, type non annulable. */
const RETOURS_SANS_ECHEC: ReadonlyArray<unknown> = ["annulee", "deja_traitee", "a_revenir"];

/** Date du dernier réarmement, ou `null` (absente, invalide ou future : le disjoncteur reste strict). */
export function dateRearmement(
  env: Readonly<Record<string, string | undefined>>,
  maintenant: Date,
): Date | null {
  const brut = env[VARIABLE_REARMEMENT]?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z)?$/.test(brut)) return null;
  const d = new Date(brut);
  return Number.isNaN(d.getTime()) || d.getTime() > maintenant.getTime() ? null : d;
}

export interface LigneNuisible {
  readonly mesureApres: unknown;
  readonly cibleType?: string;
  readonly prNumero?: number | null;
  readonly recette?: string | null;
}

/**
 * Nombre de modifications ratées. Une correction du registre des recettes (PR + cause) écrit une ligne
 * par page : elle compte une fois. Tout le reste compte ligne par ligne, correction inconnue comprise.
 */
function compterNuisibles(lignes: ReadonlyArray<LigneNuisible>): number {
  const corrections = new Set<string>();
  let seules = 0;
  for (const l of lignes) {
    if (l.cibleType === TYPE_PAGE_CORRIGEE && l.prNumero && l.recette)
      corrections.add(`${l.prNumero}|${l.recette}`);
    else seules += 1;
  }
  return seules + corrections.size;
}

/** Décision PURE sur les verdicts nuisibles (`mesure_apres`) et les dépenses. */
export function evaluer(e: {
  readonly nuisibles: ReadonlyArray<LigneNuisible>;
  readonly cumuls: Pick<Cumuls, "jour" | "semaine" | "mois">;
  readonly plafonds: PlafondsEquipe | null;
  readonly rearmeLe: Date | null;
  readonly maintenant: Date;
}): RaisonRetenue | null {
  const debut = e.maintenant.getTime() - FENETRE_JOURS * MS_JOUR;
  const retenus = e.nuisibles.filter(({ mesureApres: v }) => {
    const t = Date.parse(String((v as { mesureeLe?: unknown } | null)?.mesureeLe ?? ""));
    // Verdict sans date (écrit avant ce module) : compté, sauf si le dirigeant a réarmé depuis.
    if (Number.isNaN(t)) return e.rearmeLe === null;
    return t >= debut && (e.rearmeLe === null || t > e.rearmeLe.getTime());
  });
  const rate = retenus.some(({ mesureApres: v }) => {
    const retour = (v as { retour?: unknown } | null)?.retour;
    return retour !== undefined && !RETOURS_SANS_ECHEC.includes(retour);
  });
  if (rate) return "retour_rate";
  if (compterNuisibles(retenus) >= SEUIL_NUISIBLES) return "nuisibles";
  const p = e.plafonds;
  if (
    p &&
    (e.cumuls.jour > enDixMilliemes(p.jour) ||
      e.cumuls.semaine > enDixMilliemes(p.semaine) ||
      e.cumuls.mois > enDixMilliemes(p.mois))
  )
    return "cout_depasse";
  return null;
}

/** Déclenchement retenu en base. Une valeur présente mais incomprise lève : le doute arrête. */
function lireRetenu(valeur: unknown): { raison: RaisonRetenue; depuis: number } {
  const o = valeur as { raison?: unknown; depuis?: unknown } | null;
  const raison = RAISONS_RETENUES.find((r) => r === o?.raison);
  const depuis = typeof o?.depuis === "string" ? Date.parse(o.depuis) : NaN;
  if (!raison || Number.isNaN(depuis)) throw new Error("disjoncteur illisible");
  return { raison, depuis };
}

async function alerterParDefaut(raison: RaisonRetenue): Promise<void> {
  const { sendTelegram } = await import("../adaptateur/axion-lib-telegram");
  await sendTelegram({
    tag: "MONITORING",
    silent: false,
    body:
      `*[⛔ DISJONCTEUR_SEO]* Équipe SEO arrêtée (${raison.replaceAll("_", " ")}). ` +
      `Elle attend ta décision : rien ne repart tout seul.`,
  });
}

/** Lit le disjoncteur, et le déclenche si les faits l'exigent. Ne lève JAMAIS : un doute = arrêt. */
export async function lireDisjoncteur(d: DepsDisjoncteur): Promise<EtatDisjoncteur> {
  const maintenant = d.maintenant ?? new Date();
  const rearmeLe = dateRearmement(d.env ?? process.env, maintenant);
  let raison: RaisonRetenue | null;
  try {
    const ligne = await d.prisma.contentGenConfig.findUnique({ where: { key: CLE_DISJONCTEUR } });
    if (ligne) {
      const retenu = lireRetenu(ligne.value);
      if (rearmeLe === null || retenu.depuis > rearmeLe.getTime())
        return { declenche: true, raison: retenu.raison };
    }
    const lignes = await d.prisma.seoModification.findMany({
      where: {
        appliqueeLe: {
          gte: new Date(maintenant.getTime() - (HISTORIQUE_MESURE_JOURS + FENETRE_JOURS) * MS_JOUR),
        },
        AND: [
          { mesureApres: { path: ["final"], equals: true } },
          { mesureApres: { path: ["verdict"], equals: "degradation_confirmee" } },
        ],
      },
      select: { mesureApres: true, cibleType: true, prNumero: true, recette: true },
    });
    // Seuls jour, semaine et mois servent ici : le contexte de passage ne désigne aucune ligne.
    const cumuls = await lireCumuls(d.prisma, { semaine: "", mode: "", runId: null }, maintenant);
    raison = evaluer({
      nuisibles: lignes,
      cumuls,
      plafonds: d.plafonds === undefined ? plafondsEquipe() : d.plafonds,
      rearmeLe,
      maintenant,
    });
  } catch (err) {
    return { declenche: true, raison: estTableAbsente(err) ? "table_absente" : "illisible" };
  }
  if (raison === null) return { declenche: false };

  const value = { raison, depuis: maintenant.toISOString() };
  try {
    await d.prisma.contentGenConfig.upsert({
      where: { key: CLE_DISJONCTEUR },
      create: { key: CLE_DISJONCTEUR, value, description: "Disjoncteur de l'équipe SEO" },
      update: { value },
    });
    await (d.alerter ?? alerterParDefaut)(raison);
  } catch {
    // Écriture ou alerte en échec : l'arrêt vaut quand même, la prochaine lecture réévalue.
    console.error("[seo-pilotage] disjoncteur déclenché, enregistrement ou alerte en échec");
  }
  return { declenche: true, raison };
}
