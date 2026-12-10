// DS-25 : la liste des photos. Le retrait n'est proposé que sur une photo en place (ou précédente) et seulement au rôle
// qui le peut ; une photo retirée dit par qui et pourquoi. Aucun « use client » (console : zéro JavaScript neuf).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/apporteur-photo-console", () => ({
  retirerPhotoConsoleAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__retirer" }) },
  ),
}));

import { ListePhotos } from "../ListePhotos";
import type { LignePhotoConsole } from "../lecture";
import { LIBELLE_MOTIF, MOTIFS } from "../motifs";

const ligne = (o: Partial<LignePhotoConsole>): LignePhotoConsole => ({
  id: "11111111-1111-4111-8111-111111111111",
  etat: "publiee",
  apporteurId: "22222222-2222-4222-8222-222222222222",
  memberId: "33333333-3333-4333-8333-333333333333",
  prenom: "Camille",
  origine: "espace",
  creeAt: new Date("2026-12-09T10:00:00Z"),
  retireeAt: null,
  retraitOrigine: null,
  retraitMotif: null,
  refusMotif: null,
  ...o,
});
const rendu = (lignes: LignePhotoConsole[], peutRetirer = true) =>
  renderToStaticMarkup(
    <ListePhotos
      lignes={lignes}
      filtre="recentes"
      base="/fr/c/apporteurs/photos"
      peutRetirer={peutRetirer}
    />,
  );

describe("ListePhotos", () => {
  it("photo en place : « Retirer cette photo » avec les 4 motifs, motif obligatoire", () => {
    const h = rendu([ligne({})]);
    expect(h).toContain("Retirer cette photo");
    for (const k of MOTIFS) expect(h).toContain(LIBELLE_MOTIF[k].replace("'", "&#x27;"));
    expect(h).toMatch(/<select[^>]*required/);
  });
  it("rôle sans droit : aucun bouton de retrait", () => {
    expect(rendu([ligne({})], false)).not.toContain("Retirer cette photo");
  });
  it("photo retirée ou refusée : pas de retrait ; la retirée dit par qui", () => {
    const h = rendu([
      ligne({ etat: "retiree", retraitOrigine: "console", retraitMotif: "pas_la_personne" }),
      ligne({ id: "44444444-4444-4444-8444-444444444444", etat: "refusee" }),
    ]);
    expect(h).not.toContain("Retirer cette photo");
    expect(h).toContain("par Axion-IA.com");
    expect(h).toContain("Ce n&#x27;est pas la personne");
  });
  it("liste vide", () => expect(rendu([])).toContain("Aucune photo dans cette liste"));
  it("aucun fichier de l'écran n'est un composant client", () => {
    const dossier = join(process.cwd(), "src/components/admin/apporteurs/v10/photos");
    for (const f of readdirSync(dossier).filter((x) => /\.tsx?$/.test(x)))
      expect(readFileSync(join(dossier, f), "utf8"), f).not.toMatch(/^["']use client["']/m);
  });
});

describe("résultats du retrait", () => {
  it("chaque code rendu par l'action a son texte, sans « ! »", async () => {
    const { RESULTATS_RETRAIT } = await import("../motifs");
    for (const c of ["ok", "deja", "refuse", "motif", "introuvable", "echec"] as const) {
      expect(RESULTATS_RETRAIT[c].length).toBeGreaterThan(10);
      expect(RESULTATS_RETRAIT[c]).not.toContain("!");
    }
  });
});
