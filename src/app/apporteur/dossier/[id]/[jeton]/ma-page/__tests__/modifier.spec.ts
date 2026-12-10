/**
 * @vitest-environment node
 */
// Lot 7 : « Demander une modification ». Lien du dossier revérifié ; la fiche vient du DOSSIER du lien, jamais du formulaire.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  dossier: vi.fn(),
  demandable: vi.fn(),
  v2: vi.fn(),
  demander: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({ maPageV2Active: m.v2 }));
vi.mock("@/server/equipe/modification/demander", () => ({ demanderModification: m.demander }));

import { demanderModificationAction } from "../actions-modifier";

const ID = "33333333-3333-4333-8333-333333333333";
const base = `/apporteur/dossier/${ID}/jeton/ma-page`;

function form(extra: Record<string, string | string[]> = {}): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", "jeton");
  fd.set("nature", "mot");
  fd.set("demande", "Un mot à changer dans ma présentation.");
  fd.append("sections", "presentation");
  for (const [k, v] of Object.entries(extra)) {
    fd.delete(k);
    for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  }
  return fd;
}
async function va(fd: FormData): Promise<string> {
  try {
    await demanderModificationAction(fd);
  } catch (e) {
    return String((e as Error).message).replace("REDIRECT:", "");
  }
  return "";
}

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
  m.demandable.mockResolvedValue(true);
  m.v2.mockResolvedValue(true);
  m.demander.mockResolvedValue({ ok: true, id: "c1", photo: false });
});

describe("demanderModificationAction (lot 7)", () => {
  it("lien faux : retour à Ma page, rien demandé", async () => {
    m.dossier.mockResolvedValue(null);
    expect(await va(form())).toBe(base);
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("dossier non signé ou en mode restreint : rien demandé", async () => {
    m.dossier.mockResolvedValue({ id: ID, statut: "envoye", restreint: false });
    expect(await va(form())).toBe(base);
    m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: true });
    expect(await va(form())).toBe(base);
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("aucun IDOR : la fiche est celle du dossier du lien, même si le formulaire en désigne une autre", async () => {
    const fd = form();
    fd.set("memberId", "fiche-d-une-autre-personne");
    fd.set("apporteurId", "dossier-d-une-autre-personne");
    await va(fd);
    expect(m.demander).toHaveBeenCalledTimes(1);
    const arg = m.demander.mock.calls[0]![0];
    expect(arg.apporteurId).toBe(ID);
    expect(JSON.stringify(arg)).not.toContain("autre-personne");
    expect(arg).not.toHaveProperty("memberId");
  });

  it("succès : retour à l'écran avec le message « lancée », sans le texte dans l'adresse", async () => {
    const r = await va(form());
    expect(r).toBe(`${base}/modifier?modification=lancee`);
    expect(r).not.toContain("mot");
  });

  it("refus connus : limite, attente, invalide", async () => {
    for (const motif of ["limite", "attente", "demande_invalide"]) {
      m.demander.mockResolvedValue({ ok: false, motif });
      const r = await va(form());
      expect(r).toContain("/modifier?modification=");
    }
    m.demander.mockResolvedValue({ ok: false, motif: "pas_en_ligne" });
    expect(await va(form())).toBe(base);
  });

  it("photo : l'aide existante, rien n'est demandé au chef", async () => {
    const r = await va(form({ nature: "photo" }));
    expect(r).toBe(`/apporteur/dossier/${ID}/jeton/aide?sujet=page`);
    expect(m.demander).not.toHaveBeenCalled();
  });
});
