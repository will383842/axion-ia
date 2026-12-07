/**
 * Garde d'indépendance appliquée aux TEXTES (chaînes exportées), jamais aux sources TypeScript.
 *
 * Chaque gabarit `apporteur-page-*`, `apporteur-demande-via-page`, chaque texte de « Ma page » v2
 * et le HTML rendu de la fixture du gabarit (GAB-11) S'AJOUTENT à ce registre dans la PR qui les crée.
 */
import { describe, expect, it } from "vitest";
import { motsInterdits, type ProfilTexte } from "@/lib/equipe/garde-independance";
import { COPY_RESILIATION_EFFECTIVE } from "@/lib/email/templates/apporteur-resiliation-effective";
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

function textesModeleApporteur(): string[] {
  const m = MODELES.apporteur;
  const t: Array<string | undefined> = [];
  for (const s of m.sections) {
    t.push(s.titre, s.surTitre, s.question, s.reponse, ...s.paragraphes, s.lien?.libelle);
  }
  for (const c of m.vousEtes) t.push(c.titre, c.cout, c.action, c.gain);
  t.push(m.presence.question, m.presence.reponse);
  if (m.pourQui) {
    t.push(m.pourQui.question, m.pourQui.phrase, ...m.pourQui.secteurs.map((s) => s.libelle));
  }
  for (const a of m.actions) t.push(a.libelle);
  for (const f of m.faq) t.push(f.question, f.answer);
  return t.filter((x): x is string => typeof x === "string");
}

export const TEXTES_SOUS_GARDE: Source[] = [
  { nom: "TEXTES_PAGE (Ma page)", profil: "prive", textes: aplatirTextesPage },
  { nom: "MODELES.apporteur", profil: "public", textes: textesModeleApporteur },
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
