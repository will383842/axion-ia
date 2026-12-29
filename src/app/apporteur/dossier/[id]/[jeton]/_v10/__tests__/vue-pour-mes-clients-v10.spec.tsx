// DS-11 (E-08, E-09, E-10) : « Pour mes clients », fiches et carte de visite, nouveau design. Serveur
// seulement. Les fiches viennent du catalogue (audience « client »), les liens PDF sont ceux de l'ancienne vue,
// la carte n'a jamais de photo, et rien ne se « commande » en ligne. Données fictives.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CATALOGUE_FICHES } from "@/features/apporteurs-reseau/supports/catalogue";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";
import { kitDe } from "@/features/apporteurs-reseau/supports/reseaux";

import { VueMesSupports } from "../../_vues/VueMesSupports";
import { VuePourMesClientsV10 } from "../VuePourMesClientsV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${ID}/jeton-valide`,
} as const;
const console_ = { mode: "console", id: ID, base: "/fr/admin-x/apporteurs/6f1c/espace" } as const;
const identite = identiteCarteDe({
  prenom: "Lea",
  nom: "Marchand",
  email: "lea@exemple.test",
  telephone: "0612345678",
} as Parameters<typeof identiteCarteDe>[0]);
const carte = (accordPage: "f" | "m" | "n" = "n", accord: "f" | "m" = "m") => ({
  identite,
  code: "abcdefghjk",
  contexteCarte: { pageEnLigne: true, palette: null, accordPage },
  accord,
});
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
const rendre = async (p: Partial<Parameters<typeof VuePourMesClientsV10>[0]> = {}) =>
  renderToStaticMarkup(await VuePourMesClientsV10({ ctx: apporteur, q: "", carte: carte(), ...p }));

