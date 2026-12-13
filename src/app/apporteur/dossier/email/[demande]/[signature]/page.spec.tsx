/**
 * @vitest-environment node
 *
 * Lot 3 du changement d'e-mail : la page des liens. Le cœur de lecture (`lireLienEmail`) et les liens signés sont
 * les VRAIS ; la base est un double. Afficher la page n'écrit RIEN. Lien rejoué, expiré, mal signé, interrupteur
 * éteint, ligne neutralisée : la MÊME réponse neutre, sans formulaire.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DEMANDE = "9f1c2b3a-4d5e-4f60-8a7b-1c2d3e4f5a6b";
const APPORTEUR = "33333333-3333-4333-8333-333333333333";
const HEURE = 3_600_000;
const JOUR = 24 * HEURE;

vi.hoisted(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-auth-plus-de-trente-deux-caracteres";
});

const h = vi.hoisted(() => ({
  ligne: null as Record<string, unknown> | null,
  lectures: 0,
  ecritures: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const ecrit = (nom: string) => async () => {
    h.ecritures.push(nom);
    return { count: 0 };
  };
  return {
    prisma: {
      apporteurChangementEmail: {
        findUnique: async () => {
          h.lectures += 1;
          return h.ligne;
        },
        updateMany: ecrit("updateMany"),
        create: ecrit("create"),
      },
      $transaction: ecrit("$transaction"),
    },
  };
});
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => null,
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/destinataires-internes", () => ({ destinataireAlertesInternes: () => null }));
vi.mock("@/lib/email/templates/apporteur-coordonnees", () => ({
  masquerAdresse: (v: string) => v,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ retraitDe: async () => null }));
vi.mock("@/features/apporteurs-reseau/jeton", () => ({ urlDossier: () => null }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import {
  lienConfirmerChangementEmail,
  lienOpposerChangementEmail,
} from "@/features/apporteurs-reseau/jeton-changement-email";

import PageLienEmail from "./page";

const EMPREINTES = {
  demandeId: DEMANDE,
  apporteurId: APPORTEUR,
  ancienEmailHash: "a".repeat(64),
  nouvelEmailHash: "b".repeat(64),
};

const signatureDe = (lien: string | null) => lien!.split("/").pop()!;

function poser(over: Record<string, unknown> = {}) {
  const demandeeAt = new Date(Date.now() - HEURE);
  h.ligne = {
    id: DEMANDE,
    apporteurId: APPORTEUR,
    statut: "a_confirmer",
    ancienEmailHash: EMPREINTES.ancienEmailHash,
    nouvelEmailHash: EMPREINTES.nouvelEmailHash,
    nouveauMasque: "n***@exemple.invalid",
    adresseDejaPrise: false,
    demandeeAt,
    confirmeeAt: null,
    ...over,
  };
  return demandeeAt;
}

const rendre = async (signature: string) =>
  renderToStaticMarkup(
    await PageLienEmail({ params: Promise.resolve({ demande: DEMANDE, signature }) }),
  ).replace(/&#x27;/g, "'");

const sigConfirmer = (demandeeAt: Date) =>
  signatureDe(lienConfirmerChangementEmail(EMPREINTES, demandeeAt));
const sigOpposer = () => signatureDe(lienOpposerChangementEmail(EMPREINTES));

beforeEach(() => {
  h.ligne = null;
  h.lectures = 0;
  h.ecritures = [];
  process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
});

function neutre(html: string) {
  expect(html).toContain("Ce lien n'est plus valable.");
  expect(html).not.toContain("<form");
  expect(html).not.toContain("n***@");
}

describe("page des liens de changement d'e-mail", () => {
  it("lien « confirmer » valide : bouton, adresse masquée, AUCUNE écriture à l'affichage", async () => {
    const quand = poser();
    const html = await rendre(sigConfirmer(quand));
    expect(html).toContain("Confirmer cette adresse");
    expect(html).toContain("n***@exemple.invalid");
    expect(html).toContain('name="signature"');
    expect(h.ecritures).toEqual([]);
  });

  it("lien « Ce n'est pas moi » valide, demande en attente : bouton d'opposition", async () => {
    poser();
    const html = await rendre(sigOpposer());
    expect(html).toContain("Ce n'est pas moi");
    expect(html).not.toContain("Confirmer cette adresse");
    expect(h.ecritures).toEqual([]);
  });

  it("retour en arrière : demande confirmée il y a 2 jours, lien d'opposition encore valable", async () => {
    poser({ statut: "confirmee", confirmeeAt: new Date(Date.now() - 2 * JOUR) });
    expect(await rendre(sigOpposer())).toContain("Ce n'est pas moi");
  });

  it("opposition tardive : confirmée il y a 8 jours → bouton encore proposé (30 jours) ; 31 jours → neutre", async () => {
    poser({ statut: "confirmee", confirmeeAt: new Date(Date.now() - 8 * JOUR) });
    expect(await rendre(sigOpposer())).toContain("Ce n'est pas moi");
    poser({ statut: "confirmee", confirmeeAt: new Date(Date.now() - 31 * JOUR) });
    neutre(await rendre(sigOpposer()));
  });

  it.each(["remplacee", "annulee", "expiree", "abandonnee"])(
    "demande %s depuis peu : le bouton « Ce n'est pas moi » reste affiché (30 jours)",
    async (statut) => {
      poser({ statut, demandeeAt: new Date(Date.now() - 3 * JOUR) });
      expect(await rendre(sigOpposer())).toContain("Ce n'est pas moi");
    },
  );

  it("opposition déjà faite : rejeu, bouton affiché (réponse inoffensive)", async () => {
    poser({
      statut: "opposee",
      opposeeAt: new Date(Date.now() - 40 * JOUR),
      demandeeAt: new Date(Date.now() - 60 * JOUR),
    });
    expect(await rendre(sigOpposer())).toContain("Ce n'est pas moi");
  });

  it("lien rejoué (demande déjà confirmée) : le lien « confirmer » est neutre", async () => {
    const quand = poser({ statut: "confirmee", confirmeeAt: new Date() });
    neutre(await rendre(sigConfirmer(quand)));
  });

  it("lien expiré (24 h passées) : neutre", async () => {
    const quand = poser({ demandeeAt: new Date(Date.now() - 25 * HEURE) });
    neutre(await rendre(sigConfirmer(quand)));
  });

  it("signature mal formée ou d'une autre demande : neutre", async () => {
    const quand = poser();
    neutre(await rendre("x"));
    neutre(await rendre(sigConfirmer(quand).slice(0, -3) + "AAA"));
  });

  it("empreinte de la ligne modifiée : la signature ne valide plus", async () => {
    const quand = poser();
    const sig = sigConfirmer(quand);
    poser({ nouvelEmailHash: "c".repeat(64) });
    neutre(await rendre(sig));
  });

  it("adresse déjà prise ou ligne neutralisée : neutre", async () => {
    const quand = poser({ adresseDejaPrise: true });
    neutre(await rendre(sigConfirmer(quand)));
    poser({ ancienEmailHash: null, nouvelEmailHash: null });
    neutre(await rendre(sigOpposer()));
  });

  it("demande inconnue : neutre", async () => {
    h.ligne = null;
    neutre(await rendre(sigOpposer()));
  });

  it("interrupteur éteint : « confirmer » neutre, « Ce n'est pas moi » reste ouvert, rien n'est écrit", async () => {
    const quand = poser();
    const sig = sigConfirmer(quand);
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "false";
    neutre(await rendre(sig));
    expect(await rendre(sigOpposer())).toContain("Ce n'est pas moi");
    expect(h.ecritures).toEqual([]);
  });

  it("la page est dynamique, non indexée, référent limité", async () => {
    const m = await import("./page");
    expect(m.dynamic).toBe("force-dynamic");
    expect(m.metadata.robots).toMatchObject({ index: false, follow: false });
    expect(m.metadata.referrer).toBe("same-origin");
  });
});
