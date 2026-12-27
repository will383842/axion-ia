// « Mes supports » en familles visibles (me présenter, parler d'un sujet, après un échange, pour moi) : la liste vient du CATALOGUE (jamais en dur), la recherche est un
// formulaire natif, aucun JavaScript client, aucun « ! ». Données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  fichesCorrespondantes,
  CATALOGUE_FICHES,
} from "@/features/apporteurs-reseau/supports/catalogue";

import { VueMesSupports } from "../VueMesSupports";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${ID}/jeton-valide`,
} as const;
const console_ = { mode: "console", id: ID, base: "/fr/admin-x/apporteurs/6f1c/espace" } as const;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

describe("Mes supports : familles visibles", () => {
  it("fiche à remettre : deux fichiers (bureau + imprimeur) ; fiche de l'apporteur : bureau seul ; guide « Commander mes fiches »", () => {
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={null} afficheJourneeIa />,
    );
    for (const f of CATALOGUE_FICHES.filter((x) => x.valideeParWill)) {
      const carte = new RegExp(`<li[^>]*data-fiche="${f.cle}"[\\s\\S]*?</li>`).exec(html)?.[0];
      expect(carte, f.cle).toBeDefined();
      if (f.audience === "client") {
        expect(f.sorties, f.cle).toContain("imprimeur");
        expect(carte).toContain(`${apporteur.base}/supports/fiche/${f.cle}/pdf?sortie=imprimeur`);
        expect(texte(carte!)).toContain("PDF pour l'imprimeur");
      } else {
        expect(carte).not.toContain("sortie=imprimeur");
        expect(texte(carte!)).not.toContain("imprimeur");
      }
    }
    const t = texte(html);
    expect(t).toContain("Commander mes fiches");
    expect(t).toContain("Une fiche, un fichier, un flyer");
    expect(t).toMatch(/A4, 210 × 297 mm, ou A5, 148 × 210 mm/);
    expect(t).toContain("tel quel");
    expect(t).toMatch(/ne réunissez pas plusieurs fiches sur une même feuille/);
    // Ni prix, ni promesse de couleurs d'impression.
    const guide = texte(/data-guide-fiches[\s\S]*?<\/ol>/.exec(html)?.[0] ?? "");
    expect(guide).not.toMatch(/€|CMJN|prix|tarif/i);
    expect(t).not.toMatch(/Vistaprint/i);
    expect(t).toContain(
      "Le format est écrit sous son titre. La fiche La Journée IA a deux pages : commandez-la en recto-verso.",
    );
    // Affiche éteinte : le guide ne la mentionne pas.
    const eteinte = texte(
      renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />),
    );
    expect(eteinte).not.toContain("recto-verso");
  });

  it("sous chaque « PDF pour l'imprimeur » : un lien « Comment commander ? » vers #imprimer, et le guide est ouvert", () => {
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={null} afficheJourneeIa />,
    );
    for (const f of CATALOGUE_FICHES.filter((x) => x.valideeParWill)) {
      const carte =
        new RegExp(`<li[^>]*data-fiche="${f.cle}"[\\s\\S]*?</li>`).exec(html)?.[0] ?? "";
      if (f.audience === "client") {
        expect(carte, f.cle).toMatch(
          /data-telecharger-fiche-imprimeur[\s\S]*<a href="#imprimer"[^>]*>Comment commander\u00a0\?<\/a>/,
        );
      } else {
        expect(carte, f.cle).not.toContain("#imprimer");
      }
    }
    // L'ancre vise un <details> : il est ouvert, sinon le guide resterait caché derrière le lien.
    expect(html).toMatch(/<details[^>]*id="imprimer"[^>]*\sopen=""/);
  });

  it("la recherche garde le choix « accord » de la carte dans un champ caché", () => {
    const avec = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={<p>CARTE</p>} accord="f" />,
    );
    expect(avec).toMatch(/<input[^>]*type="hidden"[^>]*name="accord"[^>]*value="f"/);
    const sans = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    expect(sans).not.toContain('name="accord"');
  });

  it("chaque fiche validée : sa miniature, son titre, une ligne « quand · format », un bouton « Télécharger le PDF » dessous", () => {
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={<p>CARTE</p>} afficheJourneeIa />,
    );
    const t = texte(html);
    expect(t).toContain("A4 · recto-verso");
    for (const f of CATALOGUE_FICHES.filter((x) => x.valideeParWill)) {
      expect(t).toContain(f.titre);
      expect(html).toContain(`${apporteur.base}/supports/fiche/${f.cle}/pdf`);
      // Miniature de la première page, dimensions fixes (CLS nul), puis le bouton juste dessous.
      const carte = new RegExp(`<li[^>]*data-fiche="${f.cle}"[\\s\\S]*?</li>`).exec(html)?.[0];
      expect(carte, f.cle).toBeDefined();
      expect(carte).toMatch(
        new RegExp(`<img[^>]*src="/images/apporteurs/supports/miniatures/${f.cle}\\.webp"`),
      );
      expect(carte).toMatch(/width="300"[^>]*height="424"/);
      expect(carte!.indexOf("<img")).toBeLessThan(carte!.indexOf("data-telecharger-fiche"));
      expect(texte(carte!)).toContain("Télécharger le PDF");
    }
    // Une seule image chargée tout de suite (la première), les autres à la demande.
    expect(html.match(/loading="eager"/g)?.length).toBe(1);
    expect(html.match(/data-miniature=/g)?.length).toBe(
      html.match(/data-miniature="[^"]+"[^>]*loading="lazy"|loading="lazy"[^>]*data-miniature=/g)!
        .length + 1,
    );
    expect(t).toContain("Premier contact, quand le besoin est encore flou.");
    expect(t).toContain("A4 · 1 page");
    // Les familles, chacune avec son petit sous-titre.
    for (const [nom, sous] of [
      ["Me présenter", "Pour faire connaître Axion-IA.com dès le premier contact."],
      ["Parler d'un sujet", "Une fiche par thème, à remettre quand la conversation y vient."],
      ["Après un échange", "Un petit mot à laisser derrière vous."],
      ["Pour moi", "À garder pour vous, jamais à remettre à un client."],
    ] as const) {
      expect(t).toContain(`${nom} ${sous}`);
    }
    expect(t).toContain("Pour vous seul");
    // La carte est visible tout de suite (pas dans un bloc replié) ; les conseils sont repliés, en bas.
    expect(t).toContain("Ma carte de visite");
    expect(html).toMatch(/<section[^>]*data-ma-carte[^>]*>[\s\S]*CARTE/);
    expect(html).not.toMatch(/<details[^>]*>[\s\S]*?CARTE[\s\S]*?<\/details>/);
    expect(t).toContain("Conseils");
    expect(t).toContain("Imprimer chez moi");
    expect(html).toContain('id="me-presenter"');
    expect(html).toContain('id="parler-d-un-sujet"');
    expect(html).toContain('id="apres-un-echange"');
    expect(html).toContain('id="pour-moi"');
    expect(html).toContain('id="imprimer"');
    expect(html).toContain("<details");
    expect(html).toContain('method="get"');
    expect(html).not.toContain("next/form");
    expect(t).not.toContain("!");
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("chaque fiche est rangée dans la famille de son catalogue ; le guide n'a plus de carte (aide-mémoire seul)", () => {
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={null} afficheJourneeIa />,
    );
    const ordre = ["me-presenter", "parler-d-un-sujet", "apres-un-echange", "pour-moi", "imprimer"];
    const debuts = ordre.map((id) => html.indexOf(`id="${id}"`));
    expect(debuts.every((d) => d > -1)).toBe(true);
    expect([...debuts].sort((x, y) => x - y)).toEqual(debuts);
    const corps = (id: string, suivant: string) =>
      html.slice(html.indexOf(`id="${id}"`), html.indexOf(`id="${suivant}"`));
    const familles = {
      "Me présenter": corps("me-presenter", "parler-d-un-sujet"),
      "Parler d'un sujet": corps("parler-d-un-sujet", "apres-un-echange"),
      "Après un échange": corps("apres-un-echange", "pour-moi"),
      "Pour moi": corps("pour-moi", "imprimer"),
    } as const;
    for (const f of CATALOGUE_FICHES) {
      expect(familles[f.categorie], f.cle).toContain(`/supports/fiche/${f.cle}/pdf`);
    }
    expect(html).not.toContain(`${apporteur.base}/guide`);
    expect(texte(html)).not.toContain("Guide de démarrage");
  });

  it("« Mes outils en ligne » reste, dans « Pour moi » : signature, visuels et logo n'existent pas ailleurs", () => {
    const html = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    const pourMoi = html.slice(html.indexOf('id="pour-moi"'), html.indexOf('id="imprimer"'));
    expect(pourMoi).toContain(`${apporteur.base}/outils`);
    expect(texte(pourMoi)).toContain("Mes outils en ligne");
  });

  it("sans la carte : pas d'aperçu de carte, mais « Imprimer chez moi » reste", () => {
    const t = texte(renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />));
    expect(t).not.toContain("Ma carte de visite");
    expect(t).toContain("Imprimer chez moi");
  });

  it("recherche : filtre le catalogue, sans accent ni casse", () => {
    expect(fichesCorrespondantes(CATALOGUE_FICHES, "JOURNÉE").map((f) => f.cle)).toEqual([
      "journee-ia",
    ]);
    expect(fichesCorrespondantes(CATALOGUE_FICHES, "").length).toBe(CATALOGUE_FICHES.length);
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="journée" carte={null} afficheJourneeIa />,
    );
    expect(texte(html)).toContain("La Journée IA");
    expect(texte(html)).not.toContain("tous nos services en une page");
  });

  it("l'affiche Journée IA est ÉTEINTE par défaut : absente de la liste, même en cherchant « journée »", () => {
    const tout = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    expect(tout).not.toContain("/supports/fiche/journee-ia/pdf");
    expect(texte(tout)).not.toContain("La Journée IA");
    const cherche = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="journée" carte={null} />,
    );
    expect(cherche).not.toContain("/supports/fiche/journee-ia/pdf");
    const allumee = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={null} afficheJourneeIa />,
    );
    expect(allumee).toContain("/supports/fiche/journee-ia/pdf");
  });

  it("recherche sans résultat : la phrase prévue et le lien « Voir toutes les fiches »", () => {
    const html = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="zzzz" carte={null} />);
    const t = texte(html);
    expect(t).toContain(
      "Aucune fiche ne correspond à « zzzz ». Essayez « journée », « formation » ou « audit ».",
    );
    expect(t).toContain("Voir toutes les fiches");
  });

  it("console : lecture seule, aucun lien de téléchargement, aucun formulaire", () => {
    const html = renderToStaticMarkup(<VueMesSupports ctx={console_} q="" carte={null} />);
    expect(html).not.toContain("/pdf");
    expect(html).not.toContain("<form");
    expect(html).toContain("data-lien-inerte");
  });
});
