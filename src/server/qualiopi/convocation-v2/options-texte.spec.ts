/** Convocation et livret produits au bouton ou par le worker : le même texte que l'envoi. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  setting: { findUnique: vi.fn() },
  trainingSession: { findUnique: vi.fn() },
  enrollment: { findUnique: vi.fn() },
  documentGenere: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: base }));

import { avecTexteConvocation } from "./options-texte";
import { MARQUE_TEXTE_V2 } from "./pieces";

const CONVOCATION = { type: "convocation", enrollmentId: "enr-1" } as const;
const LIVRET = { type: "livret_accueil", sessionId: "sess-1" } as const;
const V2 = { versionTexte: 2, metadata: { [MARQUE_TEXTE_V2]: true } };

const etat = (value: string | null) =>
  base.setting.findUnique.mockResolvedValue(value === null ? null : { value: { etat: value } });

const inscription = (inscriptionTest: boolean, sessionTest: boolean) =>
  base.enrollment.findUnique.mockResolvedValue({
    estTestInterne: inscriptionTest,
    session: { estTestInterne: sessionTest },
    sessionId: "sess-1",
    traineeId: "sta-1",
  });

beforeEach(() => {
  vi.resetAllMocks();
  base.documentGenere.findFirst.mockResolvedValue(null);
  inscription(false, false);
  base.trainingSession.findUnique.mockResolvedValue({ estTestInterne: false });
});

describe("avecTexteConvocation", () => {
  it.each([null, "eteint"])(
    "éteint (%s) : options inchangées, rien d'autre n'est lu",
    async (v) => {
      etat(v);
      const opts = { rectificationMotif: "Horaires corrigés" };
      expect(await avecTexteConvocation(CONVOCATION, opts)).toEqual(opts);
      expect(await avecTexteConvocation(LIVRET, {})).toEqual({});
      expect(base.enrollment.findUnique).not.toHaveBeenCalled();
      expect(base.trainingSession.findUnique).not.toHaveBeenCalled();
      expect(base.documentGenere.findFirst).not.toHaveBeenCalled();
    },
  );

  it("actif, première pièce : texte v2 et marque", async () => {
    etat("actif");
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual(V2);
    expect(await avecTexteConvocation(LIVRET, {})).toEqual(V2);
  });

  it("actif : le motif et les métadonnées de l'appelant sont gardés", async () => {
    etat("actif");
    const opts = { rectificationMotif: "Horaires corrigés", metadata: { genereParWorker: true } };
    expect(await avecTexteConvocation(CONVOCATION, opts)).toEqual({
      rectificationMotif: "Horaires corrigés",
      versionTexte: 2,
      metadata: { genereParWorker: true, [MARQUE_TEXTE_V2]: true },
    });
  });

  it("une rectification passe au texte v2 même si l'original est en v1", async () => {
    etat("actif");
    base.documentGenere.findFirst.mockResolvedValue({ metadata: {} });
    const rendu = await avecTexteConvocation(CONVOCATION, { rectificationMotif: "Mise à jour" });
    expect(rendu.versionTexte).toBe(2);
  });

  it("un duplicata garde le texte de son original, v1 ou v2", async () => {
    etat("actif");
    base.documentGenere.findFirst.mockResolvedValue({ metadata: null });
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual({});
    expect(await avecTexteConvocation(LIVRET, {})).toEqual({});
    base.documentGenere.findFirst.mockResolvedValue({ metadata: { [MARQUE_TEXTE_V2]: true } });
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual(V2);
  });

  it("l'original cherché est celui du stagiaire, ni annulé ni copie", async () => {
    etat("actif");
    await avecTexteConvocation(CONVOCATION, {});
    expect(base.documentGenere.findFirst.mock.calls[0]![0].where).toEqual({
      type: "convocation",
      sessionId: "sess-1",
      traineeId: "sta-1",
      annuleeAt: null,
      estCopie: false,
    });
  });

  it("essai : seulement le banc d'essai (inscription ou session)", async () => {
    etat("essai");
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual({});
    expect(await avecTexteConvocation(LIVRET, {})).toEqual({});
    inscription(true, false);
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual(V2);
    inscription(false, true);
    expect(await avecTexteConvocation(CONVOCATION, {})).toEqual(V2);
    base.trainingSession.findUnique.mockResolvedValue({ estTestInterne: true });
    expect(await avecTexteConvocation(LIVRET, {})).toEqual(V2);
  });
});
