/**
 * P-sitemap-8 : règles PURES du retrait borné d'une adresse cassée du plan du site (aucun réseau, base
 * ni variable d'environnement). Des chemins publics, des motifs et des dates seulement.
 *
 * Retrait : deux relevés en défaut espacés d'au moins 24 h (marge d'1 h pour un passage quotidien) ; jamais une
 * adresse qui a des clics sur 28 jours (proposition) ; 20 par jour et 200 en tout au plus ; réintégration dès
 * que l'adresse redevient saine ; une annulation humaine (« refusée ») est définitive.
 */
export const RETRAITS_PAR_JOUR = 20;
export const EXCLUS_MAX = 200;
export const ECART_MIN_MS = 23 * 3_600_000;

export type Motif = "erreur_404" | "redirection" | "noindex" | "canonique_ailleurs";
/** `illisible` : ne prouve rien (5xx, réseau) ; `null` : saine. */
export type Defaut = Motif | "illisible" | null;
/** `proposition` tant que la décision D-Q1 n'est pas « oui ». */
export type ModeRetraits = "proposition" | "auto";

export interface EtatRetraits {
  readonly mode: ModeRetraits;
  /** Premier relevé en défaut, par chemin. */
  readonly suspects: Readonly<Record<string, { motif: Motif; depuis: string }>>;
  readonly exclus: Readonly<Record<string, { motif: Motif; retireLe: string }>>;
  /** Déjà proposés (une seule alerte par adresse). */
  readonly proposes: ReadonlyArray<string>;
  /** Annulés par un humain : plus jamais retirés. */
  readonly refuses: ReadonlyArray<string>;
}

export const ETAT_VIDE: EtatRetraits = {
  mode: "proposition",
  suspects: {},
  exclus: {},
  proposes: [],
  refuses: [],
};

export interface Reponse {
  readonly statut: number | null;
  readonly corps: string;
  readonly enTeteRobots: string | null;
  readonly location: string | null;
}

const baliseRobots = /<meta[^>]+name=["'](?:robots|googlebot)["'][^>]*>/gi;
const canonique = /<link[^>]+rel=["']canonical["'][^>]*>/i;

export function defautDe(url: string, r: Reponse): Defaut {
  if (r.statut === null) return "illisible";
  if (r.statut === 404 || r.statut === 410) return "erreur_404";
  if (r.statut >= 300 && r.statut < 400) return "redirection";
  if (r.statut !== 200) return "illisible";
  if (/noindex/i.test(r.enTeteRobots ?? "")) return "noindex";
  if ((r.corps.match(baliseRobots) ?? []).some((b) => /noindex/i.test(b))) return "noindex";
  const href = canonique.exec(r.corps)?.[0].match(/href=["']([^"']+)["']/i)?.[1];
  if (href) {
    const sansBarre = (u: string) => u.replace(/\/$/, "");
    try {
      if (sansBarre(new URL(href, url).href) !== sansBarre(url)) return "canonique_ailleurs";
    } catch {
      return "illisible";
    }
  }
  return null;
}

export interface Proposition {
  readonly chemin: string;
  readonly motif: Motif;
  readonly clics: number;
}

export function appliquerReleves(args: {
  etat: EtatRetraits;
  releves: ReadonlyArray<{ chemin: string; motif: Defaut }>;
  maintenant: Date;
  /** Clics sur 28 jours par chemin. */
  clics: ReadonlyMap<string, number>;
  mode: ModeRetraits;
}): {
  etat: EtatRetraits;
  retires: Array<{ chemin: string; motif: Motif }>;
  propositions: Proposition[];
  reintegres: string[];
} {
  const { etat, maintenant, clics, mode } = args;
  const suspects = { ...etat.suspects };
  const exclus = { ...etat.exclus };
  const proposes: Record<string, true> = Object.fromEntries(etat.proposes.map((c) => [c, true]));
  const retires: Array<{ chemin: string; motif: Motif }> = [];
  const propositions: Proposition[] = [];
  const reintegres: string[] = [];
  const jour = maintenant.toISOString().slice(0, 10);
  let duJour = Object.values(exclus).filter((e) => e.retireLe.startsWith(jour)).length;

  for (const { chemin, motif } of args.releves) {
    if (motif === "illisible") continue;
    if (motif === null) {
      delete suspects[chemin];
      delete proposes[chemin];
      if (exclus[chemin]) {
        delete exclus[chemin];
        reintegres.push(chemin);
      }
      continue;
    }
    if (exclus[chemin] || etat.refuses.includes(chemin)) continue;
    const vu = suspects[chemin];
    if (!vu) {
      suspects[chemin] = { motif, depuis: maintenant.toISOString() };
      continue;
    }
    if (maintenant.getTime() - Date.parse(vu.depuis) < ECART_MIN_MS) continue;
    const n = clics.get(chemin) ?? 0;
    if (n > 0 || mode !== "auto") {
      if (!proposes[chemin]) {
        proposes[chemin] = true;
        propositions.push({ chemin, motif, clics: n });
      }
      continue;
    }
    if (duJour >= RETRAITS_PAR_JOUR || Object.keys(exclus).length >= EXCLUS_MAX) continue;
    duJour += 1;
    exclus[chemin] = { motif, retireLe: maintenant.toISOString() };
    delete suspects[chemin];
    delete proposes[chemin];
    retires.push({ chemin, motif });
  }
  return {
    etat: { ...etat, suspects, exclus, proposes: Object.keys(proposes) },
    retires,
    propositions,
    reintegres,
  };
}

export type Verdict = "efficace" | "sans_effet" | "nuisible" | "perturbe" | "inconnu";

/** Effet d'un retrait, à J+14 puis J+28, d'après la dernière inspection Google de l'adresse. */
export function verdictRetrait(a: {
  inspection: string | null;
  reintegree: boolean;
  perturbe: boolean;
}): Verdict {
  if (a.perturbe) return "perturbe";
  if (a.reintegree) return "nuisible";
  if (a.inspection === null) return "inconnu";
  return a.inspection === "PASS" ? "sans_effet" : "efficace";
}

/** Lecture tolérante de l'état stocké ; tout champ inattendu retombe sur le plus prudent. */
export function lireEtatRetraits(valeur: unknown): EtatRetraits {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return ETAT_VIDE;
  const v = valeur as Partial<EtatRetraits>;
  const objet = <T>(o: unknown): Record<string, T> =>
    typeof o === "object" && o !== null && !Array.isArray(o) ? (o as Record<string, T>) : {};
  const liste = (l: unknown): string[] =>
    Array.isArray(l) ? l.filter((x): x is string => typeof x === "string") : [];
  return {
    mode: v.mode === "auto" ? "auto" : "proposition",
    suspects: objet(v.suspects),
    exclus: objet(v.exclus),
    proposes: liste(v.proposes),
    refuses: liste(v.refuses),
  };
}
