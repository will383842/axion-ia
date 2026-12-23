import { describe, expect, it } from "vitest";

import { altEstAnglais, altFrOuNull, altImageArticle, phraseEstAnglaise } from "../image-alt-fr";
import { franciserAlts } from "@/server/content-gen/blog/transformations";

describe("altEstAnglais — lexique", () => {
  it("détecte « robot hand »", () => {
    expect(altEstAnglais("robot hand")).toBe(true);
  });
  it("garde les termes admis en français", () => {
    expect(altEstAnglais("Réunion d'équipe")).toBe(false);
    expect(altEstAnglais("Machine learning en PME")).toBe(false);
  });
});

describe("altEstAnglais — faux positifs français et noms de produits", () => {
  it.each([
    "Concept d'automatisation",
    "Concept innovant",
    "Blue Prism",
    "Workflow d’automatisation",
    "Dashboard de suivi",
    "Chatbot interne",
  ])("« %s » n'est pas de l'anglais", (alt) => {
    expect(altEstAnglais(alt)).toBe(false);
  });
  it("une lettre accentuée ou une élision écarte la règle du mot unique", () => {
    expect(altEstAnglais("Screen d’accueil")).toBe(false);
    expect(altEstAnglais("Hand de l'équipe")).toBe(false);
  });
  it.each([
    "robot hand",
    "a man at a desk",
    "smiling woman using laptop",
    "futuristic background",
    "close-up of a brain chart",
    "glowing artificial technology",
  ])("« %s » reste détecté comme anglais", (alt) => {
    expect(altEstAnglais(alt)).toBe(true);
  });
});

describe("phraseEstAnglaise (réception d'image)", () => {
  it("refuse une phrase anglaise, pas un nom de produit", () => {
    expect(phraseEstAnglaise("a man at a desk")).toBe(true);
    expect(phraseEstAnglaise("Smart phone Axion")).toBe(false);
    expect(phraseEstAnglaise("robot hand")).toBe(false);
  });
});

describe("altFrOuNull", () => {
  it("remplace un alt anglais par le repli, garde le reste", () => {
    expect(altFrOuNull("robot hand", "Titre")).toBe("Illustration : Titre");
    expect(altFrOuNull("Réunion d'équipe", "Titre")).toBe("Réunion d'équipe");
    expect(altFrOuNull(null, "Titre")).toBeNull();
  });
});

describe("franciserAlts", () => {
  it("remplace l'alt anglais par le H2 qui précède", () => {
    const html = '<h2>Gagner du temps</h2><p>x</p><img src="/a.jpg" alt="robot hand">';
    expect(franciserAlts(html)).toBe(
      '<h2>Gagner du temps</h2><p>x</p><img src="/a.jpg" alt="Illustration : Gagner du temps">',
    );
  });
  it("garde les alts français", () => {
    const html = '<h2>T</h2><img alt="Réunion d\'équipe"><img alt="Machine learning en PME">';
    expect(franciserAlts(html)).toBe(html);
  });
  it("laisse tout le reste du HTML identique à l'octet près", () => {
    const html =
      '<h2 id="a" class="x">Titre</h2>\n<p  data-alt="a robot hand">  t </p>\n<img  src=\'/a.jpg\'  width=10 alt=\'robot hand\'  loading="lazy" />\n<img alt="">';
    const attendu = html.replace("alt='robot hand'", 'alt="Illustration : Titre"');
    expect(franciserAlts(html)).toBe(attendu);
  });
  it("garde un alt vide (image décorative)", () => {
    const html = '<h2>Titre</h2><img src="/a.jpg" alt="">';
    expect(franciserAlts(html)).toBe(html);
  });
  it("échappe guillemets, apostrophes et esperluette du H2", () => {
    const html = '<h2>L\'IA, c\'est <em>"génial"</em> &amp; utile</h2><img alt="robot hand">';
    expect(franciserAlts(html)).toBe(
      "<h2>L'IA, c'est <em>\"génial\"</em> &amp; utile</h2><img alt=\"Illustration : L'IA, c'est &quot;génial&quot; &amp; utile\">",
    );
  });
  it("sans H2 : repli sur le titre fourni, sinon inchangé", () => {
    const html = '<img alt="robot hand">';
    expect(franciserAlts(html, "Mon article")).toBe('<img alt="Illustration : Mon article">');
    expect(franciserAlts(html)).toBe(html);
  });
  it("deux passages donnent le même résultat", () => {
    const html =
      '<h2>Why robots matter</h2><img alt="robot hand"><h2>Suite</h2><img alt="a man at a desk">';
    const un = franciserAlts(html);
    expect(franciserAlts(un)).toBe(un);
  });
  it("reste linéaire sur une entrée pathologique", () => {
    const html = "<h2>".repeat(20000) + '<img alt="robot hand">'.repeat(5000);
    const t = Date.now();
    franciserAlts(html, "T");
    expect(Date.now() - t).toBeLessThan(2000);
  });
  it("numérote les images suivantes sous un même H2", () => {
    const html =
      '<h2>Gagner du temps</h2><img alt="robot hand"><img alt="a man at a desk"><img alt="glowing brain">';
    const attendu =
      '<h2>Gagner du temps</h2><img alt="Illustration : Gagner du temps"><img alt="Illustration 2 : Gagner du temps"><img alt="Illustration 3 : Gagner du temps">';
    expect(franciserAlts(html)).toBe(attendu);
    expect(franciserAlts(attendu)).toBe(attendu);
  });
  it("numérote aussi sans H2 (titre de repli) et reste sans doublon", () => {
    const html = '<img alt="robot hand"><img alt="robot hand">';
    const sortie = franciserAlts(html, "Mon article");
    expect(sortie).toBe(
      '<img alt="Illustration : Mon article"><img alt="Illustration 2 : Mon article">',
    );
    expect(franciserAlts(sortie, "Mon article")).toBe(sortie);
    expect(franciserAlts(html)).toBe(html);
  });
});

describe("altImageArticle (F148, D4)", () => {
  const titre = "Où trouver les appels d'offres publics pour votre entreprise";

  it("alt hors sujet (description brute de la photo) : repli sur le titre", () => {
    expect(
      altImageArticle(
        "Panneau rouge portant les mots « téléphone public » et « mermaide »",
        titre,
        "fr",
      ),
    ).toBe(`Illustration : ${titre}`);
  });

  it("alt français qui parle du sujet : conservé", () => {
    const alt = "Un dirigeant consulte des appels d'offres sur son ordinateur";
    expect(altImageArticle(alt, titre, "fr")).toBe(alt);
  });

  it("alt vide ou anglais : même repli que avant", () => {
    expect(altImageArticle(null, titre, "fr")).toBe(`Illustration : ${titre}`);
    expect(altImageArticle("robot hand", titre, "fr")).toBe(`Illustration : ${titre}`);
  });

  it("en anglais : alt inchangé", () => {
    expect(altImageArticle("A red sign", "Public tenders", "en")).toBe("A red sign");
  });
});
