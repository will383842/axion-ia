// DS-11 (E-08, E-09, E-10) : « Pour mes clients », fiches et carte de visite, nouveau design. Serveur
// seulement. Les fiches viennent du catalogue (audience « client »), les liens PDF sont ceux de l'ancienne vue,
// la carte n'a jamais de photo, et rien ne se « commande » en ligne. Données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CATALOGUE_FICHES } from "@/features/apporteurs-reseau/supports/catalogue";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";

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
    expect(t).toContain("Ce que vous imprimez ou envoyez à un client.");
  });

  it("S11 et S17 (audience apporteur) sont absentes, même validées", async () => {
    const html = await rendre();
    for (const f of CATALOGUE_FICHES.filter((x) => x.audience === "apporteur")) {
      expect(html).not.toContain(`/supports/fiche/${f.cle}/pdf`);
      expect(texte(html)).not.toContain(f.titre);
    }
  });

  it("les liens PDF sont identiques à ceux de l'ancienne vue pour les fiches clients", async () => {
    const liensV10 = new Set(
      [...(await rendre()).matchAll(/href="([^"]*\/supports\/fiche\/[^"]+\/pdf)"/g)].map(
        (m) => m[1],
      ),
    );
    const ancienne = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    const liensAncienne = new Set(
      [...ancienne.matchAll(/href="([^"]*\/supports\/fiche\/[^"]+\/pdf)"/g)]
        .map((m) => m[1])
        .filter((l) => !/aide-memoire|paiement/.test(l!)),
    );
    expect(liensV10.size).toBeGreaterThan(0);
    expect(liensV10).toEqual(liensAncienne);
  });

  it("chaque fiche a un aperçu SVG déclaré width/height, jamais plus large que la carte", async () => {
    const html = await rendre();
    const apercus = [...html.matchAll(/<svg[^>]*data-apercu-fiche[^>]*>/g)].map((m) => m[0]);
    expect(apercus.length).toBeGreaterThan(1);
    for (const a of apercus) {
      expect(a).toMatch(/width="\d+"/);
      expect(a).toMatch(/height="\d+"/);
      expect(a).toContain("max-w-full");
    }
    expect(html).not.toMatch(/<img[^>]*data-apercu-fiche/);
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

  it("« Présentations » : une carte « bientôt », sans lien", async () => {
    const html = await rendre();
    const bloc = /data-presentations[\s\S]*?<\/li>/.exec(html)![0];
    expect(texte(bloc)).toContain("Présentations");
    expect(texte(bloc)).toContain("Bientôt");
    expect(bloc).not.toContain("<a ");
  });

  it("« Bien imprimer » est présent", async () => {
    expect(texte(await rendre())).toContain("Bien imprimer");
  });

  it("le kit réseaux (la PR 3403) reste atteignable quand son interrupteur est allumé", async () => {
    expect(await rendre({ kitReseaux: true })).toContain(`${apporteur.base}/supports/kit-reseaux`);
    expect(await rendre()).not.toContain("/supports/kit-reseaux");
  });
});

describe("E-10 : la carte de visite", () => {
  it("« Télécharger ma carte », jamais « Commander » ; trois PDF de la route existante", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Télécharger ma carte");
    expect(t).not.toMatch(/command/i);
    for (const f of ["recto", "verso", "complet"])
      expect(html).toContain(
        `${apporteur.base}/supports/carte/pdf?format=${f}&amp;accord=m&amp;dl=1`,
      );
  });

  it("aucune photo : la seule image est le QR code en `data:`", async () => {
    const html = await rendre();
    const images = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
    expect(images.length).toBeGreaterThan(0);
    // Le QR en `data:` ; le logo de la marque (fichier SVG du site, ajouté par main) n'est pas une photo.
    for (const i of images)
      expect(i).toMatch(
        /src="(data:image\/svg\+xml;base64,|\/images\/axion-ia-logo-vectoriel-couleur\.svg")/,
      );
    expect(html).not.toMatch(/<img[^>]*(?:photo|\.jpe?g|\.png|\.webp)/i);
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
