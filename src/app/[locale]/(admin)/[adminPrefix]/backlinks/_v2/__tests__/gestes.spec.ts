import { describe, expect, it } from "vitest";

import type { PilotageBacklinks, SiteBacklinks } from "@/server/backlinks/schema";
import {
  adresseFiche,
  ecartJours,
  etatControle,
  gestesAFaire,
  jourParis,
  motEcheance,
} from "../gestes";

function site(cle: string, extra: Partial<SiteBacklinks> = {}): SiteBacklinks {
  return {
    cle,
    nom: `Site ${cle}`,
    url: "https://exemple.fr",
    compte: "https://exemple.fr/compte",
    famille: null,
    statut: "en cours",
    rang: null,
    suivi: null,
    axes: ["marque"],
    typeLien: null,
    limites: null,
    dernier: null,
    prochain: null,
    nb: { publies: 0, programmes: 0, brouillons: 0, attente: 0, aFaire: 0, aProuver: 0 },
    alertes: [],
    contenus: [],
    ...extra,
  };
}

const urgente = { niveau: 1 as const, texte: "2 fiche(s) à refaire" };
const suite = (
  qui: "williams" | "site" | "equipe",
  echeance: string | null = null,
  geste = "repondre",
): PilotageBacklinks => ({ controle: null, reponse: null, suite: { geste, qui, echeance } });
const attente = { publies: 0, programmes: 0, brouillons: 0, attente: 1, aFaire: 0, aProuver: 0 };

describe("gestesAFaire", () => {
  it("la suite prime sur l'alerte, qui prime sur l'attente, sinon rien", () => {
    const r = gestesAFaire([
      site("a", { pilotage: suite("site"), alertes: [urgente], nb: attente }),
      site("b", { alertes: [urgente], nb: attente }),
      site("c", { nb: attente }),
      site("d"),
      site("e", { pilotage: suite("equipe") }),
    ]);
    expect(r.site.map((g) => [g.cle, g.phrase])).toEqual([
      ["a", "Répondre au site"],
      ["c", "Attendre la mise en ligne"],
    ]);
    expect(r.williams.map((g) => [g.cle, g.phrase])).toEqual([["b", "2 fiches à refaire"]]);
    expect(r.equipe).toBe(1);
  });

  it("vit avec une ancienne copie et écarte les idées et les sites mis de côté", () => {
    const r = gestesAFaire([
      site("idee", { statut: "pas fait", nb: attente }),
      site("cote", { rang: "ecarte", nb: attente, pilotage: suite("williams") }),
      site("suivi", { statut: "fait", suivi: "oui", alertes: [urgente] }),
      site("idee-suivie", { statut: "pas fait", pilotage: suite("williams") }),
    ]);
    expect(r.williams.map((g) => g.cle)).toEqual(["idee-suivie"]);
    expect(r.site).toEqual([]);
  });

  it("trie par échéance, les sans date à la fin, puis par nom", () => {
    const r = gestesAFaire([
      site("z", { pilotage: suite("williams") }),
      site("b", { pilotage: suite("williams", "2027-01-06") }),
      site("c", { pilotage: suite("williams", "2026-12-31") }),
      site("a", { pilotage: suite("williams") }),
    ]);
    expect(r.williams.map((g) => g.cle)).toEqual(["c", "b", "a", "z"]);
  });

  it("mène au compte, sinon au site, jamais à une adresse non http", () => {
    const g = (extra: Partial<SiteBacklinks>) =>
      gestesAFaire([site("a", { pilotage: suite("williams"), ...extra })]).williams[0]!;
    expect(g({})).toMatchObject({ lien: "https://exemple.fr/compte", surCompte: true });
    expect(g({ compte: null })).toMatchObject({ lien: "https://exemple.fr", surCompte: false });
    expect(g({ compte: "data:x", url: null }).lien).toBeNull();
  });
});

describe("dates", () => {
  it("dit le retard la veille, le jour même et le lendemain", () => {
    expect(motEcheance("2026-12-29", "2026-12-30")).toBe("En retard de 1 jour");
    expect(motEcheance("2026-12-28", "2026-12-30")).toBe("En retard de 2 jours");
    expect(motEcheance("2026-12-30", "2026-12-30")).toBe("Aujourd'hui");
    expect(motEcheance("2026-12-31", "2026-12-30")).toBe("Demain");
    expect(motEcheance("2027-01-06", "2026-12-30")).toBe("Avant le 6 janvier");
    expect(motEcheance(null, "2026-12-30")).toBe("Pas de date limite");
  });

  it("prend le jour de Paris et passe l'année", () => {
    expect(jourParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(jourParis(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
    expect(ecartJours("2026-12-31", "2027-01-01")).toBe(1);
  });
});

describe("contrôle en ligne", () => {
  const c = (enLigne: number, absentes: number, nonVerifiables: number) => ({
    le: "2026-12-30",
    enLigne,
    absentes,
    nonVerifiables,
  });
  const mot = (v: ReturnType<typeof c> | null) => etatControle(v, "2026-12-30").mot;

  it("dit les cinq états", () => {
    expect(mot(c(0, 1, 0))).toBe("Absente");
    expect(mot(c(2, 1, 0))).toBe("1 page absente");
    expect(mot(c(0, 2, 1))).toBe("2 pages absentes");
    expect(mot(c(1, 0, 1))).toBe("En ligne");
    expect(mot(c(0, 0, 1))).toBe("Non vérifiable");
    expect(mot(c(0, 0, 0))).toBe("Pas encore contrôlé");
    expect(mot(null)).toBe("Pas encore contrôlé");
  });

  it("demande de revérifier après 30 jours", () => {
    expect(etatControle(c(1, 0, 0), "2027-01-29").aRevoir).toBe(false);
    expect(etatControle(c(1, 0, 0), "2027-01-30").aRevoir).toBe(true);
  });
});

describe("adresseFiche", () => {
  const contenu = (type: string | null, url: string | null, etat = "publié") => ({
    titre: "t",
    type,
    etat,
    date: null,
    datePrevue: null,
    url,
    image: null,
    axe: null,
    cite: false,
  });

  it("préfère une fiche ou un profil publié, sinon le premier publié", () => {
    const article = contenu("article", "https://exemple.fr/1");
    expect(
      adresseFiche(
        site("a", { contenus: [article, contenu("Profil auteur", "https://exemple.fr/2")] }),
      ),
    ).toBe("https://exemple.fr/2");
    expect(
      adresseFiche(
        site("a", {
          contenus: [contenu("fiche", "https://exemple.fr/3", "programmé"), article],
        }),
      ),
    ).toBe("https://exemple.fr/1");
    expect(adresseFiche(site("a", { contenus: [contenu("fiche", null)] }))).toBeNull();
  });
});
