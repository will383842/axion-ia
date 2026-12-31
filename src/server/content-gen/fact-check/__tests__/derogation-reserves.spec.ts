import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CLE_DEROGATION_RESERVES,
  analyserReserves,
  demanderDerogation,
  derogationReservesValide,
} from "../derogation-reserves";

const NOW = new Date("2026-12-06T10:00:00Z");
const MOTIF =
  "J'ai relu les deux phrases à la main et vérifié les chiffres sur le site de l'URSSAF.";

function sortieAvecReserve(extra: Record<string, unknown> = {}) {
  return {
    title: "Titre",
    bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
    barrieresRelecture: [
      {
        code: "fact-check-claude",
        libelle: "Fact-check par Claude : 0 affirmation(s) contredite(s), 2 non vérifiée(s)",
        detail: {
          contredites: 0,
          non_verifiees: 2,
          constats: [
            { statut: "non-verifiee", affirmation: "Le coût moyen est de 40 % en 2025." },
            { statut: "non-verifiee", affirmation: "Une seconde phrase." },
          ],
        },
      },
    ],
    ...extra,
  };
}
const demande = (sortie: unknown, o: Record<string, unknown> = {}) =>
  demanderDerogation({
    sortie,
    role: "super_admin",
    userId: "u-1",
    email: "will@axion-ia.com",
    motif: MOTIF,
    maintenant: NOW,
    ...o,
  } as never);

describe("analyserReserves", () => {
  it("un detail enregistré par la génération n'ouvre aucune dérogation", () => {
    const s = sortieAvecReserve() as { barrieresRelecture: Array<Record<string, unknown>> };
    s.barrieresRelecture = s.barrieresRelecture.map((b) => ({ ...b, origine: "generation" }));
    expect(analyserReserves(s).etat).toBe("pas_de_reserve");
  });

  it("avec réserve : 0 contredite, ≥ 1 non vérifiée, liste des phrases", () => {
    const r = analyserReserves(sortieAvecReserve());
    expect(r).toMatchObject({ etat: "avec_reserve", nonVerifiees: 2 });
    if (r.etat === "avec_reserve") expect(r.phrases).toHaveLength(2);
  });
  it("une contredite : refus", () => {
    const s = sortieAvecReserve();
    (s.barrieresRelecture[0]!.detail as Record<string, unknown>).contredites = 1;
    expect(analyserReserves(s).etat).toBe("contredite");
  });
  it("un constat « refutee » même si le compteur dit 0 : refus", () => {
    const s = sortieAvecReserve();
    (s.barrieresRelecture[0]!.detail as { constats: unknown[] }).constats.push({
      statut: "refutee",
      affirmation: "x",
    });
    expect(analyserReserves(s).etat).toBe("contredite");
  });
  it("vérification qui n'a pas eu lieu (erreur, absente, passée) : pas une réserve", () => {
    const erreur = sortieAvecReserve();
    erreur.barrieresRelecture[0]!.detail = { erreur: true, affirmations: 3 } as never;
    expect(analyserReserves(erreur).etat).toBe("pas_de_reserve");
    expect(analyserReserves({ title: "x" }).etat).toBe("pas_de_reserve");
    expect(analyserReserves(sortieAvecReserve({ factCheckClaudePasse: true })).etat).toBe(
      "pas_de_reserve",
    );
    expect(analyserReserves(null).etat).toBe("pas_de_reserve");
  });
  it("forme inconnue (vérification en deux phases, compteurs absents) : refus prudent", () => {
    const s = sortieAvecReserve();
    s.barrieresRelecture[0]!.detail = { a_retirer: 2, constats: [] } as never;
    expect(analyserReserves(s).etat).toBe("pas_de_reserve");
  });
});

