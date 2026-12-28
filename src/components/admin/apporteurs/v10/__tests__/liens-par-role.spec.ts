/**
 * Lot 6-D — pour CHAQUE rôle, aucun lien du menu, de ⌘K ni de la barre vers une page refusée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => null }));

import { sectionsConsoleV10 } from "../sections";
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { buildAdminNav } from "@/lib/admin-nav";
import {
  peutEngager,
  peutOuvrirRubriqueApporteurs,
  ROLES_ADMIN,
} from "@/server/auth/habilitations";

const CONSOLE = join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
const lire = (f: string) => readFileSync(join(CONSOLE, f), "utf8");

/** Les droits réels des pages, relus par le parcours des six rôles. */
const refusee = (role: string, chemin: string): boolean => {
  if (chemin === "/imprimes/trame-apporteur")
    return !peutVoirLesAppels(role) || !peutOuvrirRubriqueApporteurs(role);
  if (chemin === "/apporteurs/documents" || chemin === "/apporteurs/modeles-emails")
    return !peutEngager(role, "contresigner");
  if (chemin === "/apporteurs/challenges") return false;
  if (chemin.startsWith("/annonces") || chemin === "/tunnels/apporteurs")
    return !peutOuvrirRubriqueApporteurs(role);
  return chemin.startsWith("/apporteurs") && !peutOuvrirRubriqueApporteurs(role);
};

describe.each(ROLES_ADMIN)("liens des apporteurs, rôle %s", (role) => {
  it("menu et ⌘K", () => {
    const menu = buildAdminNav("p", {
      apporteursV10: {
        pilotage: false,
        retours: false,
        challenges: true,
        rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
        trameOuverte: peutVoirLesAppels(role),
      },
    });
    expect(menu.map((i) => i.href.replace("/fr/p", "")).filter((c) => refusee(role, c))).toEqual(
      [],
    );
  });

  it("barre de section", () => {
    const liens = sectionsConsoleV10({
      challengesActifs: true,
      annee: 2026,
      peutFacturer: peutEngager(role, "facturer"),
      peutContresigner: peutEngager(role, "contresigner"),
      peutVoirAppels: peutVoirLesAppels(role),
      peutVoirCartesQr: role === "super_admin" || role === "admin",
      rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
    }).flatMap((s) => [...s.pages, ...s.autres].map((p) => p.chemin));
    expect(liens.filter((c) => refusee(role, c))).toEqual([]);
    if (role === "admin") expect(liens).toContain("/apporteurs/documents");
  });
});

describe("les écrans transmettent le rôle", () => {
  it("pastilles : rien n'est lu pour un rôle à qui la rubrique est fermée", () => {
    expect(lire("layout.tsx")).toMatch(
      /rubriqueOuverte === false\s*\? APPORTEURS_NAV_VIDES\s*: compterApporteursNav\(new Date\(\), \{\s*contrats: peutAgirSurLesApporteurs\(roleSession\),/,
    );
  });
  it("les deux layouts, la liste et la fiche des challenges, le tableau de bord", () => {
    expect(lire("apporteurs/layout.tsx")).toMatch(/peutContresigner: peutEngager\(role/);
    expect(lire("contacts/commercial/layout.tsx")).toMatch(
      /if \(!peutOuvrirRubriqueApporteurs\(role\)\) return/,
    );
    expect(lire("apporteurs/challenges/page.tsx")).toMatch(
      /peutOuvrirRubriqueApporteurs\(acces\.role\) \?/,
    );
    expect(lire("apporteurs/challenges/[id]/page.tsx")).toMatch(
      /challengesPrimesActifs\(\) && peutVoirLesEchanges\(acces\.role\)/,
    );
    expect(lire("_v2/DashboardV2.tsx")).toMatch(
      /peutOuvrirRubriqueApporteurs\(role\) \? \(\s*<ApporteursEnAttenteSection/,
    );
  });
});
