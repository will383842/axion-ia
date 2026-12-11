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
  it("la recherche garde le choix « accord » de la carte dans un champ caché", () => {
    const avec = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={<p>CARTE</p>} accord="f" />,
    );
    expect(avec).toMatch(/<input[^>]*type="hidden"[^>]*name="accord"[^>]*value="f"/);
    const sans = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    expect(sans).not.toContain('name="accord"');
  });

  it("les fiches validées du catalogue, avec Quand / Pour qui / format et un seul bouton", () => {
    const html = renderToStaticMarkup(
      <VueMesSupports ctx={apporteur} q="" carte={<p>CARTE</p>} afficheJourneeIa />,
    );
    const t = texte(html);
    expect(t).toContain("A4 · recto-verso");
    for (const f of CATALOGUE_FICHES.filter((x) => x.valideeParWill)) {
      expect(t).toContain(f.titre);
      expect(html).toContain(`${apporteur.base}/supports/fiche/${f.cle}/pdf`);
    }
    expect(t).toContain("Quand : Premier contact, quand le besoin est encore flou.");
    expect(t).toContain("Pour qui : Toute entreprise");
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
    // Chaque carte porte « Pour qui » ET « Quand », dans le même ordre.
    const cartes = html.split("data-carte-support").length - 1;
    expect(html.split("Pour qui :").length - 1).toBe(cartes);
    expect(html.split("Quand :").length - 1).toBe(cartes);
    expect(t).toContain("Pour vous seul");
    expect(t).toContain("À imprimer");
    expect(t).toContain("Imprimer chez moi");
    expect(t).toContain("Ma carte de visite");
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
