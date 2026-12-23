import { describe, expect, it } from "vitest";
import { buildEpingleImageObject } from "../../../src/lib/seo/epingle-image";
import {
  nomParlantDe,
  preparerInfographie,
  variantesReelles,
} from "../../../src/server/epingles/affichage";
import { ligneMaison, ligneTiers, ligneWilliams } from "./fixtures-affichage";

describe("variantesReelles : les largeurs annoncées sont les largeurs RÉELLES du pipeline", () => {
  it("source de 1000 px : sm 640 et md 960, ni lg ni xl (jamais « 1200w » qui mentirait)", () => {
    expect(variantesReelles(1000)).toEqual([
      { nom: "sm", largeur: 640 },
      { nom: "md", largeur: 960 },
    ]);
  });
  it("source de 1200 px : sm, md, lg ; source de 1920 px : jusqu'à xl", () => {
    expect(variantesReelles(1200).map((v) => v.nom)).toEqual(["sm", "md", "lg"]);
    expect(variantesReelles(1920).map((v) => v.nom)).toEqual(["sm", "md", "lg", "xl"]);
  });
  it("source plus étroite que 640 : sm existe à la largeur de la source", () => {
    expect(variantesReelles(500)).toEqual([{ nom: "sm", largeur: 500 }]);
  });
});

describe("nomParlantDe", () => {
  it("rend le nom quand le slug est `<nom>-<8 premiers caractères de l'id>`", () => {
    expect(nomParlantDe("ia-btp-chiffrage-chantier-0b8e1c2d", "0b8e1c2d-1111")).toBe(
      "ia-btp-chiffrage-chantier",
    );
  });
  it("rend null sinon (repli : image-md.webp)", () => {
    expect(nomParlantDe("autre-chose", "0b8e1c2d-1111")).toBeNull();
  });
});

describe("preparerInfographie", () => {
  it("image maison : URL parlante versionnée, srcSet aux vraies largeurs, src = md", () => {
    const i = preparerInfographie(ligneMaison());
    expect(i).not.toBeNull();
    expect(i!.src).toMatch(
      /^https?:\/\/[^/]+\/image-bank\/0b8e1c2d-[\w-]+\/ia-btp-chiffrage-chantier-md\.webp\?v=b{12}$/,
    );
    expect(i!.srcSet).toContain("-sm.webp?v=bbbbbbbbbbbb 640w");
    expect(i!.srcSet).toContain("-md.webp?v=bbbbbbbbbbbb 960w");
    expect(i!.srcSet).not.toMatch(/1000w|1200w|1920w/);
    expect(i!.largeur).toBe(1000);
    expect(i!.hauteur).toBe(1500);
    expect(i!.licence).toBe("cc-by-4.0");
    expect(i!.marqueur).toBe("vis_0b8e1c2d");
  });

  it("2ᵉ image d'un visuel : marqueur `vis_…#<index>`", () => {
    expect(preparerInfographie(ligneMaison({ index: 2 }))!.marqueur).toBe("vis_0b8e1c2d#2");
  });

  it("slug sans forme parlante : repli sur image-md.webp (toujours servi)", () => {
    const l = ligneMaison();
    l.imageAsset.slug = "nimporte-quoi";
    expect(preparerInfographie(l)!.src).toContain("/image-md.webp?v=");
  });

  it("empreinte : le hash du fichier, à défaut le sha256 de la ligne", () => {
    const l = ligneMaison();
    l.imageAsset.fileHash = null;
    expect(preparerInfographie(l)!.src).toMatch(/\?v=a{12}$/);
  });

  it("personne Williams : « tous droits réservés », même si l'image porte CC BY par erreur", () => {
    const l = ligneWilliams();
    l.imageAsset.licenseType = "cc-by-4.0";
    const i = preparerInfographie(l)!;
    expect(i.licence).toBe("all-rights-reserved");
    expect(i.personne).toBe("williams");
  });

  it("image de tiers où Williams apparaît : licence Unsplash et crédit conservés, lien Williams gardé", () => {
    const l = ligneTiers({ personne: "williams" });
    const i = preparerInfographie(l)!;
    expect(i.licence).toBe("unsplash");
    expect(i.photographe).toBe("Camille Durand");
    expect(i.personne).toBe("williams");
    const o = buildEpingleImageObject(i) as Record<string, unknown>;
    expect(o.license).toBe("https://unsplash.com/license");
    expect(o.copyrightHolder).toMatchObject({ name: "Camille Durand" });
    expect(o.about).toBeDefined();
  });

  it("licence inconnue : jamais CC BY, « tous droits réservés »", () => {
    const l = ligneMaison();
    l.imageAsset.licenseType = "quelque-chose";
    expect(preparerInfographie(l)!.licence).toBe("all-rights-reserved");
  });

  it("image de tiers : photographe et liens https conservés", () => {
    const i = preparerInfographie(ligneTiers())!;
    expect(i.licence).toBe("unsplash");
    expect(i.photographe).toBe("Camille Durand");
    expect(i.urlPhotographe).toBe("https://unsplash.com/@camilledurand");
    expect(i.urlPhoto).toBe("https://unsplash.com/photos/abc123");
  });

  it("image de tiers sans photographe ou sans lien https : NON affichée", () => {
    const sansNom = ligneTiers();
    sansNom.imageAsset.photographerName = " ";
    expect(preparerInfographie(sansNom)).toBeNull();
    const sansLien = ligneTiers();
    sansLien.imageAsset.sourceUrl = "javascript:alert(1)";
    expect(preparerInfographie(sansLien)).toBeNull();
    const http = ligneTiers();
    http.imageAsset.sourceUrl = "http://unsplash.com/photos/abc";
    expect(preparerInfographie(http)).toBeNull();
  });

  it("un lien photographe non https est écarté, l'image reste affichée si la photo est créditée", () => {
    const l = ligneTiers();
    l.imageAsset.photographerUrl = "ftp://x";
    const i = preparerInfographie(l)!;
    expect(i.urlPhotographe).toBeNull();
    expect(i.urlPhoto).not.toBeNull();
  });

  it("type autre qu'épingle (V4) : pas affiché en V1", () => {
    expect(preparerInfographie(ligneMaison({ type: "story" }))).toBeNull();
  });

  it("texte d'infographie vide ou blanc : null", () => {
    expect(
      preparerInfographie(ligneMaison({ texteInfographie: "  \n " }))!.texteInfographie,
    ).toBeNull();
  });

  it("dimensions absurdes : pas affiché (le ratio ne peut pas être réservé)", () => {
    const l = ligneMaison();
    l.imageAsset.height = 0;
    expect(preparerInfographie(l)).toBeNull();
  });
});
