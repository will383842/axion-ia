// @vitest-environment node
// De bout en bout : lecture en base (lignes + journal des appels) → carte à l'état « essai ». Données fictives.
// Chaque test rougit si l'on retire la correction qu'il garde (limite initiale lue, journal lu, texte neutre).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  journal: [] as Array<Record<string, unknown>>,
  journalPanne: false,
  requetesJournal: 0,
  argsJournal: null as null | { orderBy?: unknown; take?: number },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "g", fenetreRappel: "f" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({ JOB_ID_DEMANDE_VIA_PAGE: "d:" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: async () => h.lignes },
    teamMemberDemandeAppel: {
      findMany: async (args: { orderBy?: unknown; take?: number }) => {
        h.requetesJournal += 1;
        h.argsJournal = args;
        if (h.journalPanne) throw new Error("panne");
        return h.journal;
      },
    },
    submission: {
      findMany: async () => [
        {
          id: "s1",
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactPhone: "0600000000",
          contactEmail: "camille@exemple.invalid",
          details: { ville: "Villefictive", message: "Mon message" },
        },
      ],
    },
    emailLog: { findMany: async () => [] },
    prospectionCompany: { findMany: async () => [] },
  },
}));

import { heureLimiteGarde } from "@/lib/equipe/garde-demande";

import { CarteAppel } from "../appel/CarteAppel";
import type { AppelEspace } from "../appel/contrat-appel";
import { lireDemandesPourEspace } from "../lecture";

// Demande reçue jeudi 17/12/2026 à 16 h 30 (Paris) : limite de départ = vendredi 18/12 à 11 h (Paris).
const RECUE = new Date("2026-12-17T15:30:00Z");
const LIMITE = heureLimiteGarde(RECUE);
const FIN_ESSAI = new Date("2026-12-21T10:00:00Z"); // lundi 11 h : un jour ouvré de plus
const PRIS = new Date("2026-12-18T08:00:00Z");
const ESSAI = new Date("2026-12-18T08:30:00Z"); // avant la limite initiale
const AVANT_LIMITE = new Date(LIMITE.getTime() - 3_600_000);
const APRES_LIMITE = new Date(LIMITE.getTime() + 30 * 60_000);

const ligne = (p: Record<string, unknown> = {}) => ({
  id: "d1",
  submissionId: "s1",
  apporteurId: "a1",
  creeAt: RECUE,
  informe: "avec_coordonnees",
  transmiseAt: RECUE,
  fenetreRappelFinAt: null,
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
  rappelSouhaite: true,
  regime: "appel_v4",
  rappelPersonneIssue: null,
  appelPrisAt: PRIS,
  appelJusquAt: FIN_ESSAI,
  appelContactId: null,
  appelEtat: "essai",
  appelProlongations: 1,
  siretOrigine: null,
  siren: "123456782",
  gardeJusquAt: LIMITE,
  ...p,
});
const rangee = (p: Record<string, unknown> = {}) => ({
  id: "j1",
  demandeId: "d1",
  nature: "essai",
  faitAt: ESSAI,
  remplaceId: null,
  controle: "ok",
  ...p,
});

const SLOT_ESSAI = "ESSAI-LIEN";
async function carte(maintenant: Date): Promise<{ html: string; appel: AppelEspace }> {
  const d = (await lireDemandesPourEspace("a1", maintenant))[0]!;
  const appel = d.appel!;
  const html = renderToStaticMarkup(
    <CarteAppel
      appel={appel}
      creeAt={d.creeAt}
      maintenant={maintenant}
      demandeId={d.id}
      peutAgir
      lienEcrire="mailto:contact@exemple.invalid"
      gesteContact={<button>CONTACT-X</button>}
      gesteEssai={<button>{SLOT_ESSAI}</button>}
      gesteMessage={<button>MESSAGE-X</button>}
    />,
  ).replaceAll("&#x27;", "'");
  return { html, appel };
}

