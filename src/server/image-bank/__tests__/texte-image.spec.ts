// @vitest-environment node
/** Transcriptions versionnées du texte gravé dans les images : lecture, refus, et contenu du fichier. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import base from "../../../../docs/image-bank/transcriptions.json";
import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";
import transcriptions from "@/content/galerie/textes-des-images.json";
import { cibleSlugGalerie, SLUG_HISTORIQUE } from "@/lib/galerie/redirections-g9-3";
import { FORBIDDEN_CLAIMS, forbiddenClaimsFor } from "@/server/image-bank/utils/forbidden-claims";
import {
  avecTexteImage,
  indexer,
  sansRepetition,
  texteDeLImage,
  type TranscriptionImage,
} from "@/server/image-bank/texte-image";

const LISTE: ReadonlyArray<TranscriptionImage> = transcriptions;

describe("lecture", () => {
  it("slug inconnu : rien, ni bloc ni texte structuré", () => {
    expect(texteDeLImage({ slug: "slug-inconnu", embeddedText: null })).toBeNull();
    expect(texteDeLImage({ slug: "slug-inconnu", embeddedText: "  \n " })).toBeNull();
    expect(avecTexteImage({ slug: "slug-inconnu", embeddedText: null }).embeddedText).toBeNull();
  });
  it("sans entrée versionnée, le texte de la base sert encore, une ligne par bloc", () => {
    expect(texteDeLImage({ slug: "x", embeddedText: "Un titre\n\nVu en 2027 " })).toEqual({
      lignes: ["Un titre", "Vu en 2027"],
    });
  });
  it.each([
    "ROI garanti",
    "TPE · PME · ETI",
    "Livraison offerte",
    "Zero risque",
    "100% gain",
    "5 heures de saisie supprimées",
    "Gagnez du temps",
    "Organisme certifié Qualiopi",
  ])("texte de la base avec promesse, ni bloc ni texte structuré : %s", (embeddedText) => {
    expect(texteDeLImage({ slug: "x", embeddedText })).toBeNull();
    expect(avecTexteImage({ slug: "x", embeddedText }).embeddedText).toBeNull();
  });
  it("aucun texte à promesse du fichier ne passerait en arrivant par la base (fiche renommée ou nouvelle)", () => {
    const fuites = LISTE.filter(
      (e) =>
        e.promesse && texteDeLImage({ slug: "slug-inconnu", embeddedText: e.lignes.join("\n") }),
    );
    expect(fuites.map((e) => e.slug)).toEqual([]);
  });
  it("le fichier versionné passe avant la base", () => {
    const e = LISTE.find((x) => !x.promesse)!;
    expect(texteDeLImage({ slug: e.slug, embeddedText: "ancien" })?.lignes).toEqual(e.lignes);
  });
  it("visuel à promesse : ni bloc ni texte structuré, sans retomber sur la base", () => {
    const e = LISTE.find((x) => x.promesse)!;
    const fiche = { slug: e.slug, embeddedText: "ancien" };
    expect(texteDeLImage(fiche)).toBeNull();
    expect(avecTexteImage(fiche).embeddedText).toBeNull();
  });
});

describe("tout ce que la page affiche", () => {
  const ETI = /(?<!\p{L})ETI(?!\p{L})/u;
  const AUSSI =
    /garanti|guarantee|offert|z[ée]ro[\s-]risk?|diagnostic|certifi|qualiopi|4 pays|international|\d\s?%|\d+\s+(?:personnes|experts|collaborateurs)|IA prépare|partenaire IA de bout en bout|cabinet IA opérationnel|de l[’']idée à l[’']impact/i;
  const affiche = [
    ...LISTE.map((e) => ({ slug: e.slug, embeddedText: null as string | null })),
    ...base.map((e) => ({ slug: e.slug, embeddedText: e.texte })),
  ].flatMap((fiche) => {
    const t = texteDeLImage(fiche);
    return t ? [{ slug: fiche.slug, texte: t.lignes.join("\n") }] : [];
  });

  it("aucun mot interdit ni promesse", () => {
    expect(affiche.length).toBeGreaterThan(0);
    const fautes = affiche.filter(
      ({ slug, texte }) =>
        forbiddenClaimsFor("embeddedText", { slug }).test(texte) ||
        ETI.test(texte) ||
        AUSSI.test(texte),
    );
    expect(fautes.map((f) => f.slug)).toEqual([]);
  });
});

describe("images masquées", () => {
  it("aucune entrée dans le fichier pour une image masquée", () => {
    expect(LISTE.filter((e) => imageEstMasquee(e.slug)).map((e) => e.slug)).toEqual([]);
  });
  it("aucun bloc ni texte structuré, même par la base", () => {
    const fuites = IMAGES_MASQUEES.filter(({ slug }) =>
      texteDeLImage({ slug, embeddedText: "Un titre" }),
    );
    expect(fuites.map((m) => m.slug)).toEqual([]);
  });
});

describe("répétition avec la description", () => {
  const texte = { lignes: ["Moins d’effort. Plus de résultats.", "Axion-IA.com"], promesse: true };
  it("tout est déjà dit : pas de bloc ; une ligne nouvelle : bloc entier", () => {
    expect(
      sansRepetition(texte, [null, "On lit « Moins d'effort. Plus de résultats »."]),
    ).toBeNull();
    expect(sansRepetition(texte, ["Une affiche."])).toBe(texte);
    expect(sansRepetition(null, [])).toBeNull();
  });
  it.each(["AXION-IA.COM", "Axion IA", "→", "• • •"])(
    "une ligne sans mot, ou la marque seule, n'est pas un texte nouveau : %s",
    (ligne) => {
      expect(sansRepetition({ lignes: [ligne] }, ["Une affiche."])).toBeNull();
      expect(sansRepetition({ lignes: [ligne] }, [null])).toBeNull();
    },
  );
});

describe("indexer refuse", () => {
  it("un slug en double", () => {
    expect(() =>
      indexer([
        { slug: "a", lignes: ["x"] },
        { slug: "a", lignes: ["y"] },
      ]),
    ).toThrow("en double : a");
  });
  it.each([[[]], [[""]], [["x", "  "]]])("un texte vide : %j", (lignes) => {
    expect(() => indexer([{ slug: "a", lignes }])).toThrow("vide : a");
  });
});

describe("textes-des-images.json", () => {
  it("slugs triés, publics (ni doublon redirigé ni ancien nom), et fichier image présent", () => {
    const slugs = LISTE.map((e) => e.slug);
    expect(slugs).toEqual([...new Set(slugs)].sort());
    for (const slug of slugs) {
      expect(cibleSlugGalerie(slug), slug).toBeNull();
      expect(existsSync(`public/images/${SLUG_HISTORIQUE[slug] ?? slug}.webp`), slug).toBe(true);
    }
  });
  it("texte brut, espaces propres, et plus que le nom de la marque", () => {
    for (const { slug, lignes } of LISTE) {
      for (const l of lignes) {
        expect(l, slug).toBe(l.trim());
        expect(l, slug).not.toMatch(/<\/?[a-z]|\*\*\w| {2,}|illisible/i);
      }
      expect(
        lignes.some((l) => !/^Axion-IA(\.com)?$/.test(l)),
        slug,
      ).toBe(true);
    }
  });
  it("aucun trou de texte coupé, aucune faute gravée connue, marque entière", () => {
    for (const { slug, lignes } of LISTE) {
      const t = lignes.join("\n");
      expect(t, slug).not.toMatch(/\[…\]|(?:^|\s)…|…(?! »)/m);
      expect(t, slug).not.toMatch(/Axion-IA(?!\.com)/);
      expect(t, slug).not.toMatch(
        /prorités|gardezz|fourniseeur|concrétés|accompagennent|recommendation|éxécution|siége|agrége|sur-mesure/i,
      );
    }
  });
  it("ni titre de presse imité, ni ancien slogan (charte § 2)", () => {
    for (const { slug, lignes } of LISTE) {
      expect(lignes, slug).not.toContain("TIME");
      expect(lignes.join("\n"), slug).not.toMatch(
        /IA prépare,? (?:et )?vous validez|partenaire IA de bout en bout|cabinet IA opérationnel|de l[’']idée à l[’']impact/i,
      );
    }
  });
  it("tout visuel qui porte un montant, une garantie ou un gain chiffré est marqué « promesse »", () => {
    const oublis = LISTE.filter((e) => !e.promesse && FORBIDDEN_CLAIMS.test(e.lignes.join("\n")));
    expect(oublis.map((e) => e.slug)).toEqual([]);
  });
});
