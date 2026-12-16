/**
 * Garde d'indépendance appliquée aux TEXTES (chaînes exportées), jamais aux sources TypeScript.
 *
 * Chaque gabarit `apporteur-page-*`, `apporteur-demande-via-page`, chaque texte de « Ma page » v2
 * et le HTML rendu de la fixture du gabarit (GAB-11) S'AJOUTENT à ce registre dans la PR qui les crée.
 */
import { describe, expect, it } from "vitest";
import { motsInterdits, type ProfilTexte } from "@/lib/equipe/garde-independance";
import { COPY_RESILIATION_EFFECTIVE } from "@/lib/email/templates/apporteur-resiliation-effective";
import { titreCollaborateur } from "@/lib/equipe/depuis-membre";
import { buildApporteurJobPostingJsonLd } from "@/lib/seo/job-posting-apporteur";
import { MODELES } from "@/lib/equipe/modeles-categorie";
import { TEXTES_PAGE } from "@/app/apporteur/dossier/[id]/[jeton]/ma-page/textes";

type Source = { nom: string; profil: ProfilTexte; textes: () => string[] };

function aplatirTextesPage(): string[] {
  const sortie: string[] = [];
  const visiter = (v: unknown): void => {
    if (typeof v === "string") sortie.push(v);
    else if (typeof v === "function") sortie.push(String((v as (a: string) => string)("exemple")));
    else if (v && typeof v === "object") Object.values(v).forEach(visiter);
  };
  visiter(TEXTES_PAGE);
  return sortie;
}

/** Toutes les chaînes d'un modèle de catégorie, quelle que soit la forme (sections, cartes, FAQ, actions…). */
function textesModele(categorie: keyof typeof MODELES): string[] {
  const sortie: string[] = [];
  const visiter = (v: unknown): void => {
    // Textes lus par le public seulement : ni liens, ni identifiants (aucune espace).
    if (typeof v === "string") {
      if (/\s/.test(v)) sortie.push(v);
    } else if (Array.isArray(v)) v.forEach(visiter);
    else if (v && typeof v === "object") Object.values(v).forEach(visiter);
  };
  visiter(MODELES[categorie]);
  return sortie;
}

function textesModeleApporteur(): string[] {
  return textesModele("apporteur");
}

export const TEXTES_SOUS_GARDE: Source[] = [
  { nom: "TEXTES_PAGE (Ma page)", profil: "prive", textes: aplatirTextesPage },
  { nom: "MODELES.apporteur", profil: "public", textes: textesModeleApporteur },
  // V4 : tous les modèles de catégorie, pas seulement l'apporteur.
  ...(Object.keys(MODELES) as Array<keyof typeof MODELES>)
    .filter((c) => c !== "apporteur")
    .map((c): Source => ({ nom: `MODELES.${c}`, profil: "public", textes: () => textesModele(c) })),
  // V3 : titre et description de fiche (suffixe « · Axion-IA.com »).
  {
    nom: "titre d'une fiche collaborateur",
    profil: "public",
    textes: () => [titreCollaborateur("Camille", "Conseillère en transformation IA")],
  },
  // F3 : phrase « page retirée » de l'e-mail de fin de contrat (#9).
  {
    nom: "e-mail fin de contrat : page retirée",
    profil: "prive",
    textes: () => [COPY_RESILIATION_EFFECTIVE.page],
  },
];

describe("textes des collaborateurs : indépendance", () => {
  for (const source of TEXTES_SOUS_GARDE) {
    it(`${source.nom} ne contient aucun mot interdit (${source.profil})`, () => {
      const textes = source.textes();
      expect(textes.length).toBeGreaterThan(0);
      const fautes = textes
        .map((texte) => ({ texte, mots: motsInterdits(texte, source.profil) }))
        .filter((x) => x.mots.length > 0);
      expect(fautes).toEqual([]);
    });
  }
});

describe("vocabulaire public : « Axion-IA.com » et « indépendant »", () => {
  it("la garde ne bloque plus « Axion-IA » seul (corrigé), mais refuse « indépendant » hors page de recrutement", () => {
    expect(motsInterdits("Contacter Axion-IA", "public")).toEqual([]);
    expect(motsInterdits("Contacter Axion-IA.com", "public")).toEqual([]);
    expect(motsInterdits("Une conseillère indépendante", "public")).not.toEqual([]);
  });

  it("les textes JSON-LD de la page de recrutement n'emploient pas « Axion-IA » seul", () => {
    // Le nœud `hiringOrganization` est l'entité de marque partagée : hors périmètre ici.
    const { hiringOrganization: _org, ...offre } = buildApporteurJobPostingJsonLd("fr") ?? {};
    const json = JSON.stringify(offre);
    expect(/Axion-IA(?!\.com)/i.test(json)).toBe(false);
  });
});
