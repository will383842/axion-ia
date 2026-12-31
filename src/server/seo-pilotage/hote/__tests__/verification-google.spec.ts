import { describe, expect, it } from "vitest";

import { lireVerificationGoogle, verificationGoogle } from "../verification-google";

const T0 = new Date("2026-12-16T10:00:00Z");
const releve = (propriete: object, leJour = "2026-12-16") => ({ leJour, propriete });

describe("site réclamé chez Google", () => {
  it("aucune preuve : pas de feu vert, et « non lu » plutôt qu'« à configurer »", async () => {
    for (const v of [
      null,
      releve({ etat: "indisponible" }),
      releve({ etat: "ok" }, "2026-11-01"),
    ]) {
      expect(verificationGoogle(v, T0)).toMatchObject({ ok: false, nonLu: true });
    }
    const casse = { contentGenConfig: { findUnique: () => Promise.reject(new Error("x")) } };
    expect(await lireVerificationGoogle(casse as never, T0)).toMatchObject({ nonLu: true });
  });

  it("droit lu par l'API : en règle, même sans balise", () => {
    const v = releve({ etat: "ok", permissionLevel: "siteOwner" });
    expect(verificationGoogle(v, T0)).toMatchObject({ ok: true, nonLu: false });
  });

  it("droit lu comme absent : signalé", () => {
    const v = releve({ etat: "ecart", motif: "propriete_absente" });
    expect(verificationGoogle(v, T0)).toMatchObject({ ok: false, nonLu: false });
  });
});
