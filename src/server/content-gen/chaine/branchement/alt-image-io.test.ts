/** Lot 10D : branchement de l'alt d'image. Aucun réseau ni base : l'appel est injecté. */
import { describe, expect, it, vi } from "vitest";
import type { AppelModele } from "../roles/commun";
import { INTERRUPTEUR_ALT_IMAGE, altImageDescriptif } from "./alt-image-io";

const ALLUME = { CONTENT_CHAINE_EDITORIALE: "true", CONTENT_CHAINE_ROLE_ALT: "true" };
const base = {
  altActuel: "Un ordinateur posé sur un bureau",
  titre: "Piloter ses tâches",
  jobId: "j1",
  contentType: "blog_article",
};
const appelOk = (texte = '{"alt":"Ordinateur portable sur un bureau"}', coutUsd = 0.003) =>
  vi.fn(async () => ({ texte, coutUsd })) as unknown as AppelModele;

describe("altImageDescriptif : repli sur l'alt actuel, jamais bloquant", () => {
  it("interrupteur éteint par défaut : alt actuel, aucun appel", async () => {
    const appel = appelOk();
    const r = await altImageDescriptif(base, { env: {}, creerAppel: () => appel });
    expect(r).toBe(base.altActuel);
    expect(appel).not.toHaveBeenCalled();
    expect(INTERRUPTEUR_ALT_IMAGE).toBe("CONTENT_CHAINE_ROLE_ALT");
  });

  it("général allumé mais rôle éteint : alt actuel", async () => {
    const appel = appelOk();
    const r = await altImageDescriptif(base, {
      env: { CONTENT_CHAINE_EDITORIALE: "true" },
      creerAppel: () => appel,
    });
    expect(r).toBe(base.altActuel);
    expect(appel).not.toHaveBeenCalled();
  });

  it("allumé : rend l'alt reformulé", async () => {
    const r = await altImageDescriptif(base, { env: ALLUME, creerAppel: () => appelOk() });
    expect(r).toBe("Ordinateur portable sur un bureau");
  });

  it("erreur de l'appel : alt actuel, sans lever", async () => {
    const appel = vi.fn(async () => {
      throw new Error("réseau");
    }) as unknown as AppelModele;
    expect(await altImageDescriptif(base, { env: ALLUME, creerAppel: () => appel })).toBe(
      base.altActuel,
    );
  });

  it("dépassement du plafond de 0,02 $ : alt actuel", async () => {
    const r = await altImageDescriptif(base, {
      env: ALLUME,
      creerAppel: () => appelOk('{"alt":"Un bureau"}', 0.05),
    });
    expect(r).toBe(base.altActuel);
  });

  it("sortie refusée par le code : alt actuel", async () => {
    const r = await altImageDescriptif(base, {
      env: ALLUME,
      creerAppel: () => appelOk("n'importe quoi"),
    });
    expect(r).toBe(base.altActuel);
  });

  it("construction de l'appel qui lève (URL stub de build) : alt actuel", async () => {
    const r = await altImageDescriptif(base, {
      env: ALLUME,
      creerAppel: () => {
        throw new Error("éteinte au build");
      },
    });
    expect(r).toBe(base.altActuel);
  });

  describe("F122 : activé par défaut quand l'alt du fournisseur est anglais", () => {
    const anglais = { ...base, altActuel: "a man sitting at a desk with a laptop" };

    it("alt anglais, aucun interrupteur posé : un seul appel, alt français", async () => {
      const appel = appelOk();
      const r = await altImageDescriptif(anglais, { env: {}, creerAppel: () => appel });
      expect(r).toBe("Ordinateur portable sur un bureau");
      expect(appel).toHaveBeenCalledTimes(1);
    });

    it("alt déjà français, aucun interrupteur : alt actuel, aucun appel", async () => {
      const appel = appelOk();
      const alt = "Un homme assis devant un ordinateur";
      const r = await altImageDescriptif(
        { ...base, altActuel: alt },
        { env: {}, creerAppel: () => appel },
      );
      expect(r).toBe(alt);
      expect(appel).not.toHaveBeenCalled();
    });

    it("coupure explicite (false) : alt actuel, aucun appel", async () => {
      const appel = appelOk();
      const r = await altImageDescriptif(anglais, {
        env: { CONTENT_CHAINE_ROLE_ALT: "false" },
        creerAppel: () => appel,
      });
      expect(r).toBe(anglais.altActuel);
      expect(appel).not.toHaveBeenCalled();
    });

    it("appel en échec ou plafond dépassé : repli sur l'alt actuel, sans bloquer", async () => {
      const echec = vi.fn(async () => {
        throw new Error("plafond");
      }) as unknown as AppelModele;
      expect(await altImageDescriptif(anglais, { env: {}, creerAppel: () => echec })).toBe(
        anglais.altActuel,
      );
      expect(
        await altImageDescriptif(anglais, {
          env: {},
          creerAppel: () => appelOk('{"alt":"Un bureau"}', 0.05),
        }),
      ).toBe(anglais.altActuel);
    });

    it("alt de plus de 125 caractères : refusé, repli", async () => {
      const long = `Un ${"très ".repeat(40)}grand bureau`;
      const r = await altImageDescriptif(anglais, {
        env: {},
        creerAppel: () => appelOk(JSON.stringify({ alt: long })),
      });
      expect(r).toBe(anglais.altActuel);
    });
  });
});
