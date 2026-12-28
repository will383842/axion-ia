import { describe, expect, it, vi } from "vitest";

// Stagiaires informés avant toutes les sessions du jeu : la borne a ses propres tests.
vi.mock("../information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2026-01-01"),
}));

import {
  moyenneAgregee,
  restituerPresence,
  restituerSatisfaction,
  SEUIL_AGREGAT,
  type LigneFigee,
} from "../agregats";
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
  E,
  FUSION_C,
  FUSION_D,
  FUSION_F,
  inscription,
  INSCRIPTIONS,
  INTER,
  INTRA_A,
  INTRA_E_APRES,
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
});

const ligne = (plus: Partial<LigneFigee> = {}): LigneFigee => ({
  clientId: "A",
  presencePct: 87,
  presenceEffectif: 6,
  satisfactionDixiemes: 43,
  satisfactionEffectif: 5,
  publieLe: APRES,
  ...plus,
});

describe("chiffres figés", () => {
  it("publiés : ceux de la ligne, sans calcul", () => {
    expect(restituerPresence("realisee", ligne())).toEqual({
      phrase: "Formation réalisée",
      taux: { valeur: 87, effectif: 6 },
    });
    expect(restituerSatisfaction("realisee", ligne())).toEqual({ valeur: 4.3, effectif: 5 });
  });

  it("pas encore publiés : la phrase seule, et rien sur la satisfaction", () => {
    expect(restituerPresence("realisee", null)).toEqual({
      phrase: "Formation réalisée",
      taux: null,
    });
    expect(restituerSatisfaction("realisee", null)).toBeUndefined();
  });

  it("masqués : aucun chiffre, et la satisfaction le dit", () => {
    const masquee = ligne({
      presencePct: null,
      presenceEffectif: null,
      satisfactionDixiemes: null,
      satisfactionEffectif: null,
    });
    expect(restituerPresence("realisee", masquee)?.taux).toBeNull();
    expect(restituerSatisfaction("realisee", masquee)).toBeNull();
    // Une ligne fautive, sous le seuil, ne passe pas non plus.
    const fautive = ligne({ presenceEffectif: 4, satisfactionEffectif: 4 });
    expect(restituerPresence("realisee", fautive)?.taux).toBeNull();
    expect(restituerSatisfaction("realisee", fautive)).toBeNull();
  });

  it.each(["planifiee", "en_cours", "annulee", "reportee"])("session %s : rien", (statut) => {
    expect(restituerPresence(statut, ligne())).toBeNull();
    expect(restituerSatisfaction(statut, ligne())).toBeUndefined();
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
  restitutions: [],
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

  it("chaque entreprise ne lit que sa ligne figée ; les taux des inscrits n'y font rien", () => {
    const restitutions = [ligne(), ligne({ clientId: "B", presencePct: 60 })];
    const inscriptions = Array.from({ length: 6 }, (_, n) => inscription(`a${n}`, INTER, "A"));
    const sources = (plus: Partial<SessionLue>) => ({ ...VIDE, sessions: [session(INTER, plus)] });
    const taux = (p: typeof P_A, plus: Partial<SessionLue>) =>
      assemblerPrestations(p, "lecteur", sources(plus))[0]!.sessions[0]!.presence?.taux ?? null;
    expect(taux(P_A, { restitutions })?.valeur).toBe(87);
    expect(taux(P_B, { restitutions })?.valeur).toBe(60);
    expect(taux(P_A, { restitutions: restitutions.slice(1) })).toBeNull();
    expect(taux(P_A, { inscriptions })).toBeNull();
  });

  it("deux lignes dans le périmètre (fiches fusionnées) : aucun chiffre", () => {
    const p = construirePerimetre(A, [FUSION_C], null, [])!;
    const de = (restitutions: LigneFigee[]) =>
      assemblerPrestations(p, "lecteur", {
        ...VIDE,
        sessions: [session(INTRA_A, { restitutions })],
      })[0]!.sessions[0]!;
    expect(de([ligne({ clientId: "C" })]).presence?.taux?.valeur).toBe(87);
    const deux = de([ligne(), ligne({ clientId: "C" })]);
    expect(deux.presence?.taux).toBeNull();
    expect(deux.satisfaction).toBeUndefined();
  });

  it("ligne publiée avant que la fiche soit cette entreprise : aucun chiffre", () => {
    const p = construirePerimetre(E, [], null, [])!;
    const de = (publieLe: Date) =>
      assemblerPrestations(p, "lecteur", {
        ...VIDE,
        sessions: [session(INTRA_E_APRES, { restitutions: [ligne({ clientId: "E", publieLe })] })],
      })[0]!.sessions[0]!.presence?.taux ?? null;
    expect(de(AVANT)).toBeNull();
    expect(de(APRES)?.valeur).toBe(87);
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
      sessions: [session(INTRA_A, { devisId: "d", restitutions: [ligne()] })],
    };
    const lecteur = assemblerPrestations(P_A, "lecteur", sources)[0]!;
    expect(lecteur.devis).toEqual([]);
    expect(lecteur.sessions[0]!.presence).not.toBeNull();
    const facturation = assemblerPrestations(P_A, "facturation", sources)[0]!;
    expect(facturation.devis).toHaveLength(1);
    expect(facturation.sessions[0]!.presence).toBeNull();
    expect(facturation.sessions[0]!.satisfaction).toBeUndefined();
  });
});
