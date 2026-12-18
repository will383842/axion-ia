// @vitest-environment node
/**
 * V8 — l'effacement d'un collaborateur PAR SON CODE pseudonymise les personnes de la fiche nées de sa
 * déclaration (même questionnaire, même empreinte de code) et neutralise leurs adresses ; rien n'est
 * supprimé ; les autres personnes (dirigeant, autre collaborateur) ne sont pas touchées.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  contacts: [] as Array<{
    id: string;
    nom: string;
    fonction: string | null;
    q: string | null;
    emp: string | null;
    adresses: Array<{ id: string; email: string; emailHash: string; effaceLe: Date | null }>;
  }>,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    clientContact: {
      findMany: async (a: {
        where: { preauditQuestionnaireId: { in: string[] }; preauditMembreEmpreinte: string };
      }) =>
        m.contacts
          .filter(
            (c) =>
              c.q !== null &&
              a.where.preauditQuestionnaireId.in.includes(c.q) &&
              c.emp === a.where.preauditMembreEmpreinte,
          )
          .map((c) => ({ id: c.id })),
      updateMany: async (a: {
        where: { id: { in: string[] } };
        data: { nom: string; fonction: null };
      }) => {
        let count = 0;
        for (const c of m.contacts) {
          if (a.where.id.in.includes(c.id)) {
            c.nom = a.data.nom;
            c.fonction = a.data.fonction;
            count++;
          }
        }
        return { count };
      },
    },
    clientContactAdresse: {
      findMany: async (a: { where: { contactId: { in: string[] } } }) =>
        m.contacts
          .filter((c) => a.where.contactId.in.includes(c.id))
          .flatMap((c) => c.adresses.filter((x) => x.effaceLe === null)),
      updateMany: async (a: { where: { id: string }; data: { email: string; effaceLe: Date } }) => {
        for (const c of m.contacts)
          for (const x of c.adresses)
            if (x.id === a.where.id && x.effaceLe === null) Object.assign(x, a.data);
        return { count: 1 };
      },
    },
  };
  const ok = { count: 0 };
  return {
    prisma: {
      questionnaireAvantAudit: { findMany: async () => [{ id: "Q1" }] },
      questionnaireAvantAuditCourrier: { updateMany: async () => ok },
      questionnaireAvantAuditEnvoi: { deleteMany: async () => ({ count: 1 }) },
      questionnaireAvantAuditBrouillon: { deleteMany: async () => ok },
      $transaction: async (arg: unknown) =>
        typeof arg === "function"
          ? (arg as (t: unknown) => Promise<unknown>)(tx)
          : Promise.all(arg as Promise<unknown>[]),
    },
  };
});

import { eraseQuestionnairePreauditMembre } from "../rgpd-erase";
import { empreinteCodeMembre } from "../security/empreinte-code-membre";

const CODE = "CODE-COLLAB-0001";
const ligne = (id: string, nom: string, q: string | null, emp: string | null) => ({
  id,
  nom,
  fonction: "Comptable",
  q,
  emp,
  adresses: [{ id: `a-${id}`, email: `${id}@societe.fr`, emailHash: `h-${id}`, effaceLe: null }],
});

beforeEach(() => {
  m.contacts = [
    ligne("bob", "Bob Durand", "Q1", empreinteCodeMembre(CODE)),
    ligne("autre", "Autre Collab", "Q1", empreinteCodeMembre("UN-AUTRE-CODE-9")),
    ligne("dirigeant", "Alice Martin", null, null),
  ];
});

describe("eraseQuestionnairePreauditMembre : les personnes de la fiche", () => {
  it("pseudonymise la personne de ce code, neutralise son adresse, ne supprime aucune ligne", async () => {
    await eraseQuestionnairePreauditMembre("REF1", CODE);
    const bob = m.contacts.find((c) => c.id === "bob");
    expect(bob?.nom).toBe("Personne effacée");
    expect(bob?.fonction).toBeNull();
    expect(bob?.adresses[0]?.email).toMatch(/^erased:.+@erased\.local$/);
    expect(bob?.adresses[0]?.effaceLe).toBeInstanceOf(Date);
    expect(m.contacts).toHaveLength(3);
  });

  it("ne touche ni le dirigeant ni un autre collaborateur", async () => {
    await eraseQuestionnairePreauditMembre("REF1", CODE);
    for (const id of ["autre", "dirigeant"]) {
      const c = m.contacts.find((x) => x.id === id);
      expect(c?.nom).not.toBe("Personne effacée");
      expect(c?.adresses[0]?.effaceLe).toBeNull();
    }
  });

  it("un second passage ne change rien", async () => {
    await eraseQuestionnairePreauditMembre("REF1", CODE);
    const apres = JSON.stringify(m.contacts);
    await eraseQuestionnairePreauditMembre("REF1", CODE);
    expect(JSON.stringify(m.contacts)).toBe(apres);
  });
});
