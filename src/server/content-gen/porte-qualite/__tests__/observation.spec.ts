import { describe, expect, it, vi } from "vitest";
import {
  DRAPEAU_OBSERVATION,
  contenuDepuisSortie,
  observationActive,
  observerSortie,
  reglagesDepuisConfig,
} from "../observation";
import { REGLAGES_PAR_DEFAUT, ReglagesPorteSchema } from "../reglages";
import { evaluerPorte } from "../porte";
import { contexteValide, corpsValide, REPONSE_DIRECTE } from "./fixtures";

const sortie = {
  title: "Démarrer avec l'IA dans une PME : les 4 premières étapes",
  metaTitle: "Démarrer avec l'IA dans une PME en 4 étapes",
  // Chapô rendu sous le H1 (le gabarit le pose égal à la méta-description) : 20 mots au moins.
  metaDescription:
    "Les premières étapes concrètes pour un dirigeant de PME qui veut démarrer avec l'IA sans se tromper, choisir un premier usage utile et mesurer le gain.",
  bodyHtml: corpsValide(),
  directAnswer: REPONSE_DIRECTE,
  keyTakeaway: "Commencez par une seule tâche répétitive.",
};

function deps(surcharge: Record<string, unknown> = {}) {
  return {
    creer: vi.fn(async () => undefined),
    lireConfig: vi.fn(async () => ({}) as unknown),
    maintenant: () => new Date("2026-11-27T10:00:00Z"),
    journal: vi.fn(),
    ...surcharge,
  };
}

describe("interrupteur d'observation", () => {
  it("est éteint par défaut et n'accepte que « true » exact", () => {
    expect(DRAPEAU_OBSERVATION).toBe("CONTENT_PORTE_OBSERVATION");
    expect(observationActive({})).toBe(false);
    for (const v of ["TRUE", "1", "yes", "false", " true", ""]) {
      expect(observationActive({ [DRAPEAU_OBSERVATION]: v })).toBe(false);
    }
    expect(observationActive({ [DRAPEAU_OBSERVATION]: "true" })).toBe(true);
  });

  it("éteint : ne lit rien, n'écrit rien", async () => {
    const d = deps();
    const r = await observerSortie({ jobId: "j1", contentType: "blog_article", sortie }, d, {});
    expect(r).toBe("eteint");
    expect(d.creer).not.toHaveBeenCalled();
    expect(d.lireConfig).not.toHaveBeenCalled();
  });
});

describe("contenuDepuisSortie", () => {
  it("lit les champs de la sortie du générateur", () => {
    const c = contenuDepuisSortie("blog_article", sortie);
    expect(c?.titre).toBe(sortie.title);
    expect(c?.corpsHtml).toBe(sortie.bodyHtml);
    expect(c?.directAnswer).toBe(REPONSE_DIRECTE);
  });
  it("refuse une sortie sans corps ou non objet", () => {
    expect(contenuDepuisSortie("blog_article", null)).toBeNull();
    expect(contenuDepuisSortie("blog_article", "x")).toBeNull();
    expect(contenuDepuisSortie("blog_article", { title: "t" })).toBeNull();
  });
});