beforeEach(() => {
  h.lignes = [ligne()];
  h.journal = [rangee()];
  h.journalPanne = false;
  h.requetesJournal = 0;
});

describe("après un premier essai : la carte dit jusqu'à quand, et le second essai s'ouvre à la limite initiale", () => {
  it("la limite initiale vient de l'heure de réception (heureLimiteGarde) et vaut la limite posée", async () => {
    const { appel } = await carte(AVANT_LIMITE);
    expect(appel.etat).toBe("essai");
    expect(appel.prolongations).toBe(1);
    expect(appel.finInitiale?.getTime()).toBe(LIMITE.getTime());
  });
  it("avant la limite initiale : phrase du délai repoussé + date du second essai, pas de lien « J'ai essayé »", async () => {
    const { html } = await carte(AVANT_LIMITE);
    expect(html).toContain("Essai noté. Vous avez jusqu'à");
    expect(html).toContain("lundi 11 h");
    expect(html).toContain("Vous pourrez noter un autre essai à partir de");
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("après la limite initiale : le lien du second essai redevient possible", async () => {
    const { html } = await carte(APRES_LIMITE);
    expect(html).toContain("Essai noté. Vous avez jusqu'à");
    expect(html).toContain(SLOT_ESSAI);
  });
  it("à l'heure pile de la limite initiale : pas encore (le second essai doit venir APRÈS)", async () => {
    const { html } = await carte(LIMITE);
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("limite posée différente de celle que donne l'heure de réception : prudence, phrase du délai mais lien fermé", async () => {
    h.lignes = [ligne({ gardeJusquAt: new Date(LIMITE.getTime() + 3_600_000) })];
    const { html, appel } = await carte(APRES_LIMITE);
    expect(appel.finInitiale).toBeNull();
    expect(html).toContain("Essai noté. Vous avez jusqu'à");
    // phrase de repli fixe : jamais de date inventée, jamais une carte muette
    expect(html).toContain("Vous pourrez noter un autre essai plus tard.");
    expect(html).not.toContain("à partir de");
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("limite absente en base : même prudence, la page ne casse pas", async () => {
    h.lignes = [ligne({ gardeJusquAt: null })];
    const { html } = await carte(APRES_LIMITE);
    expect(html).toContain("Essai noté. Vous avez jusqu'à");
    expect(html).toContain("Vous pourrez noter un autre essai plus tard.");
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("premier essai daté APRÈS la limite initiale (incohérent) : lien fermé", async () => {
    h.journal = [rangee({ faitAt: new Date(LIMITE.getTime() + 60_000) })];
    const { html } = await carte(APRES_LIMITE);
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("journal illisible : la page ne casse pas, la phrase du délai reste", async () => {
    h.journalPanne = true;
    const { html } = await carte(AVANT_LIMITE);
    expect(html).toContain("Essai noté. Vous avez jusqu'à");
  });
  it("une seule requête de journal pour toutes les demandes", async () => {
    h.lignes = [ligne(), ligne({ id: "d2" }), ligne({ id: "d3" })];
    await lireDemandesPourEspace("a1", AVANT_LIMITE);
    expect(h.requetesJournal).toBe(1);
  });
  it("ligne du journal remplacée : écartée (seule la ligne qui la remplace compte)", async () => {
    // j0 (bien datée) est remplacée par j1, datée après la limite : seul j1 compte, donc incohérent, lien fermé.
    h.journal = [
      rangee({ id: "j0", faitAt: ESSAI }),
      rangee({ id: "j1", faitAt: new Date(LIMITE.getTime() + 60_000), remplaceId: "j0" }),
    ];
    const { html } = await carte(APRES_LIMITE);
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it("ligne non retenue par le contrôle : écartée", async () => {
    h.journal = [
      rangee({ id: "j0", faitAt: ESSAI, controle: "non_retenue" }),
      rangee({ id: "j1", faitAt: new Date(LIMITE.getTime() + 60_000) }),
    ];
    const { html } = await carte(APRES_LIMITE);
    expect(html).not.toContain(SLOT_ESSAI);
  });
  it.each(["refus", "annulee", "invalide", "a_controler", "doute", "coherent", "rejete"])(
    "contrôle « %s » : seule la valeur exacte « non_retenue » écarte, la ligne compte encore",
    async (controle) => {
      // Même montage que « non retenue » ci-dessus : si j0 est écartée, seul j1 (après la limite) reste et le lien se ferme.
      h.journal = [
        rangee({ id: "j0", faitAt: ESSAI, controle }),
        rangee({ id: "j1", faitAt: new Date(LIMITE.getTime() + 60_000) }),
      ];
      const { html } = await carte(APRES_LIMITE);
      expect(html).toContain(SLOT_ESSAI);
    },
  );
  it("journal lu du plus récent au plus ancien, et le résultat affiché ne dépend pas de l'ordre des lignes", async () => {
    h.journal = [rangee({ id: "j0", faitAt: ESSAI })];
    await carte(APRES_LIMITE);
    expect(h.argsJournal?.orderBy).toEqual({ faitAt: "desc" });
    const tard = rangee({ id: "j1", faitAt: new Date(ESSAI.getTime() + 60_000) });
    const tot = rangee({ id: "j0", faitAt: ESSAI });
    h.journal = [tard, tot];
    const a = (await carte(APRES_LIMITE)).html;
    h.journal = [tot, tard];
    const b = (await carte(APRES_LIMITE)).html;
    expect(a).toBe(b);
  });
  it("sans ces écarts, la même ligne bien datée laisse le lien ouvert (preuve que les deux tests ci-dessus testent l'écart)", async () => {
    h.journal = [rangee({ id: "j0", faitAt: ESSAI })];
    const { html } = await carte(APRES_LIMITE);
    expect(html).toContain(SLOT_ESSAI);
  });
  it("les coordonnées ne sortent pas à l'heure pile de la fin, ni après une reprise", async () => {
    const pile = await carte(FIN_ESSAI);
    expect(pile.appel.coordonnees).toBeNull();
    expect(pile.html).not.toContain("06 00 00 00 00");
    h.lignes = [ligne({ repriseAt: PRIS })];
    const reprise = await carte(AVANT_LIMITE);
    expect(reprise.appel.coordonnees).toBeNull();
    expect(reprise.html).not.toContain("0600000000");
  });
});

describe("contact déjà noté", () => {
  it("lu dans le journal : état « contact », coordonnées visibles (règle unique), masquées après une reprise", async () => {
    h.lignes = [ligne({ appelContactId: "c1", appelEtat: "option", appelProlongations: null })];
    h.journal = [rangee({ id: "c1", nature: "contact", faitAt: PRIS })];
    const { html, appel } = await carte(AVANT_LIMITE);
    expect(appel.etat).toBe("contact");
    expect(html).toContain("Client appelé");
    expect(html).toContain("Atelier Démo");
    expect(html).toContain("06 00 00 00 00");
    h.lignes = [
      ligne({
        appelContactId: "c1",
        appelEtat: "option",
        appelProlongations: null,
        repriseAt: PRIS,
      }),
    ];
    const reprise = await carte(AVANT_LIMITE);
    expect(reprise.html).not.toContain("Atelier Démo");
    expect(reprise.html).not.toContain("06 00 00 00 00");
  });
  it("journal muet : texte neutre, jamais celui de la reprise par l'équipe", async () => {
    h.lignes = [ligne({ appelContactId: "c1", appelEtat: "option", appelProlongations: null })];
    h.journal = [];
    const { html } = await carte(AVANT_LIMITE);
    expect(html).toContain("C'est noté. Axion-IA.com regarde cette demande.");
    expect(html).not.toContain("Axion-IA.com s'occupe de cette demande.");
    expect(html).not.toContain("Atelier Démo");
  });
});
