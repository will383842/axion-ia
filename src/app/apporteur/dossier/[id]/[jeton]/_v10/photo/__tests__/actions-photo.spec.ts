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
  limite: vi.fn(async (..._a: unknown[]) => ({ allowed: true })),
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

import { TEXTES_PHOTO_V10 as T } from "../../textes-v10/photo";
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

  it("dossier non signé ou restreint : refus", async () => {
    for (const action of [changerPhotoAction, revenirPhotoAction, retirerPhotoAction]) {
      for (const ferme of [{ statut: "en_cours" }, { restreint: true }]) {
        m.dossier.mockResolvedValueOnce({ ...DOSSIER, ...ferme });
        expect(await va(action(fd(ID_A, "jeton-a", { photo: photo() })))).toContain("retrouver");
      }
    }
    expect(m.changer).not.toHaveBeenCalled();
    expect(m.revenir).not.toHaveBeenCalled();
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("nouvel espace éteint, page restée ouverte (Q7) : retour à l'accueil, rien n'est écrit", async () => {
    m.v10.mockReturnValue(false);
    for (const action of [changerPhotoAction, revenirPhotoAction])
      expect(await va(action(fd(ID_A, "jeton-a", { photo: photo() })))).toBe(
        `REDIRECT:/apporteur/dossier/${ID_A}/jeton-a`,
      );
    expect(m.changer).not.toHaveBeenCalled();
    expect(m.revenir).not.toHaveBeenCalled();
  });

  it("nouvel espace éteint, lien faux : toujours la page neutre", async () => {
    m.v10.mockReturnValue(false);
    expect(await va(changerPhotoAction(fd(ID_A, "jeton-de-b", { photo: photo() })))).toBe(
      "REDIRECT:/apporteur/dossier/retrouver",
    );
  });

  it("nouvel espace éteint : retirer sa photo reste possible", async () => {
    m.v10.mockReturnValue(false);
    m.retirer.mockResolvedValue({ etat: "retiree_par_moi", message: "" });
    expect(await va(retirerPhotoAction(fd(ID_A, "jeton-a")))).toBe(
      `REDIRECT:/apporteur/dossier/${ID_A}/jeton-a/documents`,
    );
    expect(m.retirer).toHaveBeenCalledTimes(1);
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
  it("limiteur technique (ou Redis en panne) : « réessayez dans quelques minutes », jamais « 3 fois », circuit non appelé", async () => {
    m.limite.mockResolvedValue({ allowed: false });
    for (const a of [changerPhotoAction, revenirPhotoAction, retirerPhotoAction]) {
      const r = await va(a(fd(ID_A, "jeton-a", { photo: photo() })));
      expect(r).toContain("r=verification_indisponible");
      expect(r).not.toContain("limite_du_jour");
    }
    expect(m.changer).not.toHaveBeenCalled();
    expect(m.revenir).not.toHaveBeenCalled();
    expect(m.retirer).not.toHaveBeenCalled();
    expect(m.limite.mock.calls[0]![1]).toMatchObject({ surPanne: "refuser" });
    expect(T.reessayerPlusTard).toContain("Réessayez dans quelques minutes");
  });
  it("la vraie limite de 3 par jour vient du circuit : limite_du_jour", async () => {
    m.changer.mockResolvedValue({ etat: "limite_du_jour", message: "" });
    expect(await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })))).toContain(
      "r=limite_du_jour",
    );
  });
  it("photo prise avec l'appareil (champ photo_prise) : acceptée comme « photo »", async () => {
    m.changer.mockResolvedValue({ etat: "mise_a_jour_partout", message: "" });
    const f = fd(ID_A, "jeton-a", { photo_prise: photo() });
    await va(changerPhotoAction(f));
    expect(m.changer).toHaveBeenCalledTimes(1);
  });
  it("fichier de plus de 12 Mo : « trop lourde », pas « n'a pas pu être lue »", async () => {
    const gros = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "g.jpg", { type: "image/jpeg" });
    const r = await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: gros })));
    expect(r).toContain("n=trop_lourde");
    expect(m.changer).not.toHaveBeenCalled();
  });
  it("circuit sans fiche (code) : note dédiée, sans lire la phrase", async () => {
    m.changer.mockResolvedValue({
      etat: "verification_indisponible",
      message: "x",
      code: "sans_fiche",
    });
    expect(await va(changerPhotoAction(fd(ID_A, "jeton-a", { photo: photo() })))).toContain(
      "n=sans_fiche",
    );
  });
  it("retour à la précédente : note « retour » ; sans précédente : note dédiée", async () => {
    m.revenir.mockResolvedValueOnce({ etat: "mise_a_jour_partout", message: "" });
    expect(await va(revenirPhotoAction(fd(ID_A, "jeton-a")))).toContain("n=retour");
    m.revenir.mockResolvedValueOnce({
      etat: "photo_en_place",
      message: "",
      code: "aucune_precedente",
    });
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
