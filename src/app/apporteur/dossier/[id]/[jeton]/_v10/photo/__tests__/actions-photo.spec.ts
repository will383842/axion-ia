/**
 * @vitest-environment node
 *
 * DS-18 : les actions photo de l'espace. Accès par le lien du dossier SEULEMENT (jeton revérifié, aucun identifiant de
 * photo ni de fiche reçu du client), V10 requis, résultat par liste fermée dans l'adresse, retrait idempotent.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID_B = "7a2d3b4c-5e6f-4071-9b8c-0d1e2f3a4b5c";
const m = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
  dossier: vi.fn(),
  changer: vi.fn(),
  revenir: vi.fn(),
  retirer: vi.fn(),
  v10: vi.fn(() => true),
  limite: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: m.v10,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.limite }));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({
  changerPhotoApporteur: m.changer,
  revenirPhotoPrecedente: m.revenir,
  retirerPhotoParLaPersonne: m.retirer,
}));

import { changerPhotoAction, retirerPhotoAction, revenirPhotoAction } from "../actions-photo";

const DOSSIER = { id: ID_A, statut: "contrat_signe", prenom: "Camille", nom: "X", versionLien: 1 };
const fd = (id: string, jeton: string, extra: Record<string, string | File> = {}) => {
  const f = new FormData();
  f.set("id", id);
  f.set("jeton", jeton);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};
const va = async (p: Promise<unknown>) => {
  try {
    await p;
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};
const photo = () => new File([new Uint8Array([1, 2, 3])], "p.jpg", { type: "image/jpeg" });

beforeEach(() => {
  vi.clearAllMocks();
  m.v10.mockReturnValue(true);
  m.limite.mockResolvedValue({ allowed: true });
  m.dossier.mockImplementation(async (id: string, jeton: string) =>
    id === ID_A && jeton === "jeton-a" ? DOSSIER : null,
  );
});

vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({
  etatDeLaPage: (s: string) => (s === "contrat_signe" ? "signe" : "autre"),
}));

describe("accès refusé", () => {
  it("jeton de l'autre dossier : rien n'est appelé, aucun détail rendu", async () => {
    for (const action of [changerPhotoAction, revenirPhotoAction, retirerPhotoAction]) {
      const r = await va(action(fd(ID_A, "jeton-de-b", { photo: photo() })));
      expect(r).toBe("REDIRECT:/apporteur/dossier/retrouver");
    }
    expect(m.changer).not.toHaveBeenCalled();
    expect(m.revenir).not.toHaveBeenCalled();
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("identifiant d'un autre dossier avec mon jeton : refus (IDOR)", async () => {
    const r = await va(retirerPhotoAction(fd(ID_B, "jeton-a")));
    expect(r).toBe("REDIRECT:/apporteur/dossier/retrouver");
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("dossier non signé, restreint ou V10 éteint : refus", async () => {
    m.dossier.mockResolvedValueOnce({ ...DOSSIER, statut: "en_cours" });
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toContain("retrouver");
    m.dossier.mockResolvedValueOnce({ ...DOSSIER, restreint: true });
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toContain("retrouver");
    m.v10.mockReturnValue(false);
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toContain("retrouver");
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("le dossier passé au circuit vient du lien, jamais du formulaire", async () => {
    m.changer.mockResolvedValue({ etat: "mise_a_jour_partout", message: "" });
    await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo(), memberId: ID_B })));
    expect(m.changer.mock.calls[0]![0].dossier).toEqual({ id: ID_A, prenom: "Camille", nom: "X" });
    expect(m.changer.mock.calls[0]![0].origine).toBe("espace");
  });
});

describe("résultats", () => {
  it("photo mise à jour : adresse en liste fermée, sans donnée personnelle", async () => {
    m.changer.mockResolvedValue({ etat: "mise_a_jour_partout", message: "m" });
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })));
    expect(r).toBe(`REDIRECT:/apporteur/dossier/${ID_A}/jeton-a/photo?r=mise_a_jour_partout`);
  });
  it("à refaire : le motif voyage, pas le texte", async () => {
    m.changer.mockResolvedValue({ etat: "a_refaire", message: "texte libre", motif: "floue" });
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })));
    expect(r).toContain("r=a_refaire&m=floue");
    expect(r).not.toContain("texte");
  });
  it("fichier absent ou vide : à refaire, circuit non appelé", async () => {
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a")));
    expect(r).toContain("r=a_refaire");
    expect(m.changer).not.toHaveBeenCalled();
  });
  it("panne du circuit : refus poli, jamais d'erreur rendue", async () => {
    m.changer.mockRejectedValue(new Error("boom"));
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })));
    expect(r).toContain("r=verification_indisponible");
  });
  it("trop de demandes : limite du jour, circuit non appelé", async () => {
    m.limite.mockResolvedValue({ allowed: false });
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })));
    expect(r).toContain("r=limite_du_jour");
    expect(m.changer).not.toHaveBeenCalled();
  });
  it("retour à la précédente : note « retour » ; sans précédente : note dédiée", async () => {
    m.revenir.mockResolvedValueOnce({ etat: "mise_a_jour_partout", message: "" });
    expect(await va(revenirPhotoAction(fd(ID_A, "jeton-a")))).toContain("n=retour");
    m.revenir.mockResolvedValueOnce({ etat: "photo_en_place", message: "" });
    expect(await va(revenirPhotoAction(fd(ID_A, "jeton-a")))).toContain("n=aucune_precedente");
  });
});

describe("retrait idempotent", () => {
  it("première fois : « photo retirée » ; deuxième fois (déjà sans photo) : même écran, rien de plus", async () => {
    m.retirer.mockResolvedValueOnce({ etat: "retiree_par_moi", message: "" });
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toContain("r=retiree_par_moi");
    m.retirer.mockResolvedValueOnce({ etat: "sans_photo", message: "" });
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toBe(
      `REDIRECT:/apporteur/dossier/${ID_A}/jeton-a/photo`,
    );
  });
});
