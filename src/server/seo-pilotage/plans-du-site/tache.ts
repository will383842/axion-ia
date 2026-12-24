/**
 * Tâche `plans-du-site` (P-sitemap-1) : mesure quotidienne de chaque plan du site contre les limites de
 * Google (50 000 adresses, 50 Mo, 1 000 images par page) et les plafonds internes du code ; alerte à 60 % puis à 80 %,
 * avec la date estimée des 80 %.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_PLANS_DU_SITE_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO="true"`),
 * elle saute avant toute lecture. COÛT NUL : lit nos propres plans, aucune API payante. Aucune migration :
 * état dans `ContentGenConfig`, clé `seo:plans-du-site`. Des chemins de plans et des nombres seulement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import { extraireSousPlans } from "../coherence-plan/analyser";
import { buildStub, pilotageSeoActif } from "../interrupteur";
import { abandonner, texteBorne } from "./lecture";
import {
  HISTORIQUE_JOURS,
  compterPlan,
  dateAvant80,
  estDecoupe,
  evaluer,
  messagePalier,
  octetsDe,
  type Palier,
  type Releve,
} from "./mesure";

export const CLE_CONFIG_PLANS = "seo:plans-du-site";
const SOUS_PLANS_MAX = 200;
const DELAI_MS = 30_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-Plans/1.0; +https://axion-ia.com)";

export function plansDuSiteActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PLANS_DU_SITE_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface EtatPlan {
  readonly releves: ReadonlyArray<Releve>;
  /** Dernier palier alerté : une alerte par palier franchi, ré-armée si le plan redescend. */
  readonly palierAlerte: Palier;
}
export interface EtatPlans {
  readonly leJour: string;
  readonly plans: Readonly<Record<string, EtatPlan>>;
}

export type IssuePlans =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly plans: number; readonly alertes: number };

export interface DepsPlans {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly base?: string;
}

function lireEtat(valeur: unknown): EtatPlans | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const v = valeur as Partial<EtatPlans>;
  if (typeof v.leJour !== "string" || typeof v.plans !== "object" || v.plans === null) return null;
  const plans: Record<string, EtatPlan> = {};
  for (const [k, p] of Object.entries(v.plans)) {
    const releves = Array.isArray(p?.releves)
      ? p.releves.filter(
          (r): r is Releve => typeof r?.jour === "string" && typeof r?.part === "number",
        )
      : [];
    const pa = p?.palierAlerte;
    plans[k] = { releves, palierAlerte: pa === "attention" || pa === "urgent" ? pa : "ok" };
  }
  return { leJour: v.leJour, plans };
}

async function lire(f: typeof fetch, url: string): Promise<string | null> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (r.status === 200) return await texteBorne(r);
    await abandonner(r);
    return null;
  } catch {
    return null;
  }
}

const RANG: Record<Palier, number> = { ok: 0, attention: 1, urgent: 2 };

export async function tachePlansDuSite(deps: DepsPlans): Promise<IssuePlans> {
  const env = deps.env ?? process.env;
  if (!plansDuSiteActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const f = deps.fetchImpl ?? fetch;
  const jour = (deps.maintenant ?? (() => new Date()))().toISOString().slice(0, 10);
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");

  const ligne = await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_PLANS } });
  const precedent = lireEtat(ligne?.value);
  if (precedent?.leJour === jour) return { issue: "saute", motif: "deja_fait" };

  const index = await lire(f, `${base}/sitemap-index.xml`);
  if (index === null) return { issue: "saute", motif: "index_illisible" };
  const sousPlans = extraireSousPlans(index).slice(0, SOUS_PLANS_MAX);
  if (sousPlans.length === 0) return { issue: "saute", motif: "index_vide" };

  const listes = new Set(sousPlans.map((s) => new URL(s, base).pathname));
  const plans: Record<string, EtatPlan> = {};
  let alertes = 0;
  let mesures = 0;
  for (const sp of sousPlans) {
    let nom = sp;
    try {
      nom = new URL(sp).pathname;
    } catch {
      /* garde l'adresse brute */
    }
    const avant = precedent?.plans[nom];
    const xml = await lire(f, sp);
    if (xml === null) {
      // Illisible aujourd'hui : on garde l'historique tel quel, sans relevé ni alerte (un doute se tait).
      if (avant) plans[nom] = avant;
      continue;
    }
    mesures += 1;
    const { urls, imagesMax } = compterPlan(xml);
    const e = evaluer({ urls, octets: octetsDe(xml), imagesMax }, nom, estDecoupe(nom, listes));
    const releves = [
      ...(avant?.releves ?? []).filter((r) => r.jour !== jour),
      { jour, part: e.part },
    ]
      .sort((a, b) => a.jour.localeCompare(b.jour))
      .slice(-HISTORIQUE_JOURS);
    let palierAlerte: Palier = avant?.palierAlerte ?? "ok";
    if (RANG[e.palier] < RANG[palierAlerte]) palierAlerte = e.palier; // redescendu : ré-armé
    if (RANG[e.palier] > RANG[palierAlerte] && deps.alerter) {
      const m = messagePalier(nom, e, dateAvant80(releves));
      const parti = await deps.alerter({ ...m, cle: `seo-plans-du-site:${nom}:${e.palier}` });
      if (parti) {
        palierAlerte = e.palier;
        alertes += 1;
      }
    }
    plans[nom] = { releves, palierAlerte };
  }
  if (mesures === 0) return { issue: "saute", motif: "aucun_plan_lisible" };

  // Copie JSON pure : les types `readonly` de l'état ne sont pas des `InputJsonValue` pour Prisma.
  const valeur = JSON.parse(JSON.stringify({ leJour: jour, plans })) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_PLANS },
    create: { key: CLE_CONFIG_PLANS, value: valeur },
    update: { value: valeur },
  });
  return { issue: "fait", plans: mesures, alertes };
}
