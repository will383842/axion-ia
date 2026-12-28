// Une réponse par e-mail sans suite entre dans « À faire » ; un contrat demandé n'est jamais rangé seul.
import { describe, expect, it } from "vitest";

import { doitArchiverAutomatiquement } from "../etape-suivi-apporteur";
import {
  comparerAFaire,
  reponseEnAttente,
  type ContexteLigne,
} from "../onglets-candidats-apporteurs";

const j = (n: number) => new Date(Date.UTC(2026, 11, n));
const ctx = (reponse: Date | null): ContexteLigne => ({
  suivi: { invitation: j(1), relances: [], echange: null, reponse },
  dossier: null,
  submittedAt: j(1),
  maintenant: j(20),
});

describe("reponseEnAttente", () => {
  it("vrai tant qu'aucun geste ne suit la réponse", () => {
    expect(reponseEnAttente("lien-envoye", ctx(j(5)), [null, j(3)])).toBe(true);
  });
  it("faux sans réponse, après un geste, ou sur une personne close", () => {
    expect(reponseEnAttente("lien-envoye", ctx(null), [])).toBe(false);
    expect(reponseEnAttente("lien-envoye", ctx(j(5)), [j(6)])).toBe(false);
    expect(reponseEnAttente("clos", ctx(j(5)), [])).toBe(false);
  });
  it("faux quand la personne a réservé après sa réponse, vrai si la réservation est antérieure", () => {
    const avec = (reservationLe: Date) => {
      const c = ctx(j(5));
      return { ...c, suivi: { ...c.suivi!, echange: "reserve" as const, reservationLe } };
    };
    expect(reponseEnAttente("echange-reserve", avec(j(6)), [])).toBe(false);
    expect(reponseEnAttente("echange-reserve", avec(j(4)), [])).toBe(true);
  });
  it("trie une réponse après le contrat à envoyer et avant « À noter »", () => {
    const a = { onglet: "lien-envoye" as const, depuis: j(1), aRepondu: true };
    expect(comparerAFaire(a, { onglet: "a-noter", depuis: j(1) })).toBeLessThan(0);
    expect(comparerAFaire(a, { onglet: "contrat-a-envoyer", depuis: j(1) })).toBeGreaterThan(0);
  });
});

describe("contrat demandé", () => {
  it("la fiche n'est pas rangée toute seule", () => {
    const l = { archivedAt: null, deletedAt: null, status: "new" };
    const details = { unifiedType: "recrutement", subType: "candidature-commerciale" };
    expect(
      doitArchiverAutomatiquement({
        ...l,
        details: { ...details, contratDemande: { le: j(2).toISOString() } },
      }),
    ).toBe(false);
  });
});
