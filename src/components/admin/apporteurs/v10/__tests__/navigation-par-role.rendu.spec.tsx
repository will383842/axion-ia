/**
 * Lot 6-D — barre, fil d'Ariane et pastilles : rien vers une page refusée au rôle.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ chemin: "/fr/secret/apporteurs/challenges" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.chemin }));

import { badgeApporteurs } from "@/components/admin/ui/badges-apporteurs";
import { buildAdminNav } from "@/lib/admin-nav";
import {
  peutEngager,
  peutOuvrirRubriqueApporteurs,
  ROLES_ADMIN,
} from "@/server/auth/habilitations";

import { NavigationSectionV10 } from "../../NavigationSectionV10";
import { sectionsConsoleV10 } from "../sections";

const rendu = (role: string, challengesActifs = true): string =>
  renderToStaticMarkup(
    <NavigationSectionV10
      adminPrefix="secret"
      sections={sectionsConsoleV10({
        challengesActifs,
        annee: 2026,
        peutFacturer: peutEngager(role, "facturer"),
        rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
      })}
    />,
  );

const liens = (h: string): string[] => [...h.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
const LIMITES = ["editor", "reader"];

describe.each(ROLES_ADMIN)("barre et fil, rôle %s", (role) => {
  it("aucun lien vers une page refusée, y compris depuis une page refusée", () => {
    for (const chemin of ["/fr/secret/apporteurs/challenges", "/fr/secret/apporteurs"]) {
      nav.chemin = chemin;
      const h = liens(rendu(role));
      if (LIMITES.includes(role)) {
        expect(
          h.filter((l) => l !== "/fr/secret" && !l.startsWith("/fr/secret/apporteurs/challenges")),
        ).toEqual([]);
        expect(h).toContain("/fr/secret/apporteurs/challenges");
      } else {
        expect(h).toContain("/fr/secret/apporteurs");
      }
    }
  });
});

describe("rôle limité", () => {
  it("challenges éteints : ni barre ni fil", () => {
    expect(rendu("reader", false)).toBe("");
  });

  it("aucune pastille sur les entrées qui restent", () => {
    const c = { presentations: 3, pieces: 2, virements: 1, aAppeler: 4, aTraiter: 9 };
    const menu = buildAdminNav("p", {
      apporteursV10: { pilotage: true, retours: true, challenges: true, rubriqueOuverte: false },
    });
    expect(menu.map((i) => badgeApporteurs(i.href, "/fr/p", c)).filter(Boolean)).toEqual([]);
  });
});
