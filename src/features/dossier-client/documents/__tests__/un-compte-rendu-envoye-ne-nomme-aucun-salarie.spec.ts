// @vitest-environment node

/**
 * Déclarer un compte rendu « envoyé au client » demande l'attestation « Aucun salarié n'est nommé ni
 * jugé » : il est montré dans l'espace client. Contrôlé au serveur, sur la nature retenue.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ajouterFichier, ajouterLien, MESSAGES_DOCUMENT } from "../ajouter";
import { baseEnMemoire } from "./_base-en-memoire";

const entree = {
  clientId: "11111111-1111-4111-8111-111111111111",
  projetId: "22222222-2222-4222-8222-222222222222",
  cote: "envoye_au_client" as const,
  nature: "compte_rendu" as const,
  titre: "",
  envoyeLe: null,
  parAdminId: "33333333-3333-4333-8333-333333333333",
};
const fichier = { nom: "cr.pdf", octets: new TextEncoder().encode("%PDF-1.7\n1 0 obj\n") };
const lien = "https://exemple.invalid/cr";
const sain = async () => ({ issue: "sain" as const });
const base = () => baseEnMemoire([{ id: entree.projetId, clientId: entree.clientId }]);

describe("compte rendu envoyé au client", () => {
  it("sans l'attestation : refusé, fichier ou lien, rien d'écrit", async () => {
    const { db, etat } = base();
    await expect(ajouterFichier(db as never, { ...entree, ...fichier }, sain)).rejects.toThrow(
      MESSAGES_DOCUMENT.salarieNonAtteste,
    );
    await expect(ajouterLien(db as never, { ...entree, lien })).rejects.toThrow(
      MESSAGES_DOCUMENT.salarieNonAtteste,
    );
    expect(etat.documents).toHaveLength(0);
  });

  it("avec l'attestation : ajouté", async () => {
    const { db, etat } = base();
    await ajouterFichier(db as never, { ...entree, ...fichier, aucunSalarieNomme: true }, sain);
    await ajouterLien(db as never, { ...entree, lien, aucunSalarieNomme: true });
    expect(etat.documents).toHaveLength(2);
  });

  it.each([
    ["gardé en interne", { cote: "interne" as const }],
    ["une autre nature", { nature: "autre" as const }],
  ])("%s : rien n'est demandé", async (_cas, plus) => {
    const { db, etat } = base();
    await ajouterFichier(db as never, { ...entree, ...plus, ...fichier }, sain);
    expect(etat.documents).toHaveLength(1);
  });

  it("le formulaire de la console porte la case, et l'action la transmet", () => {
    const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
    const formulaire = lire("src/components/admin/dossier-client/AjouterDocument.tsx");
    expect(formulaire).toContain('name="aucunSalarieNomme"');
    expect(formulaire).toContain("Aucun salarié n&apos;est nommé ni jugé dans ce document");
    expect(lire("src/features/dossier-client/documents/actions.ts")).toContain(
      'aucunSalarieNomme: texte(formData, "aucunSalarieNomme") === "oui"',
    );
  });
});
