import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  SLUGS_CONCERNES,
  analyserArguments,
  nettoyerErreur,
  retirerMentions,
  retirerPrefixe,
  type DependancesRetrait,
  type FicheLue,
} from "../../../../prisma/seeds/image-bank/retirer-mise-en-situation.logic";

describe("retirerPrefixe", () => {
  it("retire le préfixe et remet la majuscule", () => {
    expect(retirerPrefixe("Mise en situation : un échange à l'atelier.")).toEqual({
      etat: "retiree",
      legende: "Un échange à l'atelier.",
    });
  });
  it("insensible à la casse et aux espaces", () => {
    expect(retirerPrefixe("  MISE EN SITUATION:   lire le plan")).toEqual({
      etat: "retiree",
      legende: "Lire le plan",
    });
  });
  it("légende sans préfixe inchangée, et idempotent", () => {
    const l = "Un échange à l'atelier.";
    expect(retirerPrefixe(l)).toEqual({ etat: "inchangee", legende: l });
    const une = retirerPrefixe("Mise en situation : un test.");
    if (une.etat !== "retiree") throw new Error("attendu retiree");
    expect(retirerPrefixe(une.legende).etat).toBe("inchangee");
  });
  it("ne touche pas une mention au milieu du texte", () => {
    const l = "Une mise en situation à l'atelier.";
    expect(retirerPrefixe(l).etat).toBe("inchangee");
  });
  it("légende vide après retrait", () => {
    expect(retirerPrefixe("Mise en situation :  ").etat).toBe("vide");
  });
});

describe("arguments, slugs, erreurs", () => {
  it("essai à blanc par défaut", () => {
    expect(analyserArguments([])).toEqual({ ecrire: false });
    expect(analyserArguments(["--ecrire"])).toEqual({ ecrire: true });
    expect(() => analyserArguments(["--x"])).toThrow();
  });
  it("7 slugs distincts", () => {
    expect(new Set(SLUGS_CONCERNES).size).toBe(7);
  });
  it("erreur réduite", () => {
    const e = Object.assign(new Error("a".repeat(500) + "\nsecret"), { code: "P2002" });
    const s = nettoyerErreur(e);
    expect(s).toContain("P2002");
    expect(s).not.toContain("secret");
    expect(s.length).toBeLessThan(260);
  });
});

const PREFIXE_TXT = "Mise en situation : ";
const SECRET = "UnTexteDeLegendeUnique";

function fiche(
  sur: Partial<FicheLue> = {},
  caption: string | null = PREFIXE_TXT + SECRET,
): FicheLue {
  return {
    id: "img1",
    deletedAt: null,
    isActive: true,
    translations: [{ languageCode: "fr", slug: "s-fr", caption }],
    ...sur,
  };
}

function deps(lire: DependancesRetrait["lire"]) {
  const sortie: string[] = [];
  const d = {
    lire: vi.fn(lire),
    ecrire: vi.fn(async () => undefined),
    relire: vi.fn(async () => SECRET.charAt(0).toUpperCase() + SECRET.slice(1)),
    purger: vi.fn(async () => ({ ok: true })),
    afficher: vi.fn((l: string) => void sortie.push(l)),
  };
  return { d, sortie };
}