describe("contenuDepuisSortie : la page telle qu'elle est rendue", () => {
  // Le générateur interdit le <h1> dans le corps : le gabarit de la page le rend.
  const corpsSansH1 = corpsValide()
    .replace(/<h1>.*?<\/h1>\s*/, "")
    .replace(/<p>[^<]*<\/p>/, "");
  const sortieReelle = { ...sortie, bodyHtml: corpsSansH1 };
  const verdictDe = (sortieX: unknown) => {
    const c = contenuDepuisSortie("blog_article", sortieX)!;
    return evaluerPorte(c, contexteValide());
  };
  const statut = (v: ReturnType<typeof verdictDe>, id: string) =>
    v.criteres.find((r) => r.id === id)!.statut;

  it("un corps sans H1 passe B11a, B11b et B11c : le titre est le H1, le chapô suit", () => {
    expect(corpsSansH1).not.toMatch(/<h1/i);
    const v = verdictDe(sortieReelle);
    expect(statut(v, "B11a")).toBe("ok");
    expect(statut(v, "B11b")).toBe("ok");
    expect(statut(v, "B11c")).toBe("ok");
  });
  it("l'en-tête suit le gabarit (H1, chapô, réponse directe) et laisse le corps intact", () => {
    const c = contenuDepuisSortie("blog_article", sortieReelle)!;
    expect(c.corpsHtml).toBe(corpsSansH1);
    expect(c.enTetePage).toBe(
      `<h1>${sortie.title}</h1>\n<p>${sortie.metaDescription}</p>\n<div>${REPONSE_DIRECTE}</div>`,
    );
  });
  it("échappe le titre, le chapô et la réponse (aucune balise injectée dans l'en-tête)", () => {
    const c = contenuDepuisSortie("blog_article", {
      ...sortieReelle,
      title: "A <b>x</b> & y",
      metaDescription: "<h1>faux</h1>",
      directAnswer: "<h1>faux</h1>",
    })!;
    expect(c.enTetePage).toBe(
      "<h1>A &lt;b&gt;x&lt;/b&gt; &amp; y</h1>\n<p>&lt;h1&gt;faux&lt;/h1&gt;</p>\n<div>&lt;h1&gt;faux&lt;/h1&gt;</div>",
    );
  });
  it("ROUGIT si le corps contient un second H1 (B11a refuse, le H1 du gabarit s'ajoute)", () => {
    const v = verdictDe({ ...sortieReelle, bodyHtml: `<h1>Autre titre</h1>${corpsSansH1}` });
    expect(statut(v, "B11a")).toBe("echec");
  });
  it("sans titre, le gabarit n'a pas de H1 : B11a refuse (échec honnête)", () => {
    const v = verdictDe({ ...sortieReelle, title: "" });
    expect(statut(v, "B11a")).toBe("echec");
  });
  it("sans chapô, rien n'est inventé : B11c juge le premier paragraphe du corps", () => {
    const c = contenuDepuisSortie("blog_article", { ...sortieReelle, metaDescription: "" })!;
    expect(c.enTetePage).not.toContain("<p>");
    const v = evaluerPorte(c, contexteValide());
    expect(v.criteres.find((r) => r.id === "B11c")!.statut).toBe("echec");
  });
  it("actualité (blog_from_rss) : seul le H1 est rendu, ni chapô ni réponse directe", () => {
    const c = contenuDepuisSortie("blog_from_rss", sortieReelle)!;
    expect(c.enTetePage).toBe(`<h1>${sortie.title}</h1>`);
  });
  it("type sans gabarit connu : aucun en-tête, le corps est évalué seul", () => {
    expect(contenuDepuisSortie("faq", sortieReelle)!.enTetePage).toBeUndefined();
  });
  it("un chapô trop court est refusé par B11c (seuil inchangé : 20 mots)", () => {
    const v = verdictDe({ ...sortieReelle, metaDescription: "Trois mots seulement." });
    expect(statut(v, "B11c")).toBe("echec");
  });
  it("B11 compte les mots du corps seul : l'en-tête ne les gonfle pas", () => {
    const c = contenuDepuisSortie("blog_article", sortieReelle)!;
    const v = evaluerPorte(c, contexteValide());
    const mots = (h: string) =>
      h
        .replace(/<[^>]*>/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
    const b11 = v.criteres.find((r) => r.id === "B11")!;
    expect(b11.preuves).toContain(`${mots(corpsSansH1.replace(/<!--.*?-->/g, ""))} mots`);
  });
});

describe("reglagesDepuisConfig", () => {
  it("ne garde que les clés connues et complète par les défauts", () => {
    const r = reglagesDepuisConfig({
      phase: "observation",
      mode: "ombre",
      plafondSecuriteParJour: 3,
      seuilPublication: 88,
    });
    expect(ReglagesPorteSchema.safeParse(r).success).toBe(true);
    expect(r.seuilPublication).toBe(88);
    expect(r.motsMinArticleLong).toBe(REGLAGES_PAR_DEFAUT.motsMinArticleLong);
    expect(Object.keys(r).sort()).toEqual(Object.keys(REGLAGES_PAR_DEFAUT).sort());
  });
  it("une config illisible donne les défauts", () => {
    expect(reglagesDepuisConfig(null)).toEqual(REGLAGES_PAR_DEFAUT);
    expect(reglagesDepuisConfig("x")).toEqual(REGLAGES_PAR_DEFAUT);
  });
});

describe("observerSortie (allumé)", () => {
  const env = { [DRAPEAU_OBSERVATION]: "true" };

  it("écrit une ligne en mode « ombre » dans la table de verdicts", async () => {
    const d = deps();
    const r = await observerSortie({ jobId: "j1", contentType: "blog_article", sortie }, d, env);
    expect(r).toBe("ecrit");
    expect(d.creer).toHaveBeenCalledTimes(1);
    const ligne = (d.creer.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(ligne).toMatchObject({ jobId: "j1", contentKind: "blog_article", mode: "ombre" });
    expect(["publiable", "a_corriger", "bloque"]).toContain(ligne.verdict);
    expect(typeof ligne.note).toBe("number");
    expect(ligne.seuilsFiges).toBeTruthy();
    expect((ligne.criteres as { titre: string }).titre).toBe(sortie.title);
  });

  it("ne change aucun statut et ne lève jamais : table absente (P2021)", async () => {
    const d = deps({
      creer: vi.fn(async () => {
        throw Object.assign(new Error("table absente"), { code: "P2021" });
      }),
    });
    await expect(
      observerSortie({ jobId: "j1", contentType: "blog_article", sortie }, d, env),
    ).resolves.toBe("table_absente");
    expect(d.journal).toHaveBeenCalled();
  });

  it("ne lève jamais : autre erreur d'écriture, config illisible", async () => {
    const d1 = deps({
      creer: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    await expect(
      observerSortie({ jobId: "j", contentType: "blog_article", sortie }, d1, env),
    ).resolves.toBe("erreur");
    const d2 = deps({
      lireConfig: vi.fn(async () => {
        throw new Error("db");
      }),
    });
    // Config illisible : réglages par défaut, le verdict est écrit quand même.
    await expect(
      observerSortie({ jobId: "j", contentType: "blog_article", sortie }, d2, env),
    ).resolves.toBe("ecrit");
  });

  it("sortie inexploitable : saute sans écrire", async () => {
    const d = deps();
    await expect(
      observerSortie({ jobId: "j", contentType: "blog_article", sortie: null }, d, env),
    ).resolves.toBe("saute");
    expect(d.creer).not.toHaveBeenCalled();
  });
});

describe("surface et données transmises à la porte", () => {
  const env = { [DRAPEAU_OBSERVATION]: "true" };
  async function criteresDe(s: Record<string, unknown>) {
    const d = deps();
    await observerSortie({ jobId: "j", contentType: "blog_article", sortie: s }, d, env);
    const ligne = (
      d.creer.mock.calls[0] as unknown as [
        { criteres: { criteres: { id: string; statut: string }[] } },
      ]
    )[0];
    return ligne.criteres.criteres;
  }
  it("B14 n'échoue pas à tort : auteur et date sont rejoués comme à la publication", async () => {
    const b14 = (await criteresDe(sortie)).find((c) => c.id === "B14");
    expect(b14?.statut).toBe("ok");
  });
  it("B14 juge l'auteur réellement affiché (celui du gabarit), pas une organisation codée en dur", async () => {
    const { auteurArticleJsonLd } = await import("@/lib/blog/auteur-article");
    const rendu = auteurArticleJsonLd() as { "@type": string; name: string; url: string };
    const contenu = contenuDepuisSortie("blog_article", sortie);
    expect(contenu?.auteur?.nom).toBe(rendu.name);
    expect(contenu?.auteur?.type).toBe(rendu["@type"]);
    expect(contenu?.auteur?.url).toBe(rendu.url);
  });
  it("B01 voit la FAQ, le texte d'image et la citation (pas seulement le corps)", async () => {
    const motif = "installé à Grenoble";
    for (const champ of [
      { faq: [{ question: "Où ?", answer: motif }] },
      { heroImageAlt: motif },
      { expertQuote: { name: "n", title: "t", text: motif } },
      { tags: [motif] },
      { metaTitle: motif },
    ]) {
      const b01 = (await criteresDe({ ...sortie, ...champ })).find((c) => c.id === "B01");
      expect(b01?.statut, JSON.stringify(champ)).toBe("echec");
    }
  });
});