describe("E-08 : les fiches", () => {
  it("la fiche Journée IA est en tête, avec « Imprimer » vers le PDF existant et l'avis", async () => {
    const html = await rendre({ afficheJourneeIa: true });
    const t = texte(html);
    expect(html.indexOf("data-fiche-vedette")).toBeGreaterThan(-1);
    expect(html.indexOf("data-fiche-vedette")).toBeLessThan(html.indexOf("data-carte-support"));
    const vedette = /data-fiche-vedette[\s\S]*?<\/section>/.exec(html)![0];
    expect(vedette).toContain(`href="${apporteur.base}/supports/fiche/journee-ia/pdf"`);
    expect(texte(vedette)).toContain("Imprimer");
    expect(texte(vedette)).toContain("Ouverture du PDF pour impression");
    expect(t).toContain("Ce que vous remettez à vos clients, et ce qui est pour vous.");
  });

  it("S11 et S17 sont sous « Pour moi », jamais parmi les fiches à remettre ni chez l'imprimeur", async () => {
    const html = await rendre();
    const remettre = /<section id="fiches"[\s\S]*?<\/section>/.exec(html)![0];
    const pourMoi = /<section id="pour-moi"[\s\S]*?<\/section>/.exec(html)![0];
    expect(texte(pourMoi)).toContain("Pour vous seul");
    expect(texte(pourMoi)).toContain("jamais à remettre à un client");
    for (const f of CATALOGUE_FICHES.filter((x) => x.audience === "apporteur")) {
      expect(remettre).not.toContain(`/supports/fiche/${f.cle}/pdf`);
      expect(pourMoi).toContain(`href="${apporteur.base}/supports/fiche/${f.cle}/pdf"`);
      expect(html).not.toContain(`/supports/fiche/${f.cle}/pdf?sortie=imprimeur`);
    }
  });

  it("les liens PDF montrés sont ceux de l'ancienne vue, sans les fiches remplacées par les flyers", async () => {
    const liens = (h: string) =>
      new Set(
        [...h.matchAll(/href="([^"]*\/supports\/fiche\/[^"]+\/pdf[^"]*)"/g)].map((m) => m[1]!),
      );
    for (const afficheJourneeIa of [false, true]) {
      const v10 = liens(await rendre({ afficheJourneeIa }));
      const ancienne = liens(
        renderToStaticMarkup(
          <VueMesSupports ctx={apporteur} q="" carte={null} afficheJourneeIa={afficheJourneeIa} />,
        ),
      );
      const gardees = CATALOGUE_FICHES.filter(
        (f) => f.audience === "apporteur" || (afficheJourneeIa && f.cle === "journee-ia"),
      ).map((f) => `/fiche/${f.cle}/`);
      expect(v10).toEqual(new Set([...ancienne].filter((l) => gardees.some((g) => l.includes(g)))));
      expect([...v10].some((l) => l.endsWith("?sortie=imprimeur"))).toBe(afficheJourneeIa);
    }
  });

  it("PDF pour l'imprimeur : « Comment commander ? » mène au guide de cinq étapes", async () => {
    const html = await rendre({ afficheJourneeIa: true });
    expect(texte(html)).toContain("PDF pour l'imprimeur");
    expect(html).toContain('href="#commander-mes-fiches"');
    const guide = /<div id="commander-mes-fiches"[\s\S]*?<\/ol>/.exec(html)![0];
    expect([...guide.matchAll(/<li/g)]).toHaveLength(5);
    expect(texte(guide)).toContain("recto-verso");
    expect(texte(await rendre())).not.toContain("La Journée IA");
  });

  it("chaque fiche montre sa vraie vignette, width/height déclarés, jamais plus large que la carte", async () => {
    const html = await rendre({ afficheJourneeIa: true });
    const vignettes = [...html.matchAll(/<img[^>]*data-miniature[^>]*>/g)].map((m) => m[0]);
    expect(vignettes.length).toBeGreaterThan(1);
    for (const v of vignettes) {
      expect(v).toMatch(/src="\/images\/apporteurs\/supports\/miniatures\/[a-z-]+\.webp"/);
      expect(v).toMatch(/width="\d+"/);
      expect(v).toMatch(/height="\d+"/);
      expect(v).toContain("max-w-full");
    }
  });

  it("une famille = un jeton --color-pep-*, aucune couleur en dur", async () => {
    const html = await rendre({ carte: null });
    expect(html).toMatch(/var\(--color-pep-[a-z-]+\)/);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b(?![\w-])/);
  });

  it("recherche GET conservée, avec le choix d'accord ; sans résultat : un message et « Voir toutes »", async () => {
    const html = await rendre({ carte: carte("n", "f") });
    expect(html).toMatch(/<form(?=[^>]*role="search")(?=[^>]*method="get")/);
    expect(html).toMatch(/<input[^>]*name="q"/);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="accord"[^>]*value="f"/);
    const vide = await rendre({ q: "zzzzzz" });
    expect(vide).toContain("data-aucun-resultat");
    expect(texte(vide)).toContain("Voir toutes les fiches");
    expect(vide).not.toContain("data-fiche-vedette");
  });

  it("recherche qui ne trouve que des fiches « Pour moi » : ni section vide ni ancre", async () => {
    const html = await rendre({ q: "virement" });
    expect(html).toContain('id="pour-moi"');
    expect(html).not.toContain('id="fiches"');
    expect(html).not.toContain('href="#fiches"');
    expect(html).not.toContain("data-aucun-resultat");
  });

  it("plus de cadre « Présentations, Bientôt »", async () => {
    const html = await rendre();
    expect(html).not.toContain("data-presentations");
    expect(texte(html)).not.toMatch(/Présentations|Bientôt/);
  });

  it("« Bien imprimer » est présent, en A4, avec le nom du lien de cet écran", async () => {
    const t = texte(await rendre());
    expect(t).toContain("Bien imprimer");
    expect(t).toContain("imprimez-le en A4, à la taille réelle");
    expect(t).toContain("Ouvrir le PDF");
    expect(t).not.toContain("Papier A4 blanc");
    expect(t).not.toContain("Télécharger le PDF");
  });

  it("le kit réseaux (la PR 3403) reste atteignable quand son interrupteur est allumé", async () => {
    expect(await rendre({ kitReseaux: true })).toContain(`${apporteur.base}/supports/kit-reseaux`);
    expect(await rendre()).not.toContain("/supports/kit-reseaux");
  });
});

