/**
 * Lot 6-D — le menu ne propose à aucun rôle une page de la rubrique qui lui est refusée.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { entreesApporteursV10 } from "@/features/apporteurs-reseau/design-v10/entrees-console-v10";
import { buildAdminNav } from "@/lib/admin-nav";
import { ecransFermes } from "@/server/auth/ecrans-par-role";
import { peutOuvrirRubriqueApporteurs, ROLES_ADMIN } from "@/server/auth/habilitations";

vi.mock("@/auth", () => ({ auth: async () => null }));

const CLES = [
  "APPORTEUR_CONSOLE_V10_ENABLED",
  "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
  "APPORTEUR_RETOURS_ENABLED",
  "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
] as const;

afterEach(() => {
  for (const c of CLES) delete process.env[c];
});

const BASE = "/fr/p";

function menu(role: string) {
  const entrees = entreesApporteursV10();
  return buildAdminNav("p", {
    apporteursV10: entrees && {
      ...entrees,
      rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
    },
  });
}

/** « Tunnel apporteurs » est rangé dans « Tunnels », mais suit la règle de la rubrique. */
const dansLaRubrique = (i: { href: string; group: string }) =>
  i.group === "apporteurs" ||
  i.href.startsWith(`${BASE}/apporteurs`) ||
  i.href === `${BASE}/tunnels/apporteurs`;

describe.each(ROLES_ADMIN)("menu des apporteurs, rôle %s", (role) => {
  it("tout allumé : rien vers une page refusée", () => {
    for (const c of CLES) process.env[c] = "true";
    const hrefs = menu(role)
      .filter(dansLaRubrique)
      .map((i) => i.href);
    if (role === "editor" || role === "reader") {
      // Pilotage : page en « consultation » (gardePage), ouverte à tous les rôles, comme Challenges.
      expect(hrefs).toEqual([`${BASE}/apporteurs/pilotage`, `${BASE}/apporteurs/challenges`]);
    } else {
      expect(menu(role)).toEqual(buildAdminNav("p", { apporteursV10: entreesApporteursV10() }));
      expect(hrefs).toContain(`${BASE}/apporteurs/a-traiter`);
    }
  });

  it("console éteinte : la barre d'avant, à l'identique", () => {
    expect(menu(role)).toEqual(buildAdminNav("p"));
  });

  it("les autres groupes ne changent pas", () => {
    for (const c of CLES) process.env[c] = "true";
    expect(menu(role).filter((i) => !dansLaRubrique(i))).toEqual(
      buildAdminNav("p", { apporteursV10: entreesApporteursV10() }).filter(
        (i) => !dansLaRubrique(i),
      ),
    );
  });
});

/** Comme le layout : le menu construit, puis les écrans que leur page refuse au rôle. */
function affiche(role: string): string[] {
  const fermes = ecransFermes("p", role, () => true);
  return menu(role)
    .map((i) => i.href)
    .filter((h) => !fermes.has(h));
}

const RESERVEES = [
  "apporteurs",
  "apporteurs/entreprises",
  "apporteurs/commissions",
  "apporteurs/releves",
  "contacts/commercial",
  "tunnels/apporteurs",
  "qr-codes/cartes-apporteurs",
];
const RESERVEES_V10 = ["apporteurs/a-traiter", "apporteurs/retours"];

describe.each([false, true])("menu affiché, console V10 %s", (allumee) => {
  it.each(ROLES_ADMIN)("rôle %s : chaque adresse présente ou retirée", (role) => {
    if (allumee) for (const c of CLES) process.env[c] = "true";
    const hrefs = affiche(role);
    const ouverte = role !== "editor" && role !== "reader";
    for (const chemin of [...RESERVEES, ...(allumee ? RESERVEES_V10 : [])]) {
      expect(hrefs.includes(`${BASE}/${chemin}`), chemin).toBe(ouverte);
    }
    expect(hrefs).toContain(`${BASE}/apporteurs/challenges`);
    expect(hrefs.includes(`${BASE}/apporteurs/pilotage`)).toBe(allumee);
  });
});

describe("rôle limité, pilotage allumé un jour", () => {
  it("« Pilotage » puis « Challenges et primes », rien d'autre", () => {
    const hrefs = buildAdminNav("p", {
      apporteursV10: { pilotage: true, retours: true, challenges: true, rubriqueOuverte: false },
    })
      .filter(dansLaRubrique)
      .map((i) => i.href);
    expect(hrefs).toEqual([`${BASE}/apporteurs/pilotage`, `${BASE}/apporteurs/challenges`]);
  });
});

describe("rôle limité, challenges éteints", () => {
  it("le groupe disparaît", () => {
    process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
    expect(menu("reader").filter(dansLaRubrique)).toEqual([]);
  });
});

describe("trame d'échange : proposée seulement à qui sa page s'ouvre (recette 99, N6)", () => {
  const trames = (trameOuverte: boolean) =>
    buildAdminNav("p", {
      apporteursV10: { pilotage: false, retours: false, challenges: false, trameOuverte },
    }).filter((i) => i.label === "Trame d'échange");
  it("secrétariat : aucune ligne, ni dans ⌘K ni ailleurs", () => {
    expect(trames(false)).toEqual([]);
  });
  it("qui voit les appels : la ligne reste", () => {
    expect(trames(true)).toHaveLength(1);
  });
});
