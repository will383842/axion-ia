// DEM-1d — phrase facultative « vous pouvez rappeler ce client vous-même jusqu'à … » dans le #7.
// Le champ `fenetreRappelFin` est appris du worker avant tout émetteur : ici, aucun émetteur.
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { renderEmailTemplate } from "../index";

const NOM = "apporteur-demande-via-page";

const BASE = {
  prenom: "Claire",
  recueLe: "5 décembre 2026 à 14 h 10",
  demandeId: "dem-1",
  lienEspace: "https://exemple.invalid/apporteur/dossier/id/jeton",
  avecCoordonnees: true,
  entreprise: "Entreprise Exemple",
  siret: "000 000 000 00000",
  contactNom: "Alex Exemple",
  contactTelephone: "06 00 00 00 00",
  contactEmail: "alex@exemple.invalid",
  ville: "Lyon",
  message: "Bonjour, nous aimerions parler d'un projet.",
};

const plat = (s: string) => s.replace(/\s+/g, " ");

const PHRASE_ANCIENNE = "Axion-IA.com lui répond et la rappelle.";
// Jamais d'heure : seul le jour est dit.
const sansHeure = (q: string) => {
  const j = q.replace(/ à \d{1,2} h( \d{2})?$/, "");
  return /^(aujourd'hui|demain)$/.test(j) ? `d'ici ${j}` : `d'ici le ${j}`;
};
const phraseFenetre = (quand: string) =>
  `Si vous le souhaitez, vous pouvez rappeler ce client vous-même ${sansHeure(quand)}, puis l'indiquer d'un clic dans votre espace (« J'ai rappelé le client »). Ensuite, Axion-IA.com le rappelle.`;

describe("DEM-1d · #7 avec fenêtre de rappel", () => {
  it.each(["aujourd'hui à 14 h 05", "demain à 11 h 30", "lundi 14 décembre à 12 h 30"])(
    "présent (%s) : la phrase de fenêtre remplace « lui répond et la rappelle »",
    async (quand) => {
      const r = await renderEmailTemplate(NOM as never, "fr", { ...BASE, fenetreRappelFin: quand });
      const t = plat(r.text);
      expect(t).toContain(
        `Entreprise Exemple a écrit à Axion-IA.com depuis votre page, le 5 décembre 2026 à 14 h 10. ${phraseFenetre(quand)} Cette information ne vous demande rien.`,
      );
      expect(t).not.toContain(PHRASE_ANCIENNE);
      expect(phraseFenetre(quand)).not.toMatch(/\d h/);
      expect(r.html).toContain("J&#x27;ai rappelé le client");
    },
  );

  it("absent : texte actuel inchangé", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", BASE);
    expect(plat(r.text)).toContain(
      "Entreprise Exemple a écrit à Axion-IA.com depuis votre page, le 5 décembre 2026 à 14 h 10. Axion-IA.com lui répond et la rappelle. Cette information ne vous demande rien.",
    );
    expect(plat(r.text)).not.toContain("vous pouvez rappeler ce client vous-même");
  });

  it.each([undefined, "", "   ", 12, null])(
    "valeur vide ou invalide (%j) : même rendu qu'absent",
    async (v) => {
      const sans = await renderEmailTemplate(NOM as never, "fr", BASE);
      const avec = await renderEmailTemplate(NOM as never, "fr", { ...BASE, fenetreRappelFin: v });
      expect(avec.text).toBe(sans.text);
      expect(avec.html).toBe(sans.html);
    },
  );

  it("sans coordonnées (#17) : inchangé, le champ est ignoré", async () => {
    const payload = { prenom: "Claire", recueLe: BASE.recueLe, avecCoordonnees: false };
    const sans = await renderEmailTemplate(NOM as never, "fr", payload);
    const avec = await renderEmailTemplate(NOM as never, "fr", {
      ...payload,
      fenetreRappelFin: "demain à 11 h 30",
    });
    expect(avec.text).toBe(sans.text);
    expect(avec.html).toBe(sans.html);
  });

  it("« Cette information ne vous demande rien. » reste ; aucune formule d'obligation", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      ...BASE,
      fenetreRappelFin: "demain à 11 h 30",
    });
    const t = plat(r.text);
    expect(t).toContain("Cette information ne vous demande rien.");
    expect(formulesInterdites(phraseFenetre("demain à 11 h 30"))).toEqual([]);
    for (const mot of [
      "vous devez",
      "obligatoire",
      "délai",
      "dépêchez",
      "il vous reste",
      "plus que",
      "urgent",
    ]) {
      // « délai » figure déjà dans la phrase d'offre historique de l'avenant (« les délais se discutent ») :
      // on ne contrôle ici que la phrase ajoutée.
      expect(phraseFenetre("demain à 11 h 30").toLowerCase()).not.toContain(mot);
    }
  });

  it("aucun mot interdit au client dans la phrase ajoutée", () => {
    const p = phraseFenetre("demain à 11 h 30").toLowerCase();
    for (const mot of ["indépendant", "freelance", "apporteur"]) expect(p).not.toContain(mot);
  });
});
