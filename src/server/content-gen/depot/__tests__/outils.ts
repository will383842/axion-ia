import { vi } from "vitest";
import type { PortsDepot } from "../depot";
import type { SujetPlan365 } from "../../plan-365/types";

export const SUJET: SujetPlan365 = {
  n: 1,
  jourCible: "2026-12-01",
  id: "E01",
  question: "Comment former une équipe à l'IA ?",
  motCle: "former équipe ia",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};

const PHRASE =
  "Une équipe progresse quand chaque personne manipule un cas concret de son métier, avec un accompagnement régulier et des exercices courts.";

function section(titre: string, paragraphes: number): string {
  return `## ${titre}\n\n${Array.from({ length: paragraphes }, () => PHRASE.repeat(3)).join("\n\n")}\n`;
}

export function markdownValide(extra: { corps?: string; entete?: string } = {}): string {
  return `---
titre: Comment former une équipe à l'IA ?
slug: former-equipe-ia
meta_description: Former une équipe à l'IA passe par des cas concrets, un rythme régulier et un suivi simple, expliqués pas à pas pour une PME.
mot_cle: former équipe ia
${extra.entete ?? ""}---

Former une équipe à l'IA consiste à partir de cas concrets du quotidien, à fixer un rythme régulier de pratique, puis à mesurer ce qui change dans le travail de chacun, étape après étape, sans jargon inutile ni promesse excessive pour la PME.

${["Les bases", "La méthode", "Les erreurs", "La mise en œuvre", "Le suivi", "Les outils"].map((t) => section(t, 3)).join("\n")}
${extra.corps ?? ""}
## FAQ

### Par où commencer ?

Par un cas concret de l'équipe.

### Combien de temps faut-il ?

Cela dépend du rythme choisi.

### Faut-il un outil particulier ?

Non, un outil simple suffit.

### Comment mesurer le résultat ?

Avec un indicateur choisi avant de commencer.

## Sources

- [INSEE](https://www.insee.fr/fr/accueil)
- [DARES](https://dares.travail-emploi.gouv.fr/)
`;
}

export function portsFactices(over: Partial<PortsDepot> = {}) {
  const creer = vi.fn(async () => "cree" as const);
  const ports: PortsDepot = {
    env: {},
    maintenant: () => new Date("2026-12-05T10:00:00Z"),
    jobExistant: async () => null,
    articlesPublies: async () => [],
    doublonJobs: async () => ({ passed: true }),
    structure: async () => ({
      tropProche: false,
      simhash: null,
      verdict: "ok",
      articleProcheId: null,
    }),
    corpusPublie: async () => new Map(),
    doctrine: async () => ({
      passed: true,
      blockingViolations: [],
      warnings: [],
      infos: [],
      axionIaCentricRatio: 1,
    }),
    configPorte: async () => ({}),
    financementPublicAutorise: () => false,
    creer,
    ...over,
  };
  return { ports, creer };
}
