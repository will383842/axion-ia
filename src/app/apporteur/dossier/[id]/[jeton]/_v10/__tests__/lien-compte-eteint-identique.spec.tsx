// 2-H5b : la page des liens de l'e-mail de changement de compte, interrupteur V10 éteint. Références
// figées à partir de la page de `main` avant ce lot. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lien: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireLienCompte: async () => h.lien,
}));
vi.mock("@/app/apporteur/dossier/compte/[demande]/[signature]/actions", () => ({
  confirmerLienAction: vi.fn(),
  bloquerLienAction: vi.fn(),
}));

import { default as Page } from "@/app/apporteur/dossier/compte/[demande]/[signature]/page";

import { exigerCompares, figer, poserDecor } from "./figer";

const CAS = [
  ["lien-compte-mort", null],
  ["lien-compte-confirmer", { action: "confirmer", fin4: "4821" }],
  ["lien-compte-bloquer", { action: "bloquer" }],
] as const;

beforeEach(poserDecor);
exigerCompares(
  afterAll,
  CAS.map(([nom]) => nom),
);

describe("lien de l'e-mail, V10 éteint", () => {
  it.each(CAS)("%s", async (nom, lien) => {
    h.lien = lien;
    figer(
      nom,
      renderToStaticMarkup(
        await Page({ params: Promise.resolve({ demande: "d", signature: "s" }) }),
      ),
    );
  });
});
