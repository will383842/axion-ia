/**
 * `formatDate` et `formatDateFr` impriment le jour de PARIS, pas celui du
 * fuseau du serveur : autour de minuit, un serveur en UTC donnait la veille.
 * Une date seule enregistrée à minuit UTC garde son jour (Paris est en avance
 * sur UTC, jamais en retard).
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({ getOrganismeIdentite: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({ generateDocument: vi.fn() }));

import { formatDate, formatDateFr } from "./producteurs";

const CAS = [
  // hiver (UTC+1)
  ["2026-01-15T22:30:00Z", "15/01/2026"],
  ["2026-01-15T23:30:00Z", "16/01/2026"],
  ["2026-01-16T00:30:00Z", "16/01/2026"],
  // été (UTC+2)
  ["2026-07-15T21:30:00Z", "15/07/2026"],
  ["2026-07-15T22:30:00Z", "16/07/2026"],
  ["2026-07-15T23:30:00Z", "16/07/2026"],
  ["2026-07-16T00:30:00Z", "16/07/2026"],
  // date seule à minuit UTC : le jour ne change pas
  ["2026-01-16T00:00:00Z", "16/01/2026"],
  ["2026-07-16T00:00:00Z", "16/07/2026"],
] as const;

describe("formatDate / formatDateFr — jour de Paris", () => {
  it.each(CAS)("%s → %s", (iso, attendu) => {
    expect(formatDate(new Date(iso))).toBe(attendu);
    expect(formatDateFr(new Date(iso))).toBe(attendu);
  });
});
