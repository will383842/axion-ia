import { describe, expect, it } from "vitest";

import { moyenneAgregee, restituerPresence, SEUIL_AGREGAT } from "../agregats";
import { construirePerimetre } from "../perimetre-espace-client";
import {
  assemblerPrestations,
  type DevisLu,
  type MissionLue,
  type ProjetLu,
  type SessionLue,
  type SourcesPrestations,
} from "../vue-prestations";
import {
  A,
  APRES,
  AVANT,
  B,
  FUSION_D,
  FUSION_F,
  inscription,
  INSCRIPTIONS,
  INTER,
  INTRA_A,
  type SessionJeu,
} from "./jeu-d-essai.spec-util";

const P_A = construirePerimetre(A, [], null, [])!;
const P_B = construirePerimetre(B, [], null, [])!;

describe("seuil d'agrégat", () => {
  it("4 valeurs : rien ; 5 : la moyenne", () => {
    expect(SEUIL_AGREGAT).toBe(5);
    expect(moyenneAgregee([1, 2, 3, 4])).toEqual({ publiable: false });
    expect(moyenneAgregee([1, 2, 3, 4, 5])).toEqual({ publiable: true, moyenne: 3 });
  });

  it("5 inscrits dont 4 mesurés : rien", () => {
    expect(moyenneAgregee([80, 80, 80, 80, null])).toEqual({ publiable: false });
  });

  it("présence : phrase seule sous le seuil, taux au-dessus, rien avant la fin", () => {
    expect(restituerPresence("realisee", [100, 0])).toEqual({
      phrase: "Formation réalisée",
      tauxPct: null,
    });
    expect(restituerPresence("realisee", [100, 100, 100, 100, 50])?.tauxPct).toBe(90);
    expect(restituerPresence("en_cours", [100, 100, 100, 100, 50])).toBeNull();
  });
});

const VIDE: SourcesPrestations = {
  projets: [],
  devis: [],
  sessions: [],
  missions: [],
  contratsCoaching: [],
};

const projet = (id: string, plus: Partial<ProjetLu> = {}): ProjetLu => ({
  id,
  numero: `PRJ-${id}`,
  clientId: "A",
  createdAt: AVANT,
  statut: "ouvert",
  activite: null,
  typeSuivi: null,
  ...plus,
});

const devis = (id: string, plus: Partial<DevisLu> = {}): DevisLu => ({
  id,
  numero: `DEV-${id}`,
  clientId: "A",
  createdAt: AVANT,
  statut: "envoye",
  activite: null,
  journeeIa: false,
  livreAt: null,
  projetId: null,
  ...plus,
});

const session = (s: SessionJeu, plus: Partial<SessionLue> = {}): SessionLue => ({
  id: s.id,
  numero: `SES-${s.id}`,
  clientId: s.clientId,
  interEntreprises: s.interEntreprises,
  createdAt: s.createdAt,
  projetId: null,
  devisId: null,
  statut: "realisee",
  dateDebut: AVANT,
  dateFin: AVANT,
  inscriptions: INSCRIPTIONS.filter((i) => i.sessionId === s.id),
  ...plus,
});

const mission = (id: string, plus: Partial<MissionLue> = {}): MissionLue => ({
  id,
  numero: `MIS-${id}`,
  clientId: "A",
  createdAt: AVANT,
  devisId: null,
  statut: "planifiee",
  dateDebut: APRES,
  dateFin: APRES,
  ...plus,
});

