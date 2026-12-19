import { beforeEach, describe, expect, it, vi } from "vitest";

const signaler = vi.hoisted(() => vi.fn());
vi.mock("../signaler", () => ({ signalerErreurReseau: signaler }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string) => v,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  estCoordonneeDeLApporteur,
  MESSAGE_COORDONNEES_APPORTEUR,
  estEntrepriseDeLApporteur,
} from "../presentations";
import { hashEmailForLookup } from "@/lib/security/email-hash";

describe("cohérence des demandes", () => {
  beforeEach(() => signaler.mockReset());

  it("refus par e-mail : majuscules et espaces ignorés", () => {
    const h = hashEmailForLookup("jean@exemple.fr");
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "  JEAN@Exemple.FR ", personneTelephone: null },
        { emailHash: h, telephone: null },
      ),
    ).toBe(true);
  });

  it("refus par téléphone : 06 et +33", () => {
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "autre@exemple.fr", personneTelephone: "+33612345678" },
        { emailHash: null, telephone: "0612345678" },
      ),
    ).toBe(true);
  });

  it("aucun refus sans coordonnée commune ni valeur vide égale", () => {
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "autre@exemple.fr", personneTelephone: null },
        { emailHash: null, telephone: null },
      ),
    ).toBe(false);
  });

  it("le message du refus est inchangé", () => {
    expect(MESSAGE_COORDONNEES_APPORTEUR).toBe(
      "Indiquez les coordonnées de la personne de l'entreprise.",
    );
  });

  it("même SIREN, SIRET d'un autre établissement : refus, trace par code seulement", () => {
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(true);
    expect(signaler).toHaveBeenCalledTimes(1);
    const [contexte, err] = signaler.mock.calls[0] as [string, Error];
    const texte = `${contexte} ${err.message}`;
    expect(texte).toContain("meme-siren");
    expect(texte).not.toMatch(/\d{9}/);
  });

  it("apporteur sans SIREN : jamais bloqué", () => {
    expect(estEntrepriseDeLApporteur({ siren: null }, "11111111100022")).toBe(false);
    expect(estEntrepriseDeLApporteur({ siren: "" }, "11111111100022")).toBe(false);
    expect(estEntrepriseDeLApporteur({ siren: "1234" }, "11111111100022")).toBe(false);
    expect(signaler).not.toHaveBeenCalled();
  });

  it("autre SIREN : jamais bloqué", () => {
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "22222222200033")).toBe(false);
    expect(signaler).not.toHaveBeenCalled();
  });

  it("panne de la trace : ne lève jamais", () => {
    signaler.mockImplementationOnce(() => {
      throw new Error("panne");
    });
    expect(() => estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).not.toThrow();
  });
});