describe("V-24 : les visuels des réseaux, tout de suite", () => {
  const kit = kitDe({
    dossierId: ID,
    prenom: "Lea",
    nomAffiche: "Lea Marchand",
    accord: "f",
    slug: "lea-m",
    jetonPhoto: null,
    palette: "collaboratrice",
    sansPage: true,
    secteurs: [],
    lieu: null,
    lieuCourt: null,
    intitule: null,
    nom: "Lea",
    url: "https://axion-ia.com",
    urlCourte: "axion-ia.com",
  } as Parameters<typeof kitDe>[0]);

  it("les visuels sont montrés sans rien ouvrir, liens sous la base de la personne", async () => {
    const html = await rendre({ kitReseaux: true, kit });
    expect(html).toContain("data-visuels-reseaux");
    expect(html).toContain(`${apporteur.base}/supports/kit-reseaux/facebook/`);
    expect(html).not.toContain("data-pas-de-kit");
  });

  it.each(["page-hors-ligne", "sans-accord", "indisponible"] as const)(
    "pas de kit : la raison est dite (%s)",
    async (raison) => {
      const html = await rendre({ kitReseaux: true, kit: null, kitRaison: raison });
      expect(html).toContain(`data-pas-de-kit="${raison}"`);
      expect(html).not.toContain("data-visuels-reseaux");
    },
  );

  it("éteint ou pendant une recherche : rien", async () => {
    expect(await rendre({ kit })).not.toContain("data-visuels-reseaux");
    expect(await rendre({ kitReseaux: true, kit, q: "audit" })).not.toContain("data-kit-visuels");
  });
});

describe("E-10 : la carte de visite", () => {
  it("« Télécharger ma carte », jamais « Commander » ; trois PDF de la route existante", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("Télécharger ma carte");
    expect(texte(/<section id="ma-carte"[\s\S]*?<\/section>/.exec(html)![0])).not.toMatch(
      /command/i,
    );
    for (const f of ["recto", "verso", "complet"])
      expect(html).toContain(
        `${apporteur.base}/supports/carte/pdf?format=${f}&amp;accord=m&amp;dl=1`,
      );
  });

  it("aucune photo sur la carte : la seule image est le QR code en `data:`", async () => {
    const html = /<section id="ma-carte"[\s\S]*<\/figure>/.exec(await rendre())![0];
    const images = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
    expect(images.length).toBeGreaterThan(0);
    // Le QR en `data:` ; le logo de la marque (fichier SVG du site, ajouté par main) n'est pas une photo.
    for (const i of images)
      expect(i).toMatch(
        /src="(data:image\/svg\+xml;base64,|\/images\/axion-ia-logo-vectoriel-couleur\.svg"|\/images\/apporteurs\/supports\/miniatures\/)/,
      );
    expect(html).not.toMatch(/<img(?![^>]*miniatures)[^>]*(?:photo|\.jpe?g|\.png|\.webp)/i);
  });

  it("recto et verso côte à côte dès 768 px (md), empilés dessous", async () => {
    const html = await rendre();
    const zone = /data-apercu-carte[^>]*class="([^"]*)"/.exec(html);
    expect(zone?.[1]).toContain("grid-cols-1");
    expect(zone?.[1]).toContain("md:grid-cols-2");
    expect(html).toContain('data-carte="recto"');
    expect(html).toContain('data-carte="verso"');
  });

  it("la mention : formulaire GET quand la page ne tranche pas, sinon texte verrouillé", async () => {
    const choix = await rendre({ carte: carte("n") });
    expect(choix).toMatch(/<form[^>]*method="get"[\s\S]*type="radio"[^>]*name="accord"/);
    const verrou = await rendre({ carte: carte("f", "f") });
    expect(verrou).not.toContain('type="radio"');
  });

  it("le guide d'impression : cinq étapes dans un <details>", async () => {
    const html = await rendre();
    const bloc = /<details[^>]*data-guide-impression[\s\S]*?<\/details>/.exec(html)![0];
    expect([...bloc.matchAll(/<li/g)]).toHaveLength(5);
  });

  it("interrupteur carte éteint : la section carte est absente", async () => {
    const html = await rendre({ carte: null });
    expect(html).not.toContain('data-carte="recto"');
    expect(texte(html)).not.toContain("Télécharger ma carte");
    expect(html).not.toContain("data-apercu-carte");
  });
});

