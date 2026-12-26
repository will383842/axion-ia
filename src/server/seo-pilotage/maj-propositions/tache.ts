/**
 * Tâche `propositions-maj` (lot 22) : transforme les opportunités « déclin » et « bien classée,
 * jamais citée » en PROPOSITIONS de mise à jour d'articles, stockées dans Redis, à valider par
 * l'administrateur à l'écran. ÉTEINTE par défaut (`MAJ_ARTICLES_ACTIVE` ET
 * `MAJ_ARTICLES_OPPORTUNITES` à "true" exact). Ne réécrit rien, ne publie rien.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  proposerOpportunites,
  sourceOpportunitesActive,
} from "../adaptateur/axion-server-content-gen-quality-source-opportunites";
import { lireOpportunitesContenu } from "./lecture";
import {
  articlesEnPauseMaj,
  enregistrer,
  lireDeLaSemaine,
  semainesRecentes,
  type RedisMaj,
} from "./stockage";

export interface DepsTacheProposerMaj {
  readonly prisma: Pick<PrismaClient, "seoOpportunite" | "geoPanelReponse">;
  readonly redis: RedisMaj;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export async function tacheProposerMaj(
  d: DepsTacheProposerMaj,
): Promise<
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly propositions: number }
> {
  const env = d.env ?? process.env;
  if (!sourceOpportunitesActive(env)) return { issue: "saute", motif: "eteint" };
  const maintenant = (d.maintenant ?? (() => new Date()))();
  const semaine = semainesRecentes(maintenant, 1)[0] ?? "";
  const r = await proposerOpportunites({
    env,
    semaine,
    lireOpportunites: async () => {
      const enPause = await articlesEnPauseMaj(d.redis, maintenant);
      const lues = await lireOpportunitesContenu(d.prisma, maintenant);
      return lues.filter((o) => !enPause.has(o.slug));
    },
    propositionsDeLaSemaine: (s) => lireDeLaSemaine(d.redis, s),
    enregistrerProposition: (p) => enregistrer(d.redis, p),
  });
  return { issue: "fait", propositions: r.propositions.length };
}
