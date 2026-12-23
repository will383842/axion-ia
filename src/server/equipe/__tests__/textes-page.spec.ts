/**
 * @vitest-environment node
 */
// CON-1a : `pageModifieeSurLeFond`, par question (pas globalement).
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ toutes: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireToutesVersions: m.toutes }));

import { pageModifieeSurLeFond } from "../textes-page";

const t = (version: string, minutes: number, extra: Record<string, unknown> = {}) => ({
  id: `${version}-${minutes}`,
  version,
  statut: "en_vigueur",
  texte: "x",
  auteur: "a",
  changeLeFond: false,
  creeLe: new Date(Date.UTC(2026, 11, 5, 10, minutes)),
  ...extra,
});
// `lireToutesVersions` rend du plus récent au plus ancien, par question.

beforeEach(() => vi.clearAllMocks());

describe("pageModifieeSurLeFond", () => {
  it("vrai : will (changeLeFond) sur A, puis personne sur B", async () => {
    m.toutes.mockResolvedValue({
      A: [t("will", 5, { changeLeFond: true }), t("origine", 1)],
      B: [t("personne", 8), t("origine", 1)],
    });
    expect(await pageModifieeSurLeFond("m")).toBe(true);
  });

  it("faux : will sur A, puis personne sur A (la personne a repris la main)", async () => {
    m.toutes.mockResolvedValue({
      A: [t("personne", 9), t("will", 5, { changeLeFond: true }), t("origine", 1)],
    });
    expect(await pageModifieeSurLeFond("m")).toBe(false);
  });

  it("faux : will sans changeLeFond (correction de forme)", async () => {
    m.toutes.mockResolvedValue({ A: [t("will", 5), t("origine", 1)] });
    expect(await pageModifieeSurLeFond("m")).toBe(false);
  });

  it("faux : will changeLeFond écarté ou en proposition", async () => {
    m.toutes.mockResolvedValue({
      A: [t("will", 5, { changeLeFond: true, statut: "ecartee" }), t("origine", 1)],
    });
    expect(await pageModifieeSurLeFond("m")).toBe(false);
  });

  it("vrai : will changeLeFond sur une question sans ligne origine ni personne", async () => {
    m.toutes.mockResolvedValue({ A: [t("will", 5, { changeLeFond: true })] });
    expect(await pageModifieeSurLeFond("m")).toBe(true);
  });

  it("faux : aucune ligne", async () => {
    m.toutes.mockResolvedValue({});
    expect(await pageModifieeSurLeFond("m")).toBe(false);
  });
});