describe("vue administrateur : lecture seule", () => {
  it("aucun formulaire, aucun lien de document, aucun jeton", async () => {
    const html = await rendre({ ctx: console_, carte: null });
    expect(html).not.toContain("<form");
    expect(html).not.toMatch(/\/supports\/fiche\/[^"]+\/pdf/);
    expect(html).not.toContain("jeton");
    expect(html).toContain("data-lien-inerte");
  });
});

describe("onglets sans JavaScript", () => {
  it("quatre onglets vers les ancres ; chaque ancre est dans son panneau", async () => {
    const html = await rendre();
    const nav = /<nav [\s\S]*?<\/nav>/.exec(html)![0];
    expect([...nav.matchAll(/href="(#[^"]+)"/g)].map((m) => m[1])).toEqual([
      "#fiches",
      "#ma-carte",
      "#pour-moi",
      "#bien-imprimer",
    ]);
    for (const p of ["fiches", "carte", "moi", "imprimer"])
      expect(html).toContain(`data-onglet="${p}"`);
    expect(html).toContain("data-onglets");
    expect(html).toContain('action="#ma-carte"');
  });
  it("le kit a son propre panneau, et chaque onglet a sa règle d'onglet ouvert", async () => {
    const html = await rendre({ kitReseaux: true });
    expect(html).toMatch(/<div data-onglet="kit"><section id="kit-reseaux"/);
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
    const nav = /<nav [\s\S]*?<\/nav>/.exec(html)![0];
    for (const [, ancre] of nav.matchAll(/href="(#[^"]+)"/g))
      expect(css, ancre).toContain(`.sb-onglet[href="${ancre}"]`);
  });
  it("pendant une recherche : pas d'onglets, tout est montré", async () => {
    expect(await rendre({ q: "virement" })).not.toContain("data-onglets");
  });
});

describe("textes", () => {
  it("aucun mot interdit dans le rendu (point d'exclamation, décompte, Axion-IA sans .com…)", async () => {
    const t = texte(await rendre());
    expect(t).not.toMatch(/[!！]/);
    expect(t).not.toMatch(
      /depuis 2023|Grenoble|Aucun gain garanti|il vous reste|plus que|encore \d/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    expect(t).not.toMatch(/€|\bprix\b/i);
  });
});

describe("IMP-43 : le lien « Mes outils de communication »", () => {
  it("est dans la navigation, vers la page outils de l'espace, en 18 px", async () => {
    const html = await rendre();
    const m = /<a href="([^"]*)" data-lien-outils="" class="([^"]*)">([^<]*)<\/a>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![1]).toBe(`${apporteur.base}/outils`);
    expect(m![2]).toContain("text-[18px]");
    expect(m![3]).toBe("Mes outils de communication");
  });
  it("est absent en console (pas de lien cliquable)", async () => {
    expect(await rendre({ ctx: console_ })).not.toContain("data-lien-outils");
  });
});
