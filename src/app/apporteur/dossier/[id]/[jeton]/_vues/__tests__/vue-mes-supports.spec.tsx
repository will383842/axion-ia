// « Mes supports » en trois familles : la liste vient du CATALOGUE (jamais en dur), la recherche est un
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

describe("Mes supports : trois familles", () => {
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
    expect(t).toContain("À remettre à un client");
    expect(t).toContain("Pour moi");
    expect(t).toContain("Pour vous seul");
    expect(t).toContain("À imprimer");
    expect(t).toContain("Imprimer chez moi");
    expect(t).toContain("Ma carte de visite");
    expect(html).toContain('id="remettre"');
    expect(html).toContain('id="pour-moi"');
    expect(html).toContain('id="imprimer"');
    expect(html).toContain("<details");
    expect(html).toContain('method="get"');
    expect(html).not.toContain("next/form");
    expect(t).not.toContain("!");
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("le guide et les outils sont « pour vous seul », jamais dans « à remettre »", () => {
    const html = renderToStaticMarkup(<VueMesSupports ctx={apporteur} q="" carte={null} />);
    const apres = html.slice(html.indexOf('id="pour-moi"'));
    expect(apres).toContain(`${apporteur.base}/guide`);
    expect(apres).toContain(`${apporteur.base}/outils`);
    const avant = html.slice(html.indexOf('id="remettre"'), html.indexOf('id="pour-moi"'));
    expect(avant).not.toContain("/guide");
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
