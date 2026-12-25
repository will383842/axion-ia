/**
 * 404 servis aux robots d'IA : compte par robot et par FORME d'adresse. Module PUR, sur les lignes que la
 * tâche `robots-ia` a déjà reçues de Cloudflare (aucune requête de plus).
 */
import { DOSSIER_ADMIN } from "../exploration/dossiers";
import { gabaritDe } from "../familles-404";
import { classerUserAgent, type LigneRobotBrute } from "./robots-ia";

/** Gabarits gardés par robot ; le reste est additionné sous `GABARIT_AUTRES`, jamais perdu. */
export const GABARITS_404_MAX = 12;
export const GABARIT_AUTRES = "(autres adresses)";

export interface Gabarit404 {
  readonly gabarit: string;
  readonly nombre: number;
}

export interface Robot404 {
  readonly robot: string;
  readonly total: number;
  readonly gabarits: readonly Gabarit404[];
}

const SEGMENTS_MAX = 8;

/** Dossier sans risque : un mot court du site. Adresse e-mail, numéro, jeton ou texte encodé : non. */
const DOSSIER_LISIBLE = /^(?!.*\d{5})[a-z0-9._-]{1,40}$/i;

/**
 * Forme d'une adresse en 404. Le paramètre d'URL est jeté AVANT tout, la console est masquée par
 * `gabaritDe`, et le dossier gardé est remplacé par `*` s'il peut porter une donnée personnelle. Les
 * versions Markdown gardent leur rubrique : c'est la question posée (page fermée, ou panne ?).
 */
export function gabarit404(chemin: string, segmentAdmin: string): string {
  const propre = chemin.split(/[?#]/)[0] ?? "";
  // `gabaritDe` compare à la casse près et au premier dossier seulement : ici, le moindre morceau suffit.
  if (segmentAdmin !== "" && propre.toLowerCase().includes(segmentAdmin.toLowerCase())) {
    return DOSSIER_ADMIN;
  }
  const md = /^\/api\/markdown\/([a-z-]{1,20})\/[^/]+$/.exec(propre);
  if (md) return `/api/markdown/${md[1]}/*`;
  const g = gabaritDe(propre, segmentAdmin);
  return g
    .split("/")
    .map((s) => (s === "" || s === "*" || DOSSIER_LISIBLE.test(s) ? s : "*"))
    .slice(0, SEGMENTS_MAX + 1)
    .join("/");
}

/** Par robot : nombre de 404 et formes d'adresses les plus demandées. Ni adresse complète, ni user-agent. */
export function agreger404(lignes: readonly LigneRobotBrute[], segmentAdmin: string): Robot404[] {
  const m = new Map<string, Map<string, number>>();
  if (!Array.isArray(lignes)) return [];
  for (const l of lignes) {
    if (!l || l.statut !== 404 || !Number.isInteger(l.nombre) || l.nombre <= 0) continue;
    const c = classerUserAgent(l.userAgent);
    if (!c) continue;
    const g = gabarit404(l.chemin, segmentAdmin);
    const r = m.get(c.robot) ?? new Map<string, number>();
    r.set(g, (r.get(g) ?? 0) + l.nombre);
    m.set(c.robot, r);
  }
  return [...m.entries()]
    .map(([robot, r]) => {
      const tout = [...r.entries()]
        .map(([gabarit, nombre]) => ({ gabarit, nombre }))
        .sort((a, b) => b.nombre - a.nombre || a.gabarit.localeCompare(b.gabarit));
      const reste = tout.slice(GABARITS_404_MAX).reduce((s, g) => s + g.nombre, 0);
      return {
        robot,
        total: tout.reduce((s, g) => s + g.nombre, 0),
        gabarits: [
          ...tout.slice(0, GABARITS_404_MAX),
          ...(reste > 0 ? [{ gabarit: GABARIT_AUTRES, nombre: reste }] : []),
        ],
      };
    })
    .sort((a, b) => b.total - a.total || a.robot.localeCompare(b.robot));
}