describe("vue prestation", () => {
  it("session inter : chaque entreprise ne compte que ses inscrits", () => {
    const sources = { ...VIDE, sessions: [session(INTER)] };
    expect(assemblerPrestations(P_A, "responsable", sources)[0]!.sessions[0]!.nbInscrits).toBe(3);
    expect(assemblerPrestations(P_B, "responsable", sources)[0]!.sessions[0]!.nbInscrits).toBe(1);
  });

  it("session inter sans inscrit de l'entreprise, même portée par elle : absente", () => {
    const inscriptions = INSCRIPTIONS.filter((i) => i.id === "inter-b");
    const sources = { ...VIDE, sessions: [session(INTER, { inscriptions })] };
    expect(assemblerPrestations(P_A, "responsable", sources)).toEqual([]);
  });

  it("le seuil porte sur les inscrits de l'entreprise, pas sur ceux de la session", () => {
    const deA = Array.from({ length: 4 }, (_, n) => inscription(`a${n}`, INTER, "A"));
    const deB = Array.from({ length: 5 }, (_, n) => inscription(`b${n}`, INTER, "B"));
    const sources = { ...VIDE, sessions: [session(INTER, { inscriptions: [...deA, ...deB] })] };
    const presence = (p: typeof P_A) =>
      assemblerPrestations(p, "responsable", sources)[0]!.sessions[0]!.presence;
    expect(presence(P_A)?.tauxPct).toBeNull();
    expect(presence(P_B)?.tauxPct).toBe(100);
  });

  it("le devis et le projet d'une autre entreprise ne passent pas par une session inter", () => {
    const sources: SourcesPrestations = {
      ...VIDE,
      projets: [projet("p", { typeSuivi: "formation" })],
      devis: [devis("d", { projetId: "p" })],
      sessions: [session(INTER, { projetId: "p", devisId: "d" })],
    };
    const [vue, ...reste] = assemblerPrestations(P_B, "responsable", sources);
    expect(reste).toEqual([]);
    expect(vue).toMatchObject({ cle: "session:inter", projet: null, devis: [] });
  });

  it("regroupe par projet, puis par devis, puis par objet", () => {
    const sources: SourcesPrestations = {
      ...VIDE,
      projets: [projet("p", { typeSuivi: "formation" })],
      devis: [
        devis("lie", { projetId: "p", statut: "accepte" }),
        devis("ji", { journeeIa: true, statut: "accepte", activite: "audit" }),
      ],
      sessions: [session(INTRA_A, { devisId: "lie" })],
      missions: [mission("m1", { devisId: "ji" }), mission("m2")],
      contratsCoaching: [{ id: "c", numero: "COA-c", clientId: "A", createdAt: AVANT }],
    };
    const vues = assemblerPrestations(P_A, "responsable", sources);
    expect(Object.fromEntries(vues.map((v) => [v.cle, [v.type, v.etape]]))).toEqual({
      "projet:p": ["formation", "terminee"],
      "devis:ji": ["journee_ia", "accepte"],
      "mission:m2": ["audit", "accepte"],
      "coaching:c": ["coaching", "accepte"],
    });
    expect(vues.find((v) => v.cle === "projet:p")!.sessions).toHaveLength(1);
  });

  it("un projet sans objet visible reste interne", () => {
    const sources = {
      ...VIDE,
      projets: [projet("p")],
      devis: [devis("b", { projetId: "p", statut: "brouillon" })],
    };
    expect(assemblerPrestations(P_A, "responsable", sources)).toEqual([]);
  });

  it.each([
    ["absorbée sans SIREN", FUSION_D, "projet-venu-de-d"],
    ["admise mais ancienne fiche de particulier", FUSION_F, "projet-venu-de-f"],
  ])("un projet venu d'une fiche %s n'est pas montré", (_cas, f, projetId) => {
    const p = construirePerimetre(A, [f], null, [])!;
    const sources = {
      ...VIDE,
      projets: [projet(projetId)],
      sessions: [session(INTRA_A, { projetId })],
    };
    expect(assemblerPrestations(p, "responsable", sources)[0]).toMatchObject({
      cle: "session:intra-a",
      projet: null,
    });
  });

  it("le Lecteur ne reçoit pas les devis, la Facturation pas la présence", () => {
    const sources = {
      ...VIDE,
      devis: [devis("d", { statut: "accepte" })],
      sessions: [session(INTRA_A, { devisId: "d" })],
    };
    const lecteur = assemblerPrestations(P_A, "lecteur", sources)[0]!;
    expect(lecteur.devis).toEqual([]);
    expect(lecteur.sessions[0]!.presence).not.toBeNull();
    const facturation = assemblerPrestations(P_A, "facturation", sources)[0]!;
    expect(facturation.devis).toHaveLength(1);
    expect(facturation.sessions[0]!.presence).toBeNull();
  });
});
