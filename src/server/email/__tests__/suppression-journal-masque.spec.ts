// Audit e-mails n°29 : jamais d'adresse e-mail en clair dans le journal d'un envoi retenu.
import { afterEach, describe, expect, it, vi } from "vitest";

import { signalerRetenue } from "../suppression";

afterEach(() => vi.restoreAllMocks());

describe("signalerRetenue : journal", () => {
  it.each(["rebond_dur", "oppose", "ecarte_effacement", "desabonne_marketing"] as const)(
    "motif %s : l'adresse n'est pas écrite en clair",
    async (motif) => {
      const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
      await signalerRetenue("jean.dupont@exemple.fr", "devis-envoi", {
        retenu: true,
        motif,
      } as never).catch(() => undefined);
      const texte = err.mock.calls.map((c) => c.join(" ")).join("\n");
      expect(texte).toContain("RETENU");
      expect(texte).not.toContain("jean.dupont@exemple.fr");
    },
  );
});
