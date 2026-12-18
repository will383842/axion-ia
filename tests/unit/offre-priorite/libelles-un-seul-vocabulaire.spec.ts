// Lot C : un seul vocabulaire « offre de priorité » dans la console et l'espace apporteur.
// Un test par libellé modifié : aucun de ces écrans ne dit plus « 4 heures ouvrées ».
import { describe, expect, it } from "vitest";
import { TEXTES_DEMANDES } from "@/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes";
import { TEXTES_ENTREPRISES } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/entreprises";
import { CLES_EQUIPE, LIBELLES_INTERRUPTEURS } from "@/server/equipe/interrupteurs";
import { LIBELLE_TEMPLATE_EMAIL } from "@/server/email/outbox-policy";

const ANCIEN = /4 heures ouvrées|4 h ouvrées|4 heures/i;

describe("Lot C : vocabulaire « offre de priorité »", () => {
  it("B1 : l'en-tête de « Demandes reçues » parle d'offre, plus de 4 heures ouvrées", () => {
    const t = TEXTES_DEMANDES.enteteFenetre;
    expect(t).not.toMatch(ANCIEN);
    expect(t).not.toContain("Je prends cette demande"); // ancien régime : aucun bouton
    const o = TEXTES_DEMANDES.enteteOffre;
    expect(o).not.toMatch(ANCIEN);
    expect(o).toContain("offre de priorité");
    expect(o).toContain("Je prends cette demande");
    expect(o).toContain("offre caduque");
  });

  it("B6 : le libellé console de l'ancien régime dit qu'il est remplacé, sa clé reste", () => {
    const l = LIBELLES_INTERRUPTEURS[CLES_EQUIPE.fenetreRappel];
    expect(CLES_EQUIPE.fenetreRappel).toBe("equipe.fenetre_rappel");
    expect(l.nom).toContain("remplacé par l'offre de priorité");
    expect(l.nom).not.toMatch(/\d+ h/);
    expect(`${l.nom} ${l.allume} ${l.eteint}`).not.toMatch(ANCIEN);
  });

  it("B8 : un seul nom pour la rubrique, l'onglet et le titre", () => {
    expect(TEXTES_ENTREPRISES.ongletDemandes).toBe(TEXTES_DEMANDES.titre);
    expect(TEXTES_ENTREPRISES.demandesTitre).toBe(TEXTES_DEMANDES.titre);
  });

  it("B9 : le journal des e-mails dit « offre de priorité » et « heure limite » (arrivée, rappel, reprise)", () => {
    const a = LIBELLE_TEMPLATE_EMAIL["garde-collaborateur-arrivee"]!;
    const r = LIBELLE_TEMPLATE_EMAIL["garde-collaborateur-rappel"]!;
    const p = LIBELLE_TEMPLATE_EMAIL["garde-collaborateur-reprise"]!;
    expect(a).toContain("offre de priorité");
    expect(a).toContain("heure limite");
    expect(r).toContain("heure limite");
    expect(p).toContain("offre caduque");
    for (const l of [a, r, p]) expect(l).not.toMatch(/fin d'offre|gardée/);
  });
});
