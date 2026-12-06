// CON-3 — encadré « État des fonctions des pages des collaborateurs » (lecture seule).
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DEPUIS = new Date("2026-12-07T10:30:00.000Z");
const lire = vi.hoisted(() => vi.fn());
const findMany = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    adminUser: { findMany },
    teamMember: { findMany: async () => [], count: async () => 0 },
    teamQuestionnaireInvite: { findMany: async () => [] },
  },
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true }),
}));
vi.mock("@/components/admin/collaborateurs/InvitationsQuestionnaire", () => ({
  InvitationsQuestionnaire: () => null,
}));
vi.mock("@/components/admin/collaborateurs/ReglagePagesExemple", () => ({
  ReglagePagesExemple: () => null,
}));
vi.mock("@/components/admin/collaborateurs/PointCarteSwitch", () => ({
  PointCarteSwitch: () => null,
}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => {
  const m = await orig<typeof import("@/server/equipe/interrupteurs")>();
  return { ...m, lireInterrupteursEquipe: lire };
});

import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import { ETEINT } from "@/server/equipe/interrupteurs";
import CollaborateursPage from "../page";

async function rendre() {
  const ui = await CollaborateursPage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
    searchParams: Promise.resolve({}),
  });
  // Composants serveur asynchrones : rendu serveur réel, puis lecture du HTML.
  const flux = await renderToReadableStream(ui);
  await flux.allReady;
  const html = await new Response(flux).text();
  const container = document.createElement("div");
  container.innerHTML = html;
  const encadre = container.querySelector('[data-encadre="etat-fonctions"]');
  return { container, encadre };
}

describe("Console › Collaborateurs : état des fonctions", () => {
  beforeEach(() => {
    lire.mockReset();
    findMany.mockReset();
    findMany.mockResolvedValue([{ id: "a1", email: "pilote@exemple.test" }]);
    const etats: Record<string, unknown> = {};
    for (const c of Object.values(CLES_EQUIPE)) etats[c] = ETEINT;
    etats[CLES_EQUIPE.rappels] = {
      actif: true,
      depuis: DEPUIS,
      modifieLe: DEPUIS,
      modifiePar: "a1",
    };
    lire.mockResolvedValue(etats);
  });

  it("liste toutes les clés dans l'ordre, avec « Allumé depuis… par… » ou « Éteint »", async () => {
    const { encadre } = await rendre();
    expect(encadre).not.toBeNull();
    const cles = [...encadre!.querySelectorAll("li[data-cle]")].map((li) =>
      li.getAttribute("data-cle"),
    );
    expect(cles).toEqual(Object.values(CLES_EQUIPE));
    const texte = encadre!.textContent ?? "";
    expect(texte).toMatch(/Allumé depuis le 07\/12\/2026 à 11:30, par pilote@exemple\.test/);
    expect(texte).toContain("Éteint");
  });

  it("est un <details> titré, avec la phrase d'en-tête mot pour mot", async () => {
    const { encadre } = await rendre();
    expect(encadre!.tagName).toBe("DETAILS");
    expect(encadre!.querySelector("summary")!.textContent).toBe(
      "État des fonctions des pages des collaborateurs",
    );
    expect(encadre!.textContent).toContain(
      "Ces fonctions s'allument et s'éteignent sur votre demande à Claude. Rien ne se change depuis cet écran.",
    );
  });

  it("est en lecture seule : ni <form, ni <button, ni « ALLUMER », ni lien", async () => {
    const { encadre } = await rendre();
    const html = encadre!.outerHTML;
    expect(html).not.toMatch(/<form|<button|<a[ >]/i);
    expect(html).not.toContain("ALLUMER");
  });

  it("ne fait qu'une lecture groupée des interrupteurs et une requête d'adresses", async () => {
    await rendre();
    expect(lire).toHaveBeenCalledTimes(1);
    expect(lire).toHaveBeenCalledWith(Object.values(CLES_EQUIPE));
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});
