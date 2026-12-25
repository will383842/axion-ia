// @vitest-environment jsdom
/**
 * E-mail écrit à la main, lot 5 : l'historique de la fiche. Aucune adresse lue ni montrée, les
 * e-mails d'un contact arrivé par fusion y sont, « Réessayer » réservé à l'auteur d'un échec simple.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { emailManuel: { findMany } } }));
vi.mock("@/features/email-manuel/actions", () => ({ rejouerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { HistoriqueEmailsManuels } from "../HistoriqueEmailsManuels";

const ligne = (v: Record<string, unknown>) => ({
  id: "e1",
  objet: "Devis",
  statut: "echec",
  destinataireNom: "Camille Test",
  ecritParId: "u1",
  ecritParNom: "Administrateur",
  creeLe: new Date("2026-12-20T10:00:00Z"),
  envoyeLe: null,
  motif: "refus du relais pour camille@exemple.example",
  ...v,
});

afterEach(cleanup);

describe("historique des e-mails écrits", () => {
  it("lit par fiche OU par contact de la fiche, sans brouillon ni adresse", async () => {
    findMany.mockResolvedValue([]);
    render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" }));
    const q = findMany.mock.calls[0]![0];
    expect(q.where).toEqual({
      OR: [{ clientId: "f1" }, { contact: { clientId: "f1" } }],
      statut: { not: "brouillon" },
    });
    expect(Object.keys(q.select).filter((k) => /chiffre|hash|corps/i.test(k))).toEqual([]);
    expect(screen.getByText(/Aucun e-mail écrit depuis la console/)).toBeTruthy();
  });

  it("une adresse citée dans un nom, un motif ou un auteur est masquée", async () => {
    findMany.mockResolvedValue([
      ligne({
        destinataireNom: "camille@exemple.example",
        ecritParNom: "admin@exemple.example",
      }),
    ]);
    const { container } = render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" }));
    expect(container.textContent).not.toContain("@");
    expect(container.textContent).toContain("(adresse masquée)");
  });

  it.each([
    ["échec de l'auteur", {}, "u1", 1],
    ["échec d'un autre", {}, "u2", 0],
    ["envoyé", { statut: "envoye", motif: null }, "u1", 0],
    ["issue inconnue", { motif: "[issue-inconnue] coupure" }, "u1", 0],
  ])("%s : bouton « Réessayer » = %4$s", async (_nom, champs, acteurId, attendu) => {
    findMany.mockResolvedValue([ligne(champs)]);
    render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId }));
    expect(screen.queryAllByRole("button", { name: /Réessayer/ })).toHaveLength(attendu);
    if ("motif" in champs && String(champs.motif).startsWith("[issue")) {
      expect(screen.getByText(/ZeptoMail/)).toBeTruthy();
    }
  });
});
