/**
 * R18 — détecteur PUR : (1) qwant + ecosia ensemble en hausse de plus de 50 % ; (2) une source IA
 * qui chute. Règle d'or du pilotage : une donnée absente ne produit jamais d'alerte. Des planchers
 * évitent le bruit sur de petits volumes. Texte fixe : des noms de sources et des pourcentages.
 */
import type { Alerte } from "../alertes/detecteurs";
import { estIA } from "./sources";
import type { SemaineSources } from "./types";

export const SEUIL_HAUSSE_QWANT_ECOSIA = 0.5;
/** Chute d'une source IA (part perdue) à partir de laquelle on alerte. */
export const SEUIL_CHUTE_IA = 0.5;
/** Visites minimales la semaine précédente : en dessous, une variation n'est que du bruit. */
export const PLANCHER_VISITES = 10;
/** Relevé hebdomadaire : une même alerte ne repart pas avant sept jours. */
const REPETITION_S = 7 * 24 * 3600;

const pct = (n: number): string => `${Math.round(n * 100)} %`;
const visitesDe = (s: SemaineSources, source: string): number =>
  s.lignes.find((l) => l.source === source)?.visites ?? 0;

export function alertesSourcesTrafic(
  courante: SemaineSources | null,
  precedente: SemaineSources | null,
): Alerte[] {
  if (!courante || !precedente) return [];
  const sortie: Alerte[] = [];

  const avant = visitesDe(precedente, "qwant") + visitesDe(precedente, "ecosia");
  const apres = visitesDe(courante, "qwant") + visitesDe(courante, "ecosia");
  if (avant >= PLANCHER_VISITES && (apres - avant) / avant > SEUIL_HAUSSE_QWANT_ECOSIA) {
    sortie.push({
      cle: "sources-qwant-ecosia-hausse",
      repetitionS: REPETITION_S,
      titre: "Qwant et Ecosia montent",
      quoi: `Les visites venues de Qwant et Ecosia ensemble passent de ${avant} à ${apres} (+${pct((apres - avant) / avant)}) sur 7 jours.`,
      action:
        "Regarder les pages d'arrivée dans l'onglet Performances : ces moteurs reprennent l'index de Bing, vérifier que Bing indexe bien les pages concernées.",
    });
  }

  for (const l of precedente.lignes) {
    if (!estIA(l.source) || l.visites < PLANCHER_VISITES) continue;
    const a = visitesDe(courante, l.source);
    const chute = (l.visites - a) / l.visites;
    if (chute >= SEUIL_CHUTE_IA) {
      const nom = l.source.slice(3);
      sortie.push({
        cle: `sources-ia-chute-${nom}`,
        repetitionS: REPETITION_S,
        titre: `Les visites venues de ${nom} chutent`,
        quoi: `Les visites venues de ${nom} passent de ${l.visites} à ${a} (-${pct(chute)}) sur 7 jours.`,
        action:
          "Vérifier que les robots d'IA ne sont pas bloqués (robots.txt) et que les pages citées répondent toujours.",
      });
    }
  }
  return sortie;
}
