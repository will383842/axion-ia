/**
 * Mesure Google des pages ouvertes : inspection d'URL, une fois par jour. Module PUR : l'inspection, le quota et
 * l'attente sont injectés. Une mesure partielle ou en échec est « indisponible » : elle n'est jamais présentée
 * comme une mesure.
 */
import { aParis } from "@/lib/cas-concrets/ouverture-etat";
import type { MesureGoogle } from "@/features/pages-apporteurs/vagues/etat";
import { INTERVALLE_MIN_MS } from "@/server/seo-pilotage/inspection/quota";
import type { ResultatInspection } from "@/server/seo-pilotage/inspection/rotation";

const HEURE_MESURE = 6;
const ESSAIS_PAR_JOUR = 3;
/** Une heure, moins la dérive d'un passage. */
const ENTRE_ESSAIS_MS = 55 * 60_000;
const PART_DE_REPONSES = 0.8;
/** Une mesure coupée en route ne perd que les dernières réponses. */
const ENREGISTRER_TOUTES_LES = 10;

export interface DepsMesure {
  pages: ReadonlyArray<{ slug: string; url: string }>;
  precedente: MesureGoogle | null;
  /** Réserve le quota : rend le nombre d'inspections accordées. */
  reserver: (n: number) => Promise<number>;
  inspecter: (url: string) => Promise<ResultatInspection>;
  attendre: (ms: number) => Promise<void>;
  maintenant: () => Date;
  /** Garde les réponses déjà reçues, « indisponible » tant que la mesure n'est pas finie. */
  enregistrer?: (mesure: MesureGoogle) => Promise<void>;
}

export function mesureDue(precedente: MesureGoogle | null, maintenant: Date): boolean {
  const { jour, heure } = aParis(maintenant);
  if (heure < HEURE_MESURE) return false;
  if (!precedente || precedente.jour !== jour) return true;
  if (precedente.etat === "ok") return false;
  return (
    (precedente.essais ?? 1) < ESSAIS_PAR_JOUR &&
    (!precedente.essaiLe ||
      maintenant.getTime() - Date.parse(precedente.essaiLe) >= ENTRE_ESSAIS_MS)
  );
}

export async function mesurerGoogle(deps: DepsMesure): Promise<MesureGoogle> {
  const maintenant = deps.maintenant();
  const { jour } = aParis(maintenant);
  const avant = deps.precedente;
  const duJour = avant?.jour === jour ? avant : null;
  const pages: MesureGoogle["pages"] = { ...duJour?.pages };
  let interrompue = false;
  const bilan = (ok: boolean): MesureGoogle => ({
    jour,
    etat: ok ? "ok" : "indisponible",
    derniereReussite: ok
      ? jour
      : (avant?.derniereReussite ?? (avant?.etat === "ok" ? avant.jour : null)),
    pages: { ...pages },
    // Le même numéro d'essai pour l'enregistrement en cours de route et pour la fin.
    essais: (duJour?.essais ?? 0) + 1,
    essaiLe: maintenant.toISOString(),
  });
  let recues = 0;
  try {
    const restantes = deps.pages.filter((p) => !pages[p.slug]);
    const accordees = restantes.length > 0 ? await deps.reserver(restantes.length) : 0;
    interrompue = accordees < restantes.length && accordees === 0;
    for (const [i, p] of restantes.slice(0, accordees).entries()) {
      if (i > 0) await deps.attendre(INTERVALLE_MIN_MS);
      const r = await deps.inspecter(p.url);
      if (r.etat === "quota" || r.etat === "identifiants_absents") {
        interrompue = true;
        break;
      }
      if (r.etat !== "ok") continue;
      pages[p.slug] = {
        verdict: r.resultat.verdict ?? null,
        passage: r.resultat.dernierPassageRobot?.toISOString() ?? null,
      };
      if (++recues % ENREGISTRER_TOUTES_LES === 0)
        await deps.enregistrer?.(bilan(false)).catch(() => undefined);
    }
  } catch {
    interrompue = true;
  }
  const reponses = deps.pages.filter((p) => pages[p.slug]).length;
  const ok =
    !interrompue && deps.pages.length > 0 && reponses >= PART_DE_REPONSES * deps.pages.length;
  return bilan(ok);
}
