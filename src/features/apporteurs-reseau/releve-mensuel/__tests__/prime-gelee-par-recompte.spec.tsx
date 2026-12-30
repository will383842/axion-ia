// Prime gelée par un recompte : le relevé dit les mots de « Mes commissions », jamais « en litige ».
// Un relevé déjà émis n'est ni recalculé ni changé d'empreinte. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { texteEtat } from "@/app/apporteur/dossier/[id]/[jeton]/mes-commissions/textes";

import { calculerReleve } from "../calcul";
import { empreinteContenu, empreinteControle } from "../empreinte";
import { textesDuReleve } from "../pdf";
import type { CommissionLue, ContenuReleveV1 } from "../types";
import { commission } from "./fixtures";

const h = vi.hoisted(() => ({
  ligne: null as Record<string, unknown> | null,
  ecritures: vi.fn(),
  pdf: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    releveMensuelApporteur: {
      findUnique: async () => h.ligne,
      update: h.ecritures,
      updateMany: h.ecritures,
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ uploadToR2: h.pdf }));

import { recalculerReleve } from "../preparation";

const PREPARATION = new Date("2026-11-02T08:00:00Z");
const calcul = (c: CommissionLue) =>
  calculerReleve({ periode: "2026-10", preparationAt: PREPARATION, commissions: [c], pieces: [] })
    .contenu;

const gelee = (geleeParRecompte: boolean, activite = "prime_challenge") =>
  commission({
    activite,
    autofactureNumero: null,
    autofactureEmiseAt: null,
    litigeDepuis: new Date("2026-10-20T10:00:00Z"),
    geleeParRecompte,
  });

const texte = (c: ContenuReleveV1) =>
  textesDuReleve(c, { numero: "REL-2026-10-0001", destinataire: "Personne Fictive" }).join("\n");

const PHRASE = texteEtat("suspendue_recompte", {
  facture: null,
  factureLe: null,
  echeanceLe: null,
  verseeLe: null,
  avoir: null,
  montant: null,
})!;

beforeEach(() => vi.clearAllMocks());

describe("prime gelée dans le relevé", () => {
  it("par un recompte : les mots de l'espace, pas « en litige »", () => {
    const t = texte(calcul(gelee(true)));
    expect(t).toContain(PHRASE);
    expect(t).not.toContain("litige");
  });

  it.each([
    ["une prime contestée", gelee(false)],
    ["une commission ordinaire", gelee(true, "formation")],
  ])("%s reste « en litige »", (_cas, c) => {
    const t = texte(calcul(c));
    expect(t).toContain("en litige");
    expect(t).not.toContain(PHRASE);
  });

  it("paiement du client rejeté par la banque : dit tel quel, jamais « en litige »", () => {
    const t = texte(calcul({ ...gelee(false, "formation"), rejetBancaire: true }));
    expect(t).toContain("suspendue, le paiement du client n'a pas abouti");
    expect(t).not.toContain("litige");
  });

  it("aucun montant ne change, seul le statut indicatif diffère", () => {
    const avant = calcul(gelee(false));
    const apres = calcul(gelee(true));
    const sansStatut = (c: ContenuReleveV1) =>
      JSON.stringify(c).replace(/"(litige|suspendue_recompte)"/g, '"x"');
    expect(sansStatut(apres)).toBe(sansStatut(avant));
  });
});

describe("relevé déjà émis (contenu figé « en litige »)", () => {
  const emis = () => calcul(gelee(false));

  it("l'empreinte de contrôle (envoi, rectificatif) est la même après le changement", () => {
    expect(empreinteControle(calcul(gelee(true)))).toBe(empreinteControle(emis()));
  });

  it.each(["envoye", "echec"])(
    "statut « %s » : jamais recalculé, rien n'est écrit, l'empreinte reste",
    async (statut) => {
      const contenu = emis();
      const empreinte = empreinteContenu(contenu);
      h.ligne = { id: "r1", statut, periode: "2026-10", rang: 0, empreinteSha256: empreinte };
      expect(await recalculerReleve("r1", PREPARATION)).toBe("non_modifiable");
      expect(h.ecritures).not.toHaveBeenCalled();
      expect(h.pdf).not.toHaveBeenCalled();
      expect(empreinteContenu(structuredClone(contenu))).toBe(empreinte);
      expect(texte(contenu)).toContain("en litige");
    },
  );
});
