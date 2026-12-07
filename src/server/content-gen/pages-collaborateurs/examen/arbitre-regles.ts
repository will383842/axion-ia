/**
 * Règles écrites de l'arbitre (code pur) : elles décident SEULES dans tous les cas sauf « candidate prête »,
 * où l'arbitre à modèle peut seulement confirmer ou durcir. Le code tranche toujours.
 */
import {
  CODES_PLAN_MAX,
  SECTIONS_PLAN_MAX,
  definitionDuCode,
  type Cause,
  type CodeReprise,
  type PlanReprise,
} from "./codes";

export interface ConstatClasse {
  readonly code: string;
  /** `null` : la page entière. */
  readonly section: string | null;
}

export type DecisionRegles =
  | { type: "a_refaire"; cause: Cause; motif: string | null }
  | { type: "reprise"; plan: PlanReprise }
  | { type: "candidate_prete" };

export interface ContexteRegles {
  readonly reprises: number;
  readonly reprisesMax: number;
  /** La reprise précédente a réduit le nombre de codes majeurs (ou aucune reprise n'a eu lieu). */
  readonly progres: boolean;
  readonly budgetOk: boolean;
  /** Sections dont le texte repris a été refusé : plus reprises. */
  readonly sectionsFermees: ReadonlySet<string>;
}

const ORDRE_CAUSES: ReadonlyArray<Cause> = ["personne", "photo", "indexation", "texte"];

/** Codes de reprise candidats par section : majeurs reprenables, puis mineurs reprenables, 3 au plus. */
export function planCandidat(
  constats: ReadonlyArray<ConstatClasse>,
  fermees: ReadonlySet<string>,
): PlanReprise {
  const parSection = new Map<string, CodeReprise[]>();
  const ajouter = (gravite: "majeur" | "mineur") => {
    for (const c of constats) {
      const d = definitionDuCode(c.code);
      if (!d || d.gravite !== gravite || d.reprise === null || c.section === null) continue;
      if (fermees.has(c.section)) continue;
      const l = parSection.get(c.section) ?? [];
      if (!l.includes(d.reprise) && l.length < CODES_PLAN_MAX) l.push(d.reprise);
      parSection.set(c.section, l);
    }
  };
  ajouter("majeur");
  // Seules les sections qui ont au moins un code majeur sont reprises ; les mineurs s'y ajoutent.
  const avecMajeur = new Set(parSection.keys());
  ajouter("mineur");
  return [...parSection.entries()]
    .filter(([id]) => avecMajeur.has(id))
    .slice(0, SECTIONS_PLAN_MAX)
    .map(([section, codes]) => ({ section, codes }));
}

/** Nombre de codes majeurs reprenables portant sur les sections données. */
export function compterMajeursReprenables(
  constats: ReadonlyArray<ConstatClasse>,
  sections: ReadonlyArray<string>,
): number {
  return constats.filter((c) => {
    const d = definitionDuCode(c.code);
    return (
      d?.gravite === "majeur" &&
      d.reprise !== null &&
      c.section !== null &&
      sections.includes(c.section)
    );
  }).length;
}

export function appliquerRegles(
  constats: ReadonlyArray<ConstatClasse>,
  ctx: ContexteRegles,
): DecisionRegles {
  const defs = constats
    .map((c) => ({ c, d: definitionDuCode(c.code) }))
    .filter((x) => x.d !== undefined);
  // 3. un défaut de gabarit : à corriger dans le code, aucune reprise.
  if (defs.some((x) => x.d!.gravite === "gabarit")) {
    return { type: "a_refaire", cause: "gabarit", motif: null };
  }
  const majeurs = defs.filter((x) => x.d!.gravite === "majeur");
  if (majeurs.length > 0) {
    const plan = planCandidat(constats, ctx.sectionsFermees);
    // 4. reprise possible : bornée, avec progrès et budget.
    if (plan.length > 0 && ctx.reprises < ctx.reprisesMax && ctx.progres && ctx.budgetOk) {
      return { type: "reprise", plan };
    }
    // 5. majeur restant : à refaire, cause la plus utile à Will.
    const causes = new Set(majeurs.map((x) => x.d!.cause));
    const cause = ORDRE_CAUSES.find((k) => causes.has(k)) ?? "texte";
    const reprisable = plan.length > 0;
    const motif = !reprisable
      ? null
      : ctx.reprises >= ctx.reprisesMax
        ? "reprises_epuisees"
        : !ctx.progres
          ? "sans_progres"
          : "plafond_page";
    return { type: "a_refaire", cause, motif };
  }
  // 6. seulement des mineurs, ou rien.
  return { type: "candidate_prete" };
}
