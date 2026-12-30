// Contrat terminé, fiche retirée, compte bancaire et attestation au style B. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

const h = vi.hoisted(() => ({
  virements: [] as unknown[],
  pieces: [] as unknown[],
  annonce: null as null | { htCents: number | null; quand: string },
  indisponible: false,
  panne: false,
  gel: false,
  attente: 0,
  demandee: false,
  lus: [] as string[],
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async (q: { where: { id: string } }) => {
        h.lus.push(q.where.id);
        return { resilieAt: new Date("2026-12-31T10:00:00Z") };
      },
    },
    commissionApporteur: {
      count: async (q: { where: { apporteurId: string } }) => {
        h.lus.push(q.where.apporteurId);
        return h.attente;
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async (d: { id: string }) => {
    h.lus.push(d.id);
    if (h.panne) throw new Error("panne");
    return {
      entreprises: [],
      horsEntreprise: [],
      pieces: h.pieces,
      tronque: false,
      virements: h.virements,
      virementsIndisponibles: h.indisponible,
      ...(h.gel ? { virementsGeles: "confirmee" } : {}),
      ...(h.annonce ? { versementMensuel: { auDix: true, resume: [], prochain: h.annonce } } : {}),
    };
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: async () => null,
}));
vi.mock("../compte/lireAvenantsV10", () => ({
  lireAvenantsV10: async (id: string) => {
    h.lus.push(id);
    return { items: [], versionSignee: null };
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  vigilanceDemandeeA: async () => h.demandee,
}));
vi.mock("../../DepotPiece", () => ({
  DepotPiece: (p: { id: string; type: string }) => <li data-depot={p.type} data-de={p.id} />,
}));

const { VueEspaceFermeV10 } = await import("../VueEspaceFermeV10");
const { MonCompteBancaireB } = await import("../../MonCompteBancaireB");
const { TEXTES_BANQUE_V10 } = await import("../textes-v10/fin");
const { lireAttestationB } = await import("../compte/lireAttestationB");
const { AttestationB } = await import("../compte/AttestationB");

const dossier = (id: string, plus: Partial<DossierVue> = {}): DossierVue =>
  ({
    id,
    statut: "resilie",
    restreint: true,
    prenom: `Prenom-${id}`,
    regimeTva: "franchise_293b",
    signeParSocieteAt: new Date("2026-10-08T10:00:00Z"),
    aContratSigne: true,
    pieces: [],
    ...plus,
  }) as DossierVue;

async function rendre(d: DossierVue): Promise<string> {
  const base = `/apporteur/dossier/${d.id}/jeton-${d.id}`;
  return renderToStaticMarkup(
    await VueEspaceFermeV10({
      dossier: d,
      contexte: { mode: "apporteur", id: d.id, jeton: `jeton-${d.id}`, base },
    }),
  );
}

const virement = (htCents: number) => ({
  numero: "AXI-APP-2026-0001",
  factureLe: new Date("2027-01-02T10:00:00Z"),
  echeanceLe: new Date("2027-01-20T10:00:00Z"),
  montants: { htCents, tvaCents: null, ttcCents: htCents },
  regime: "franchise_293b",
});

beforeEach(() => {
  Object.assign(h, {
    virements: [],
    pieces: [],
    annonce: null,
    indisponible: false,
    panne: false,
    gel: false,
    attente: 0,
    demandee: false,
    lus: [],
  });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-05T10:00:00Z"));
  vi.stubEnv("APPORTEUR_MES_COMMISSIONS_ENABLED", "true");
});

describe("contrat terminé", () => {
  it("deux apporteurs : chacun ne lit et ne voit que les siennes", async () => {
    h.virements = [virement(100_000)];
    const a = await rendre(dossier("aaa"));
    expect(new Set(h.lus)).toEqual(new Set(["aaa"]));
    h.lus = [];
    const b = await rendre(dossier("bbb"));
    expect(new Set(h.lus)).toEqual(new Set(["bbb"]));
    expect(a).not.toContain("bbb");
    expect(b).not.toContain("aaa");
    expect(b).toContain('data-de="bbb"');
  });

  it("un versement : montant et date du serveur, la vigilance seule au dépôt", async () => {
    h.virements = [virement(100_000)];
    const html = await rendre(dossier("aaa"));
    expect(html).toContain("Depuis le 31 décembre 2026");
    expect(html.match(/data-taille="geant"/g)).toHaveLength(1);
    expect(html).toContain("au plus tard");
    expect(html).toContain("janvier 2027");
    expect(html).toContain('data-depot="vigilance"');
    expect(html).not.toContain('data-depot="immatriculation"');
    expect(html).toContain("/contrat?dl=1");
    expect(html).toContain("Se déconnecter");
  });

  it("virement gelé : ni montant ni date", async () => {
    h.virements = [virement(100_000)];
    h.gel = true;
    const html = await rendre(dossier("aaa"));
    expect(html).toContain(
      "Vous changez de compte bancaire : vos versements sont en attente de notre réponse.",
    );
    expect(html).not.toContain('data-taille="geant"');
    expect(html).not.toContain("au plus tard");
  });

  it("rien de prévu, puis lecture en panne : jamais « aucun virement » sur une panne", async () => {
    expect(await rendre(dossier("aaa"))).toContain("Aucun virement prévu pour le moment.");
    h.panne = true;
    const html = await rendre(dossier("aaa"));
    expect(html).toContain("information indisponible");
    expect(html).not.toContain("Aucun virement prévu");
  });

  it("attestation attendue : dite, et le dépôt s'ouvre", async () => {
    h.attente = 1;
    const html = await rendre(dossier("aaa"));
    expect(html).toContain("Votre attestation est attendue");
    expect(html).toContain("<details open");
  });

  it("attestation déjà déposée : jamais redemandée", async () => {
    h.attente = 1;
    const pieces = [{ type: "vigilance", statut: "deposee", motif: null, nomFichier: "a.pdf" }];
    const html = await rendre(dossier("aaa", { pieces: pieces as never }));
    expect(html).toContain("Attestation reçue. Nous la vérifions.");
    expect(html).not.toContain("Votre attestation est attendue");
  });

  it("montant en vérification : dit, jamais un blanc", async () => {
    h.virements = [{ ...virement(100_000), montants: null }];
    expect(await rendre(dossier("aaa"))).toContain("En vérification");
  });

  it("versement mensuel : le total du mois, même si la première pièce est en vérification", async () => {
    h.virements = [{ ...virement(100_000), montants: null }];
    h.annonce = { htCents: 250_000, quand: "début février" };
    const html = await rendre(dossier("aaa"));
    expect(html).toMatch(/2\s500,00/);
    expect(html).toContain("début février");
    expect(html).not.toContain("au plus tard");
  });

  it("sans montant à annoncer, l'argent reste dit dû", async () => {
    expect(await rendre(dossier("aaa"))).toContain("Vos commissions restent dues.");
    h.gel = true;
    h.virements = [virement(100_000)];
    expect(await rendre(dossier("aaa"))).toContain("Vos commissions restent dues.");
  });

  it("sans fichier de contrat : aucun lien mort", async () => {
    expect(await rendre(dossier("aaa", { aContratSigne: false }))).not.toContain("/contrat?dl=1");
  });
});

describe("fiche retirée", () => {
  it("les deux pièces, ni contrat, ni commissions, ni lecture d'argent", async () => {
    const html = await rendre(dossier("aaa", { statut: "signe" }));
    expect(html).toContain('data-v10="fiche-retiree"');
    expect(html).toContain('data-depot="vigilance"');
    expect(html).toContain('data-depot="immatriculation"');
    expect(html).not.toContain("/contrat");
    expect(html).not.toContain("mes-commissions");
    expect(h.lus).toEqual([]);
  });
});

describe("compte bancaire", () => {
  const vue = (etat: "normal" | "ferme" | "a-confirmer") => ({
    etat,
    fin4: "4821",
    demandeId: "d1",
  });
  const html = (v: ReturnType<typeof vue>) =>
    renderToStaticMarkup(
      <MonCompteBancaireB id="aaa" jeton="j" vue={v} textes={TEXTES_BANQUE_V10} />,
    );

  it("la fin du compte seulement, et le geste de chaque état", () => {
    expect(html(vue("normal"))).toContain("Changer de compte");
    expect(html(vue("normal"))).toContain("4821");
    expect(html(vue("ferme"))).not.toContain("<button");
    expect(html(vue("ferme"))).toContain("Nous écrire");
    expect(html(vue("a-confirmer"))).toContain("Annuler ma demande");
  });
});

describe("attestation", () => {
  const piece = (statut: string) => [{ type: "vigilance", statut, motif: null }] as never;

  it("chaque état", async () => {
    expect(await lireAttestationB("a", [])).toBeNull();
    h.demandee = true;
    expect(await lireAttestationB("a", [])).toEqual({ genre: "demandee" });
    h.attente = 1;
    const conforme = (expireAt: string) =>
      [
        { type: "vigilance", statut: "conforme", motif: null, expireAt: new Date(expireAt) },
      ] as never;
    // Périmée : à redéposer. Valide (il manque l'immatriculation) : jamais redemandée.
    expect(await lireAttestationB("a", conforme("2026-12-01"))).toEqual({ genre: "bloquee" });
    expect(await lireAttestationB("a", conforme("2027-03-01"))).toBeNull();
    expect(await lireAttestationB("a", piece("deposee"))).toEqual({ genre: "recue" });
    expect((await lireAttestationB("a", piece("a_retransmettre")))?.genre).toBe("renvoyer");
  });

  it("les seuils viennent du code", () => {
    const t = renderToStaticMarkup(<AttestationB etat={{ genre: "demandee" }} />);
    expect(t).toMatch(/4\s000\s€/);
    expect(t).toMatch(/5\s000\s€/);
  });
});

describe("contrat terminé et tout versé", () => {
  it("la page reste : les factures à télécharger et le contrat, aucun montant ni dépôt", async () => {
    h.pieces = [
      { numero: "AXI-APP-2026-0001", genre: "facture", le: new Date("2026-11-15T10:00:00Z") },
      { numero: "AXI-APP-2026-0003", genre: "avoir", le: null },
    ];
    const html = await rendre(dossier("aaa", { solde: true }));
    expect(html).toContain('data-v10="contrat-solde"');
    expect(html).toContain(
      'href="/apporteur/dossier/aaa/jeton-aaa/factures/AXI-APP-2026-0001?dl=1"',
    );
    expect(html).toContain("Facture AXI-APP-2026-0001");
    expect(html).toContain("Avoir AXI-APP-2026-0003");
    expect(html).toContain("/contrat?dl=1");
    expect(html).toContain("Se déconnecter");
    expect(html).not.toContain("data-depot");
    expect(html).not.toContain("au plus tard");
    expect(new Set(h.lus)).toEqual(new Set(["aaa"]));
  });
});
