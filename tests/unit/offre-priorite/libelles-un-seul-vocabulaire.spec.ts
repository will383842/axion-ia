// Lot C : un seul vocabulaire « offre de priorité » dans la console et l'espace apporteur.
// Un test par libellé modifié : aucun de ces écrans ne dit plus « 4 heures ouvrées ».
import { describe, expect, it } from "vitest";
import { TEXTES_DEMANDES } from "@/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes";
import { TEXTES_ENTREPRISES } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/entreprises";
import { CLES_EQUIPE, LIBELLES_INTERRUPTEURS } from "@/server/equipe/interrupteurs";
import { LIBELLE_TEMPLATE_EMAIL } from "@/server/email/outbox-policy";
import { phraseRappelEcran } from "@/lib/equipe/jour-rappel";

const ANCIEN = /4 heures ouvrées|4 h ouvrées|4 heures/i;

describe("Lot C : vocabulaire « offre de priorité »", () => {
  it("B1 : l'en-tête de « Demandes reçues » parle d'offre, plus de 4 heures ouvrées", () => {
    const t = TEXTES_DEMANDES.enteteFenetre;
    expect(t).not.toMatch(ANCIEN);
    expect(t).toContain("offre de priorité");
    expect(t).toContain("Je prends cette demande");
    expect(t).toContain("offre caduque");
  });

  it("B6 : le libellé console de l'ancien régime dit qu'il est remplacé, sa clé reste", () => {
    const l = LIBELLES_INTERRUPTEURS[CLES_EQUIPE.fenetreRappel];
    expect(CLES_EQUIPE.fenetreRappel).toBe("equipe.fenetre_rappel");
    expect(l.nom).toContain("remplacé par l'offre de priorité");
    expect(l.nom).toContain("18 h / 11 h");
    expect(`${l.nom} ${l.allume} ${l.eteint}`).not.toMatch(ANCIEN);
  });

  it("B6 : aucun chiffre d'heures promis au client dans la phrase de l'écran de réussite", () => {
    const p = phraseRappelEcran("demain");
    expect(p).not.toMatch(ANCIEN);
    expect(p).not.toMatch(/dans les \d+ ?h/i);
  });

  it("B8 : un seul nom pour la rubrique, l'onglet et le titre", () => {
    expect(TEXTES_ENTREPRISES.ongletDemandes).toBe(TEXTES_DEMANDES.titre);
    expect(TEXTES_ENTREPRISES.demandesTitre).toBe(TEXTES_DEMANDES.titre);
  });

  it("B9 : le journal des e-mails dit « offre de priorité » et « fin d'offre »", () => {
    const a = LIBELLE_TEMPLATE_EMAIL["garde-collaborateur-arrivee"]!;
    const r = LIBELLE_TEMPLATE_EMAIL["garde-collaborateur-rappel"]!;
    expect(a).toContain("offre de priorité");
    expect(a).toContain("fin d'offre");
    expect(r).toContain("fin d'offre");
    for (const l of [a, r]) expect(l).not.toMatch(/heure limite|gardée/);
  });
});
