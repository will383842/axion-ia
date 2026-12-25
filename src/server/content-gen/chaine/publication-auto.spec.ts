/**
 * C16 — publication automatique par type (§ 5). Décisions pures, interrupteurs éteints par
 * défaut, bascule automatique vers la relecture.
 *
 * Le test vit à côté du module (zone content-gen dédiée) : la garde d'isolation interdit le
 * marqueur `content-gen` hors de `src/server/content-gen/**`.
 */

import { describe, expect, it, vi } from "vitest";
import {
  borneBasseWilson,
  CLE_PUBLICATION_AUTO,
  evaluerPublicationAuto,
  interrupteurTypeActif,
  lireConfigPublicationAuto,
  lireInterrupteursPublicationAuto,
  MIN_RELUS_BASCULE,
  routerPublicationAuto,
  verifierBasculeRelecture,
  type EntreePublicationAuto,
} from "./publication-auto";

/** Base qui réunit TOUTES les conditions du § 5 : 50 contenus, 50 accords, un abandon relu. */
const BASE: EntreePublicationAuto = {
  // C44 lot 2 (R7) : le blog n'a plus ce verrou ; ces tests visent un type qui le garde (réseaux, e-mails).
  type: "linkedin_post",
  relusHumains: 50,
  accords: 50,
  abandonsRelus: 1,
  activeParWill: true,
  indicateursPorteVerts: true,
  sujetSensible: false,
  tirage: 0.5,
};

describe("borne basse de Wilson à 95 %", () => {
  it("50 sur 50 passe le seuil de 85 %", () => {
    expect(borneBasseWilson(50, 50)).toBeGreaterThanOrEqual(0.85);
    expect(evaluerPublicationAuto(BASE).auto).toBe(true);
  });

  it("46 sur 50 ne le passe pas (92 % bruts, 81 % en borne basse)", () => {
    const borne = borneBasseWilson(46, 50);
    expect(borne).toBeLessThan(0.85);
    expect(borne).toBeCloseTo(0.8116, 3);
    expect(evaluerPublicationAuto({ ...BASE, accords: 46 }).auto).toBe(false);
  });

  it("0 sur 0 vaut 0 et n'autorise rien", () => {
    expect(borneBasseWilson(0, 0)).toBe(0);
    const r = evaluerPublicationAuto({ ...BASE, relusHumains: 0, accords: 0 });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("moins de 50");
  });

  it("une valeur incohérente (accords > relus ou négatifs) donne 0, jamais un accord parfait", () => {
    expect(borneBasseWilson(60, 50)).toBe(0);
    expect(borneBasseWilson(-1, 50)).toBe(0);
  });
});

describe("evaluerPublicationAuto : chaque condition est requise", () => {
  it("la base réunit les conditions : automatique, aucune raison", () => {
    expect(evaluerPublicationAuto(BASE)).toEqual({ auto: true, raisons: [] });
  });

  it("(a) moins de 50 contenus relus", () => {
    const r = evaluerPublicationAuto({ ...BASE, relusHumains: 49, accords: 49 });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("moins de 50");
  });

  it("(b) accord humain sous la borne de Wilson", () => {
    const r = evaluerPublicationAuto({ ...BASE, accords: 46 });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("Wilson");
  });

  it("(c) aucun abandon relu", () => {
    const r = evaluerPublicationAuto({ ...BASE, abandonsRelus: 0 });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("abandon");
  });

  it("(d) interrupteur non allumé par Will", () => {
    const r = evaluerPublicationAuto({ ...BASE, activeParWill: false });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("interrupteur");
  });

  it("(e) indicateurs de la porte non verts", () => {
    const r = evaluerPublicationAuto({ ...BASE, indicateursPorteVerts: false });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("indicateurs");
  });

  it("accumule les raisons quand plusieurs conditions manquent", () => {
    const r = evaluerPublicationAuto({
      ...BASE,
      relusHumains: 0,
      accords: 0,
      abandonsRelus: 0,
      activeParWill: false,
      indicateursPorteVerts: false,
    });
    expect(r.auto).toBe(false);
    expect(r.raisons).toHaveLength(5);
  });
});

describe("garde-fous même à l'automatique", () => {
  it("un sujet réglementation ou financement reste relu par un humain", () => {
    const r = evaluerPublicationAuto({ ...BASE, sujetSensible: true });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("sensible");
  });

  it("un contenu tiré au sort dans l'échantillon reste relu", () => {
    const r = evaluerPublicationAuto({ ...BASE, tirage: 0.05 });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("échantillon");
  });

  it("à 0,1 exactement, le contenu n'est pas dans l'échantillon", () => {
    expect(evaluerPublicationAuto({ ...BASE, tirage: 0.1 }).auto).toBe(true);
  });

  it("un tirage invalide (NaN) part en relecture humaine", () => {
    const r = evaluerPublicationAuto({ ...BASE, tirage: Number.NaN });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("échantillon");
  });
});