describe("retirerMentions (sans base)", () => {
  it("(1) essai à blanc : aucun appel d'écriture, de relecture ni de purge", async () => {
    const { d } = deps(async () => [fiche()]);
    const b = await retirerMentions(["a"], false, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.relire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(b.echecs).toBe(0);
  });

  it("écriture : une transaction par fiche, purge avec les étiquettes, rien du texte affiché", async () => {
    const { d, sortie } = deps(async () => [fiche()]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    expect(d.ecrire).toHaveBeenCalledWith("img1", [
      { languageCode: "fr", caption: SECRET.charAt(0).toUpperCase() + SECRET.slice(1) },
    ]);
    const etiquettes = (d.purger.mock.calls[0] as unknown as [string[]] | undefined)?.[0] ?? [];
    expect(etiquettes).toEqual(
      expect.arrayContaining([
        "image:s-fr",
        "image-bank:fr",
        "image-bank-gallery:fr",
        "image-bank-sitemap",
      ]),
    );
    expect(b).toEqual({ echecs: 0, ecrites: 1 });
    expect(sortie.join("\n")).not.toContain(SECRET);
  });

  it("une purge en échec est dite en clair sans faire échouer l'écriture", async () => {
    const { d, sortie } = deps(async () => [fiche()]);
    d.purger.mockResolvedValue({ ok: false, raison: "http_500" } as { ok: boolean });
    const b = await retirerMentions(["a"], true, d);
    expect(b.echecs).toBe(0);
    expect(sortie.join("\n")).toContain("cache à purger");
    expect(sortie.join("\n")).toContain("image-bank-sitemap");
  });

  it("(3) photo introuvable : signalée, rien écrit", async () => {
    const { d } = deps(async () => []);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("deux fiches pour un slug : signalée, rien écrit", async () => {
    const { d } = deps(async () => [fiche(), fiche({ id: "img2" })]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("(4) idempotence : déjà dans l'état final = aucun appel", async () => {
    const { d } = deps(async () => [fiche({}, "Déjà propre.")]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(b.echecs).toBe(0);
  });

  it("légende vide après retrait : non écrite, signalée", async () => {
    const { d } = deps(async () => [fiche({}, "Mise en situation :   ")]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("(5) image supprimée = refusée", async () => {
    const { d } = deps(async () => [fiche({ deletedAt: new Date() })]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("(5) image inactive = refusée", async () => {
    const { d } = deps(async () => [fiche({ isActive: false })]);
    const b = await retirerMentions(["a"], true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("une traduction EN absente n'est pas créée ; une EN présente est traitée", async () => {
    const { d } = deps(async () => [
      fiche({
        translations: [
          { languageCode: "fr", slug: "s-fr", caption: PREFIXE_TXT + SECRET },
          { languageCode: "en", slug: "s-en", caption: "Mise en situation: " + SECRET },
        ],
      }),
    ]);
    await retirerMentions(["a"], true, d);
    const modifs = (
      d.ecrire.mock.calls[0] as unknown as [string, Array<{ languageCode: string }>]
    )[1];
    expect(modifs.map((m) => m.languageCode)).toEqual(["fr", "en"]);
  });

  it("écart à la relecture : compté en échec", async () => {
    const { d } = deps(async () => [fiche()]);
    d.relire.mockResolvedValue("autre chose");
    const b = await retirerMentions(["a"], true, d);
    expect(b.echecs).toBe(1);
    expect(b.ecrites).toBe(0);
  });

  it("(6) l'échec d'une fiche n'empêche pas les suivantes ; échec compté, erreur réduite", async () => {
    const { d, sortie } = deps(async (slug) => {
      if (slug === "a")
        throw Object.assign(new Error("x".repeat(400) + "\nSECRETSQL"), { code: "P1" });
      return [fiche()];
    });
    const b = await retirerMentions(["a", "b"], true, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    expect(b.echecs).toBe(1);
    expect(b.ecrites).toBe(1);
    expect(sortie.join("\n")).not.toContain("SECRETSQL");
  });
});

describe("script d'exécution (ES module, tsx)", () => {
  it("ne dépend ni de __dirname ni de require, et n'appelle pas le service", () => {
    // Même mécanisme que le run : chemin construit depuis import.meta.url.
    const ici = fileURLToPath(new URL(".", import.meta.url));
    const dossier = `${ici}../../../../prisma/seeds/image-bank/`;
    for (const f of ["retirer-mise-en-situation.run.ts", "retirer-mise-en-situation.logic.ts"]) {
      const src = readFileSync(`${dossier}${f}`, "utf8");
      expect(src).not.toMatch(/__dirname|__filename|\brequire\(/);
      expect(src).not.toMatch(/imageBankService|from "next\/cache"|revalidateTag/);
    }
  });
});
