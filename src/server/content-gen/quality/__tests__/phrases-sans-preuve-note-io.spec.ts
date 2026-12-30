import { describe, expect, it, vi } from "vitest";
import { ajouterNotePhrasesSansPreuve } from "../phrases-sans-preuve-note-io";

const entree = {
  contentType: "blog_article",
  output: { bodyHtml: "<p>Vos ventes vont doubler.</p>" },
  inputPayload: {},
};
const base = (fiche: unknown) => {
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  return {
    updateMany,
    db: { reviewQueue: { findUnique: async () => fiche, updateMany } } as never,
  };
};

describe("note « phrase sans preuve » sur la fiche", () => {
  it("s'ajoute à la note existante, sans changer le statut", async () => {
    const { db, updateMany } = base({ status: "pending", reviewNotes: "déjà là" });
    await ajouterNotePhrasesSansPreuve(db, "j", entree);
    const { where, data } = updateMany.mock.calls[0]![0];
    expect(where).toEqual({ jobId: "j", status: "pending" });
    expect(Object.keys(data)).toEqual(["reviewNotes"]);
    expect(data.reviewNotes).toMatch(/^déjà là\n\[phrase sans preuve\]/);
  });
  it("fiche tranchée, texte sain ou base en panne : rien, sans lever", async () => {
    const tranchee = base({ status: "approved", reviewNotes: null });
    await ajouterNotePhrasesSansPreuve(tranchee.db, "j", entree);
    expect(tranchee.updateMany).not.toHaveBeenCalled();
    const sain = base({ status: "pending", reviewNotes: null });
    await ajouterNotePhrasesSansPreuve(sain.db, "j", { ...entree, output: {} });
    expect(sain.updateMany).not.toHaveBeenCalled();
    await expect(ajouterNotePhrasesSansPreuve({} as never, "j", entree)).resolves.toBeUndefined();
  });
});
