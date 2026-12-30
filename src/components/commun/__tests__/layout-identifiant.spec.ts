/**
 * Y22 · M1 — un identifiant mal formé donne « introuvable », sur TOUTES les fiches.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);
vi.mock("next/navigation", () => ({ notFound }));

import LayoutIdentifiant from "../LayoutIdentifiant";

const UUID = "23d39b0c-5aa8-489f-9f04-d72f11020457";

describe("LayoutIdentifiant", () => {
  beforeEach(() => {
    // Bloc obligatoire : une valeur rendue par `beforeEach` serait rappelée comme nettoyage.
    notFound.mockClear();
  });

  it.each([{ id: "xxx" }, { id: UUID, projetId: "1" }, { rencontreId: `${UUID}x` }])(
    "%o : introuvable",
    async (params) => {
      await expect(
        LayoutIdentifiant({ children: null, params: Promise.resolve(params) }),
      ).rejects.toThrow("NEXT_NOT_FOUND");
    },
  );

  // Un UUID sans version RFC reste accepté : la base le prend, la fiche doit répondre.
  it.each([{ id: UUID }, { id: "00000000-0000-0000-0000-000000000001" }, {}])(
    "%o : la page s'affiche",
    async (params) => {
      await LayoutIdentifiant({ children: null, params: Promise.resolve(params) });
      expect(notFound).not.toHaveBeenCalled();
    },
  );
});

const CONSOLE = "src/app/[locale]/(admin)/[adminPrefix]";
const FORMATEUR = "src/app/[locale]/espace-formateur";

/** Fiches dont l'identifiant part vers une colonne UUID sans contrôle dans la page. */
const FICHES = [
  ...[
    "avis/[id]",
    "avis/collaborateurs/[id]",
    "blog/[id]",
    "case-studies/[id]",
    "categories/[id]",
    "chatbot/conversations/[id]",
    "coaching/seances/[id]",
    "collaborateurs/demandes/[id]",
    "connaissances/[id]",
    "contacts/candidatures/[id]",
    "contacts/commercial/[id]",
    "contacts/messages/[id]",
    "content-gen/publications/[id]",
    "faq/[id]",
    "garanties-journee-ia/[id]",
    "help/[id]",
    "image-bank/library/[id]",
    "offres-emploi/[id]",
    "podcast/[id]",
    "presse/communiques/[id]",
    "presse/couverture/[id]",
    "presse/kit-media/[id]",
    "qr-codes/[id]",
    "qualiopi/clients/[id]",
    "qualiopi/clients/[id]/projets/[projetId]",
    "qualiopi/facturation/[id]",
    "qualiopi/sessions/[id]",
    "rendez-vous/rencontres/[rencontreId]",
    "users/[id]",
  ].map((f) => `${CONSOLE}/${f}`),
  `${FORMATEUR}/sessions/[id]`,
  `${FORMATEUR}/seances/[id]`,
];

describe("le contrôle est posé sur chaque fiche", () => {
  it.each(FICHES)("%s", (dossier) => {
    const layout = join(process.cwd(), dossier, "layout.tsx");
    expect(existsSync(layout), `${dossier} sans layout.tsx`).toBe(true);
    expect(readFileSync(layout, "utf-8")).toMatch(/LayoutIdentifiant|aFormeUuid/);
  });
});
