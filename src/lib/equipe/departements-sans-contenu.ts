/**
 * L10 : une page de département sans collaborateur publié ni contenu propre reste visible, mais sort de Google
 * (`noindex,follow`, absente du plan du site). Elle y revient seule dès que l'un ou l'autre existe.
 *
 * UNE seule décision, lue par la page et par le plan du site. Drapeau `DEPARTEMENTS_VIDES_NOINDEX_ENABLED`, éteint
 * par défaut : rien n'est lu et rien ne change. Toute lecture impossible (base factice du build, panne) : aucun
 * département n'est déclaré vide, les pages restent indexables et au plan.
 *
 * Les pages des collaborateurs et des régions ne sont pas concernées. Lisible par le worker (ni `server-only`, ni `next/*`).
 */
import { CLES_EQUIPE, lireValeur } from "@/server/equipe/interrupteurs";
import { lireCodesFichesPubliees } from "@/server/equipe/fiche-departement/stockage";
import { prisma } from "@/lib/prisma";

import { baseAbsente } from "./base-absente";
import { listPublishedMembers } from "./collaborateurs";
import { codeDepartementNormal, tousLesCodesDepartement } from "./departements-limitrophes";
import { membresIndexablesEquipe } from "./hub";
import { listFichesProvisoires } from "./provisoire-lecture";

const AUCUN: ReadonlySet<string> = new Set();

export function drapeauDepartementsVides(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["DEPARTEMENTS_VIDES_NOINDEX_ENABLED"] === "true";
}

/**
 * Codes des départements qui n'ont ni collaborateur publié (fiche finale ou page générique visible) ni fiche
 * locale affichée. Sans égard au drapeau (le worker s'en sert pour reconnaître une sortie voulue du plan).
 */
export async function lireDepartementsSansContenu(): Promise<ReadonlySet<string>> {
  if (baseAbsente()) return AUCUN;
  try {
    // Lectures qui lèvent : les lecteurs publics rendent « vide » ou « éteint » quand la base manque.
    await prisma.teamMember.count();
    const reglages = await prisma.siteSetting.findMany({
      where: { key: { in: [CLES_EQUIPE.fichesDepartementAffichage] } },
      select: { value: true },
    });
    const fichesAffichees = reglages.some((r) => lireValeur(r.value).actif);
    const [membres, generiques, fiches] = await Promise.all([
      listPublishedMembers(),
      listFichesProvisoires(),
      fichesAffichees ? lireCodesFichesPubliees() : Promise.resolve([]),
    ]);
    const pleins = new Set<string | null>([
      ...membresIndexablesEquipe(membres).map((m) => codeDepartementNormal(m.departmentCode)),
      ...generiques.map((g) => codeDepartementNormal(g.departementCode)),
      ...fiches,
    ]);
    return new Set(tousLesCodesDepartement().filter((c) => !pleins.has(c)));
  } catch (e) {
    console.warn(
      "[departement] contenu illisible, pages gardées indexables :",
      e instanceof Error ? e.message : e,
    );
    return AUCUN;
  }
}

/** Départements à sortir de Google : la seule fonction lue par la page et par le plan du site. */
export async function departementsHorsIndex(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<ReadonlySet<string>> {
  return drapeauDepartementsVides(env) ? lireDepartementsSansContenu() : AUCUN;
}