describe("interrupteur par type, éteint par défaut", () => {
  it("aucun réglage = aucun type allumé", () => {
    expect(lireConfigPublicationAuto(null)).toEqual({});
    expect(interrupteurTypeActif(null, "blog_article")).toBe(false);
    expect(interrupteurTypeActif({}, "blog_article")).toBe(false);
  });

  it("un type absent du réglage est éteint", () => {
    const config = { blog_article: { actif: true } };
    expect(interrupteurTypeActif(config, "blog_article")).toBe(true);
    expect(interrupteurTypeActif(config, "blog_from_rss")).toBe(false);
  });

  it("une forme illisible retombe sur « relecture »", () => {
    expect(interrupteurTypeActif("x", "blog_article")).toBe(false);
    expect(interrupteurTypeActif({ blog_article: true }, "blog_article")).toBe(false);
    expect(interrupteurTypeActif({ blog_article: { actif: "oui" } }, "blog_article")).toBe(false);
  });

  it("la lecture depuis la table de réglages est fail-safe", async () => {
    expect(await lireInterrupteursPublicationAuto(async () => null)).toEqual({});
    expect(
      await lireInterrupteursPublicationAuto(async () => ({
        blog_article: { actif: true, motif: "cohorte verte", depuis: "2026-11-29" },
      })),
    ).toEqual({
      blog_article: { actif: true, motif: "cohorte verte", depuis: "2026-11-29" },
    });
    const enPanne = vi.fn(async () => {
      throw new Error("base indisponible");
    });
    expect(await lireInterrupteursPublicationAuto(enPanne)).toEqual({});
    expect(enPanne).toHaveBeenCalledWith(CLE_PUBLICATION_AUTO);
  });
});

describe("routerPublicationAuto", () => {
  it("interrupteur éteint : tout va en relecture, comme aujourd'hui", () => {
    const r = routerPublicationAuto({ ...BASE, config: {} });
    expect(r.destination).toBe("relecture_humaine");
    expect(r.raisons.join(" ")).toContain("interrupteur");
  });

  it("interrupteur du type allumé et conditions réunies : automatique", () => {
    const r = routerPublicationAuto({
      ...BASE,
      config: { linkedin_post: { actif: true } },
    });
    expect(r.destination).toBe("automatique");
    expect(r.raisons).toEqual([]);
  });

  it("l'interrupteur d'un autre type n'allume pas celui-ci", () => {
    const r = routerPublicationAuto({
      ...BASE,
      config: { blog_from_rss: { actif: true } },
    });
    expect(r.destination).toBe("relecture_humaine");
  });

  it("même allumé, un sujet sensible ou l'échantillon repart en relecture", () => {
    const config = { blog_article: { actif: true } };
    expect(routerPublicationAuto({ ...BASE, config, sujetSensible: true }).destination).toBe(
      "relecture_humaine",
    );
    expect(routerPublicationAuto({ ...BASE, config, tirage: 0 }).destination).toBe(
      "relecture_humaine",
    );
  });
});

describe("verifierBasculeRelecture", () => {
  function io(actif: boolean) {
    return {
      lireInterrupteur: vi.fn(async () => actif),
      enregistrerRelecture: vi.fn(async () => undefined),
    };
  }

  it("accord sous 80 % sur 20 contenus : le type repasse en relecture", async () => {
    const d = io(true);
    const r = await verifierBasculeRelecture(
      { type: "blog_article", accords: 15, relusHumains: MIN_RELUS_BASCULE },
      d,
    );
    expect(r.bascule).toBe(true);
    expect(r.raison).toContain("retour en relecture");
    expect(d.enregistrerRelecture).toHaveBeenCalledWith("blog_article", r.raison);
  });

  it("accord à 80 % pile : pas de bascule", async () => {
    const d = io(true);
    const r = await verifierBasculeRelecture(
      { type: "blog_article", accords: 16, relusHumains: 20 },
      d,
    );
    expect(r).toEqual({ bascule: false, raison: null });
    expect(d.enregistrerRelecture).not.toHaveBeenCalled();
  });

  it("moins de 20 contenus relus : échantillon insuffisant, pas de bascule", async () => {
    const d = io(true);
    const r = await verifierBasculeRelecture(
      { type: "blog_article", accords: 0, relusHumains: 19 },
      d,
    );
    expect(r.bascule).toBe(false);
    expect(d.enregistrerRelecture).not.toHaveBeenCalled();
  });

  it("interrupteur déjà éteint : rien à basculer", async () => {
    const d = io(false);
    const r = await verifierBasculeRelecture(
      { type: "blog_article", accords: 0, relusHumains: 20 },
      d,
    );
    expect(r.bascule).toBe(false);
    expect(d.enregistrerRelecture).not.toHaveBeenCalled();
  });
});

describe("C44 lot 2 (R7) : le blog n'est plus soumis aux 50 relectures", () => {
  const SANS_RELECTURE = {
    ...BASE,
    type: "blog_article",
    relusHumains: 0,
    accords: 0,
    abandonsRelus: 0,
    indicateursPorteVerts: false,
    tirage: 0.99,
  };
  it("blog : aucune relecture, aucun abandon relu, indicateurs non verts : automatique", () => {
    expect(evaluerPublicationAuto(SANS_RELECTURE).auto).toBe(true);
  });
  it("blog : l'interrupteur éteint garde la relecture, le sujet sensible aussi", () => {
    expect(evaluerPublicationAuto({ ...SANS_RELECTURE, activeParWill: false }).auto).toBe(false);
    expect(evaluerPublicationAuto({ ...SANS_RELECTURE, sujetSensible: true }).auto).toBe(false);
  });
  it("réseaux sociaux et e-mails gardent le verrou", () => {
    for (const type of ["linkedin_post", "email_newsletter"]) {
      expect(evaluerPublicationAuto({ ...SANS_RELECTURE, type }).auto).toBe(false);
    }
  });
});