describe("demanderDerogation", () => {
  it("cas nominal : marqueur explicite, factCheckClaudePasse reste faux", () => {
    const r = demande(sortieAvecReserve());
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("inattendu");
    const m = (r.sortie as Record<string, unknown>)[CLE_DEROGATION_RESERVES] as Record<
      string,
      unknown
    >;
    expect(m).toMatchObject({ par: "u-1", parEmail: "will@axion-ia.com", motif: MOTIF });
    expect(m.le).toBe(NOW.toISOString());
    expect(m.phrases).toHaveLength(2);
    expect((r.sortie as Record<string, unknown>).factCheckClaudePasse).toBeUndefined();
    expect(r.derogation.nonVerifiees).toBe(2);
  });
  it("rôle insuffisant : refus (admin, editor, reader)", () => {
    for (const role of ["admin", "editor", "reader", ""]) {
      const r = demande(sortieAvecReserve(), { role });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("role");
    }
  });
  it("motif absent, vide ou trop court : refus", () => {
    for (const motif of ["", "   ", "ok", "trop court pour être sérieux"]) {
      const r = demande(sortieAvecReserve(), { motif });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("motif");
    }
  });
  it("affirmation contredite : refus", () => {
    const s = sortieAvecReserve();
    (s.barrieresRelecture[0]!.detail as Record<string, unknown>).contredites = 2;
    const r = demande(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("contredite");
  });
  it("vérification absente ou en erreur : refus", () => {
    for (const s of [{ title: "x" }, null]) {
      const r = demande(s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("pas_de_reserve");
    }
  });
  it("preuve déjà réussie : rien à déroger", () => {
    const r = demande(sortieAvecReserve({ factCheckClaudePasse: true }));
    expect(r.ok).toBe(false);
  });
});

describe("réserves changées / vérification en cours (relecture c6)", () => {
  it("vérification en cours (début sans fin) : pas une réserve", () => {
    const s = sortieAvecReserve({ verificationDepot: { debutLe: "2026-12-06T09:00:00Z" } });
    expect(analyserReserves(s).etat).toBe("pas_de_reserve");
  });
  it("empreinte des réserves vues différente : refus", () => {
    const r = demande(sortieAvecReserve(), { empreinteReservesVue: "0".repeat(64) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("reserves_changees");
    const a = analyserReserves(sortieAvecReserve());
    if (a.etat !== "avec_reserve") throw new Error("inattendu");
    expect(demande(sortieAvecReserve(), { empreinteReservesVue: a.empreinteReserves }).ok).toBe(
      true,
    );
  });
  it("nouvelle vérification après l'approbation (autres réserves) : marqueur ignoré", () => {
    const r = demande(sortieAvecReserve());
    if (!r.ok) throw new Error("inattendu");
    const s = r.sortie as ReturnType<typeof sortieAvecReserve>;
    (s.barrieresRelecture[0]!.detail as Record<string, unknown>).non_verifiees = 6;
    expect(derogationReservesValide(s, "u-1")).toBeNull();
  });
});

describe("derogationReservesValide (relue par le point final)", () => {
  const fait = () => {
    const r = demande(sortieAvecReserve());
    if (!r.ok) throw new Error("inattendu");
    return r.sortie as Record<string, unknown>;
  };
  it("valide pour la même personne et le même texte", () => {
    expect(derogationReservesValide(fait(), "u-1")?.par).toBe("u-1");
  });
  it("autre approbateur : ignorée", () => {
    expect(derogationReservesValide(fait(), "u-2")).toBeNull();
    expect(derogationReservesValide(fait(), "")).toBeNull();
    expect(derogationReservesValide(fait(), null)).toBeNull();
  });
  it("texte modifié depuis : ignorée", () => {
    const s = { ...fait(), bodyHtml: "<p>Texte réécrit.</p>" };
    expect(derogationReservesValide(s, "u-1")).toBeNull();
  });
  it("marqueur forgé (motif court, sans empreinte, contredite apparue) : ignoré", () => {
    const s = fait();
    expect(
      derogationReservesValide(
        { ...s, [CLE_DEROGATION_RESERVES]: { par: "u-1", motif: "ok", le: NOW.toISOString() } },
        "u-1",
      ),
    ).toBeNull();
    const c = fait();
    (
      (c.barrieresRelecture as Array<{ detail: Record<string, unknown> }>)[0]!
        .detail as never as Record<string, unknown>
    ).contredites = 1;
    expect(derogationReservesValide(c, "u-1")).toBeNull();
    expect(derogationReservesValide({ title: "x" }, "u-1")).toBeNull();
  });
});

describe("mention IA", () => {
  it("le marqueur n'ajoute aucune clé qui masque la mention ; les gabarits la rendent sans condition", () => {
    const r = demande(sortieAvecReserve());
    if (!r.ok) throw new Error("inattendu");
    expect(Object.keys(r.sortie as object).filter((k) => /ia|disclaim|mention/i.test(k))).toEqual(
      [],
    );
    const guide = readFileSync("src/app/[locale]/guides/[slug]/_v2027/Corps.tsx", "utf8");
    expect(guide).toContain("<strong>Rédaction.</strong> {MENTION_GUIDE_2027}");
    const breve = readFileSync("src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx", "utf8");
    expect(breve).toContain("<strong>Rédaction.</strong> {MENTION_IA_2027}");
    for (const src of [guide, breve]) expect(src).not.toMatch(/derogation/i);
  });
});

describe("retirerDerogation", () => {
  it("retire la marque posée par la même personne au même instant, rien d'autre", async () => {
    const { retirerDerogation } = await import("../derogation-reserves");
    const sortie = {
      title: "T",
      derogationReserves: { par: "u-1", le: "2026-12-16T00:00:00.000Z" },
    };
    expect(retirerDerogation(sortie, { par: "u-1", le: "2026-12-16T00:00:00.000Z" })).toEqual({
      title: "T",
    });
    expect(retirerDerogation(sortie, { par: "u-2", le: "2026-12-16T00:00:00.000Z" })).toBeNull();
    expect(retirerDerogation(sortie, { par: "u-1", le: "autre" })).toBeNull();
    expect(retirerDerogation({ title: "T" }, { par: "u-1", le: "x" })).toBeNull();
    expect(sortie.derogationReserves).toBeDefined();
  });
});
