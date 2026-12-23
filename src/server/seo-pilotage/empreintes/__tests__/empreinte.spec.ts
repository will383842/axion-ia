import { describe, expect, it } from "vitest";
import { empreinteTexte, retirerVolatils } from "../empreinte";

const page = (o: {
  nonce?: string;
  build?: string;
  il?: string;
  tournant?: string;
  paragraphe?: string;
  pied?: string;
}) => `<!doctype html><html><head><script nonce="${o.nonce ?? "a"}">window.__B="${o.build ?? "x"}"</script>
<link rel="stylesheet" href="/_next/static/css/${o.build ?? "x"}.css"></head>
<body><header>Menu</header>
<main id="m"><h1>Titre</h1><p>${o.paragraphe ?? "Un texte stable."}</p>
<p>Publié il y a ${o.il ?? "3 minutes"}.</p>
<section data-seo-volatil="true"><ul><li>${o.tournant ?? "Article A"}</li><li><div>imbriqué</div></li></ul></section>
<p>Fin du texte.</p></main>
<footer>${o.pied ?? "Pied A"}</footer></body></html>`;

describe("empreinteTexte", () => {
  it("nonce, identifiant de build, « il y a … » et bloc data-seo-volatil différents ⇒ même empreinte", () => {
    const a = empreinteTexte(page({}));
    const b = empreinteTexte(
      page({
        nonce: "zzz",
        build: "9f8e7d6c5b4a39281716",
        il: "12 heures",
        tournant: "Article B totalement autre",
      }),
    );
    expect(b).toBe(a);
  });

  it("un paragraphe de <main> changé ⇒ empreinte différente", () => {
    expect(empreinteTexte(page({ paragraphe: "Un texte MODIFIÉ." }))).not.toBe(
      empreinteTexte(page({})),
    );
  });

  it("un pied de page changé ⇒ même empreinte", () => {
    expect(empreinteTexte(page({ pied: "Pied B, tout autre" }))).toBe(empreinteTexte(page({})));
  });

  it("repli sur <article> puis <body>", () => {
    const sansMain = (t: string) => `<body><nav>x</nav><article><p>${t}</p></article></body>`;
    expect(empreinteTexte(sansMain("a"))).not.toBe(empreinteTexte(sansMain("b")));
    expect(empreinteTexte("<body><p>a</p></body>")).toBe(empreinteTexte("<body><p>a</p></body>"));
    expect(empreinteTexte("<body><p>a</p></body>")).not.toBe(
      empreinteTexte("<body><p>b</p></body>"),
    );
  });

  it("retire un bloc volatil à fermeture équilibrée (même balise imbriquée)", () => {
    const h = `<main><div data-seo-volatil="true"><div>dedans</div></div><p>reste</p></main>`;
    const r = retirerVolatils(h);
    expect(r).not.toContain("dedans");
    expect(r).toContain("reste");
  });

  it("espaces et casse sont sans effet", () => {
    expect(empreinteTexte("<main><p>Bonjour   le\nMONDE</p></main>")).toBe(
      empreinteTexte("<main><p>bonjour le monde</p></main>"),
    );
  });
});
