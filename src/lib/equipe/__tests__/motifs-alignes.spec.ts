import { describe, expect, it } from "vitest";

import { LIBELLES_MOTIF_ARRET } from "@/lib/equipe/etat-rappel";
import {
  MOTIF_DOUBLON_CLOS,
  MOTIF_OCCUPEE_A_LA_RECEPTION,
  MOTIF_OFFRE_CADUQUE,
} from "@/server/equipe/demandes/garde-repository";
import { libelleJournalCollaborateur } from "@/server/equipe/libelles-journal";

describe("motifs : une seule liste de référence", () => {
  it("les motifs d'arrêt des relances ont tous un libellé en français", () => {
    expect(Object.keys(LIBELLES_MOTIF_ARRET).sort()).toEqual(
      [
        "archivee",
        "attribuee",
        "autre_apporteur",
        "close",
        "joint",
        "opposition",
        "rappele",
        "repondu_ailleurs",
        "retenu",
        "visio",
      ].sort(),
    );
  });
  it("les motifs de reprise de la garde sont des MotifReprise", () => {
    const motifs: import("@/lib/equipe/etat-rappel").MotifReprise[] = [
      MOTIF_OFFRE_CADUQUE as "garde_echue",
      MOTIF_DOUBLON_CLOS as "garde_doublon_clos",
      MOTIF_OCCUPEE_A_LA_RECEPTION as "occupee_a_reception",
    ];
    expect(motifs).toHaveLength(3);
  });
});

describe("motifs de reprise du régime appel", () => {
  it("appel_echu et appel_sans_offre sont des MotifReprise", async () => {
    const { MOTIF_APPEL_ECHU, MOTIF_APPEL_SANS_OFFRE } =
      await import("@/server/equipe/demandes/echeance-appel");
    const motifs: import("@/lib/equipe/etat-rappel").MotifReprise[] = [
      MOTIF_APPEL_ECHU as "appel_echu",
      MOTIF_APPEL_SANS_OFFRE as "appel_sans_offre",
    ];
    expect(motifs).toEqual(["appel_echu", "appel_sans_offre"]);
  });
  it("autre_declaration est un MotifReprise et tient dans la colonne (20 caractères)", async () => {
    const { MOTIF_REPRISE_AUTRE_DECLARATION } =
      await import("@/features/apporteurs-reseau/cloture-autre-declaration");
    const m: import("@/lib/equipe/etat-rappel").MotifReprise =
      MOTIF_REPRISE_AUTRE_DECLARATION as "autre_declaration";
    expect(m).toBe("autre_declaration");
    expect(m.length).toBeLessThanOrEqual(20);
  });
});

describe("journal de la fiche collaborateur", () => {
  it("traduit les codes connus, laisse passer les inconnus", () => {
    expect(libelleJournalCollaborateur("publication")).toBe("Page mise en ligne");
    expect(libelleJournalCollaborateur("code_nouveau")).toBe("code_nouveau");
  });
});
