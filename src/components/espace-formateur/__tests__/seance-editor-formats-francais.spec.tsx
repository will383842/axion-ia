// @vitest-environment jsdom
/** Suivi d'un accompagnement : dates et nombres au format français (recette du 24/12/2026, D11 et D18). */
import type { ComponentProps } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/formateur/coaching.actions", () => ({}));

import { EmargementDemandeContresignature } from "../EmargementDemandeContresignature";
import { SeanceEditor } from "../SeanceEditor";

afterEach(cleanup);

it("date en toutes lettres, virgule décimale, « Comptes rendus » sans trait d'union", () => {
  const session = {
    id: "s1",
    statut: "planifiee",
    cartographie: null,
    optimisations: [
      {
        id: "o1",
        type: "automatisation",
        titre: "Relances",
        gainTempsMinParOcc: 10,
        occurrencesSemaine: 5,
      },
    ],
    plan: null,
    comptesRendus: [{ id: "c1", dateSeance: "2026-12-21", dureeMinutes: 90, planRemis: true }],
    journaux: [{ id: "j1", periode: "Semaine 1", gainTempsCumuleHSem: 1.5 }],
  } as unknown as ComponentProps<typeof SeanceEditor>["session"];
  const texte = render(<SeanceEditor session={session} />).container.textContent ?? "";

  expect(texte).toContain("21 décembre 2026");
  expect(texte).not.toContain("2026-12-21");
  expect(texte).toContain("≈ 0,8 h/sem");
  expect(texte).toContain("1,5 h/sem");
  expect(texte).toContain("Comptes rendus");
  expect(texte).not.toMatch(/comptes?-rendu/i);
});

it("contresignature demandée : l'accord suit le nombre de demi-journées", () => {
  const dj = (demiJournee: "matin" | "apres_midi") => ({
    date: "2026-12-23",
    demiJournee,
    formateurId: "f1",
  });
  const texte = (l: ReturnType<typeof dj>[]) =>
    render(<EmargementDemandeContresignature demiJournees={l} />).container.textContent;
  expect(texte([dj("matin")])).toContain("que vous l'avez animée,");
  expect(texte([dj("matin"), dj("apres_midi")])).toContain("que vous les avez animées,");
});
