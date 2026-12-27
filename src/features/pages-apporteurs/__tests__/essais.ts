/** Outils communs aux tests : la page témoin, et de quoi la casser. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { casPublieParSlug, estPublie } from "@/lib/cas-concrets/publication";

import { controler, type Entree, type Options, type Rapport } from "../controle";
import { pageSchema, type PageApporteur } from "../types";

export const RACINE = process.cwd();
export const DOSSIER = join(RACINE, "src/features/pages-apporteurs");
export const CONTENUS = join(DOSSIER, "contenus");
export const TEMOIN = "combien-gagne-un-apporteur-d-affaires";

export const contenusPresents = (): Entree[] =>
  readdirSync(CONTENUS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({
      slug: f.slice(0, -5),
      brut: JSON.parse(readFileSync(join(CONTENUS, f), "utf8")) as unknown,
    }));

export const OPTIONS: Options = {
  racine: RACINE,
  casPublie: (x) => casPublieParSlug(x)?.id ?? (estPublie(x) ? x : null),
};

/** Une copie neuve de la page témoin, au format brut, sans date de publication. */
export const temoin = (): PageApporteur => {
  const page = pageSchema.parse(JSON.parse(readFileSync(join(CONTENUS, `${TEMOIN}.json`), "utf8")));
  delete page.publieLe;
  return page;
};

export function rapport(
  casser: (p: PageApporteur) => void,
  slug = TEMOIN,
  options: Partial<Options> = {},
): Rapport {
  const page = temoin();
  page.slug = slug;
  casser(page);
  return controler([{ slug, brut: page }], { ...OPTIONS, ...options })[0]!;
}

export const section = (p: PageApporteur, id: string) => p.sections.find((s) => s.id === id)!;
