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
  signalerMemeSiren,
} from "../presentations";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const IDS = { apporteurId: "app-1", presentationId: "pres-1" };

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

  it("même SIREN (autre SIRET) : un signal, sans donnée personnelle", async () => {
    await signalerMemeSiren({ siren: "111111111" }, "111111111", IDS);
    expect(signaler).toHaveBeenCalledTimes(1);
    const [contexte, err] = signaler.mock.calls[0] as [string, Error];
    const texte = `${contexte} ${err.message}`;
    expect(texte).toContain("meme-siren");
    expect(texte).not.toContain("111111111");
  });

  it("SIREN absent d'un côté : aucun signal", async () => {
    await signalerMemeSiren({ siren: null }, "111111111", IDS);
    expect(signaler).not.toHaveBeenCalled();
  });

  it("panne du signal : ne lève jamais", async () => {
    signaler.mockImplementationOnce(() => {
      throw new Error("panne");
    });
    const fin = await signalerMemeSiren({ siren: "111111111" }, "111111111", IDS);
    expect(fin).toBeUndefined();
    expect(signaler).toHaveBeenCalledTimes(1);
  });
});
