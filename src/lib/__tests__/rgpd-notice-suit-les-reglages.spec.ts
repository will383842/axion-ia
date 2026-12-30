// P1 : la notice de l'export nomme les tables dès que leur réglage est allumé.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { noticeExclusionsDossier } from "../rgpd-dossier-client";

const cite = (modele: string) =>
  noticeExclusionsDossier().some((n) => n.startsWith(`dossier client — ${modele} (`));

afterEach(() => vi.unstubAllEnvs());

describe("notice de l'export et réglages", () => {
  it("éteints : hors notice", () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "false");
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "false");
    for (const m of ["PresentationComplement", "ApporteurListe", "ApporteurTransmission"])
      expect(cite(m), m).toBe(false);
  });
  it("complément allumé : annoncé", () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "true");
    expect(cite("PresentationComplement")).toBe(true);
    expect(cite("ApporteurListe")).toBe(false);
  });
  it("carnet allumé : ses trois tables annoncées", () => {
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
    for (const m of ["ApporteurListe", "ApporteurListeInterlocuteur", "ApporteurTransmission"])
      expect(cite(m), m).toBe(true);
  });
});
