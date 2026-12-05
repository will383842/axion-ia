import { afterEach, describe, expect, it } from "vitest";
import { brancherEnvoiAvis, debrancherEnvoiAvis, envoiAvis } from "../envoi-avis";

afterEach(() => debrancherEnvoiAvis());

describe("interface d'envoi des e-mails d'avis (frontière avec le lot L8)", () => {
  it("par défaut : n'envoie rien, répond non_branche", async () => {
    expect(
      await envoiAvis().demanderAvis({
        invitationId: "i",
        publicCible: "client",
        gabarit: "avis-demande-client",
        etape: "demande",
        destinataire: "a@b.fr",
        prenom: null,
        lien: "https://x/y",
        offre: null,
        role: null,
        jobId: "avis-invit-i",
      }),
    ).toBe("non_branche");
    expect(
      await envoiAvis().refusAvis({
        avisId: "a",
        publicCible: "client",
        destinataire: "a@b.fr",
        prenom: null,
        motif: "hors_sujet",
        motifLibelle: "x",
        lienRedepot: null,
        jobId: "avis-refuse-a-hors_sujet",
      }),
    ).toBe("non_branche");
  });

  it("brancher remplace, débrancher rétablit le défaut", async () => {
    const port = {
      demanderAvis: async () => "mis_en_file" as const,
      refusAvis: async () => "retenu" as const,
    };
    brancherEnvoiAvis(port);
    expect(envoiAvis()).toBe(port);
    debrancherEnvoiAvis();
    expect(envoiAvis()).not.toBe(port);
  });
});
