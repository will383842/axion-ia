import { describe, expect, it } from "vitest";

import type { ResultatRegistre } from "@/server/registre-entreprises/annuaire";

import { NAF_EXCLUS } from "../regles";
import {
  BLOCAGE_SIREN_ABSENT,
  BLOCAGE_SIREN_AXION,
  etatPieceKbis,
  verdictRegistreKbis,
  type EtatPieceKbis,
} from "../regles-kbis";

// Lot 39, PR 3 : toute la table de vérité du plan §4.3, ligne par ligne.
const SIREN = "732829320";

const entreprise = (over: Record<string, unknown> = {}): ResultatRegistre =>
  ({
    ok: true,
    entreprise: { siren: SIREN, active: true, francaise: true, naf: "7022Z", ...over },
  }) as unknown as ResultatRegistre;
const muet = (raison: "introuvable" | "indisponible"): ResultatRegistre => ({ ok: false, raison });

const KBIS: EtatPieceKbis[] = ["aucune", "deposee", "a_retransmettre", "conforme"];
const base = { siren: SIREN, siret: null, kbisVerifie: false, kbisExige: true } as const;

describe("registre OK : le registre juge, le Kbis ne change rien", () => {
  it.each(KBIS)("admis, Kbis %s : autorisé, marqueur retiré, aucun Kbis exigé", (kbis) => {
    const v = verdictRegistreKbis({ ...base, registre: entreprise(), kbis });
    expect(v).toMatchObject({
      blocage: null,
      leverMarqueur: true,
      registreMuet: false,
      surKbis: false,
    });
  });

  it.each(KBIS)("entreprise cessée, Kbis %s (case cochée) : refus", (kbis) => {
    const v = verdictRegistreKbis({
      ...base,
      registre: entreprise({ active: false }),
      kbis,
      kbisVerifie: true,
    });
    expect(v.blocage).toContain("cessée");
    expect(v.leverMarqueur).toBe(false);
  });

  it("avec un SIRET : « établissement fermé »", () => {
    const v = verdictRegistreKbis({
      ...base,
      siret: "73282932000074",
      registre: entreprise({ active: false }),
      kbis: "conforme",
      kbisVerifie: true,
    });
    expect(v.blocage).toContain("fermé");
  });

  it.each([
    ["étranger", { francaise: false }],
    ["NAF exclu", { naf: NAF_EXCLUS[0] }],
  ])("%s, Kbis conforme + case cochée : refus avec le libellé d'admission", (_n, over) => {
    const v = verdictRegistreKbis({
      ...base,
      registre: entreprise(over),
      kbis: "conforme",
      kbisVerifie: true,
    });
    expect(v.blocage).not.toBeNull();
    expect(v.leverMarqueur).toBe(false);
    expect(v.surKbis).toBe(false);
  });
});

describe("registre muet : seul un Kbis conforme + case cochée autorise", () => {
  it("indisponible, aucun Kbis : refus qui demande le Kbis", () => {
    const v = verdictRegistreKbis({ ...base, registre: muet("indisponible"), kbis: "aucune" });
    expect(v).toMatchObject({ motifKbis: "non_recu", registreMuet: true, surKbis: false });
    expect(v.blocage).toContain(
      "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu",
    );
  });

  it("registre muet SANS marqueur + Kbis conforme + case cochée : refus simple", () => {
    for (const raison of ["indisponible", "introuvable"] as const) {
      const v = verdictRegistreKbis({
        ...base,
        kbisExige: false,
        registre: muet(raison),
        kbis: "conforme",
        kbisVerifie: true,
      });
      expect(v).toMatchObject({ registreMuet: false, motifKbis: null, surKbis: false });
      expect(v.blocage).not.toBeNull();
      expect(v.blocage).not.toContain("Kbis");
    }
  });

  it("introuvable AVEC marqueur + Kbis conforme + case cochée : refus", () => {
    const v = verdictRegistreKbis({
      ...base,
      registre: muet("introuvable"),
      kbis: "conforme",
      kbisVerifie: true,
    });
    expect(v).toMatchObject({ registreMuet: false, motifKbis: null, surKbis: false });
    expect(v.blocage).toContain("introuvable au registre public");
  });

  it("la demande est partie le … / pas encore partie", () => {
    const m = muet("indisponible");
    expect(
      verdictRegistreKbis({
        ...base,
        registre: m,
        kbis: "aucune",
        demandeLe: new Date("2026-12-01T10:00:00Z"),
      }).blocage,
    ).toContain("la demande est partie le 1 décembre 2026");
    expect(
      verdictRegistreKbis({ ...base, registre: m, kbis: "aucune", demandeLe: null }).blocage,
    ).toContain("pas encore partie");
  });

  it("Kbis déposé, non jugé : « jugez-le dans Pièces »", () => {
    const v = verdictRegistreKbis({
      ...base,
      registre: muet("indisponible"),
      kbis: "deposee",
      kbisVerifie: true,
    });
    expect(v.motifKbis).toBe("a_juger");
    expect(v.blocage).toContain("jugez-le");
  });

  it("Kbis à retransmettre : refus, même case cochée", () => {
    const v = verdictRegistreKbis({
      ...base,
      registre: muet("indisponible"),
      kbis: "a_retransmettre",
      kbisVerifie: true,
    });
    expect(v.motifKbis).toBe("a_retransmettre");
    expect(v.blocage).toContain("à retransmettre");
  });

  it("Kbis conforme, case non cochée : refus qui demande la case", () => {
    const v = verdictRegistreKbis({ ...base, registre: muet("indisponible"), kbis: "conforme" });
    expect(v.motifKbis).toBe("case_a_cocher");
    expect(v.blocage).toContain(
      "J'ai vérifié sur le justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE)",
    );
  });

  it.each(["indisponible"] as const)(
    "Kbis conforme + case cochée (%s) avec marqueur : autorisé sur Kbis",
    (raison) => {
      const v = verdictRegistreKbis({
        ...base,
        registre: muet(raison),
        kbis: "conforme",
        kbisVerifie: true,
      });
      expect(v).toMatchObject({
        blocage: null,
        surKbis: true,
        leverMarqueur: false,
        registreMuet: true,
      });
    },
  );
});

describe("Kbis conforme + case cochée ne lève JAMAIS un refus de fond", () => {
  const sur = { kbis: "conforme", kbisVerifie: true } as const;

  it.each([null, "", "123456789", "12345"])(
    "SIREN %j absent ou invalide : refus, registre muet ou non",
    (siren) => {
      for (const registre of [null, muet("introuvable"), entreprise()]) {
        const v = verdictRegistreKbis({ ...base, siren, registre, ...sur });
        expect(v.blocage).toBe(BLOCAGE_SIREN_ABSENT);
        expect(v.surKbis).toBe(false);
      }
    },
  );

  it("SIREN d'Axion : refus, registre muet ou non", async () => {
    const { IDENTITE_LEGALE } = await import("@/lib/identite-legale-ssot");
    for (const registre of [
      null,
      muet("indisponible"),
      entreprise({ siren: IDENTITE_LEGALE.siren }),
    ]) {
      const v = verdictRegistreKbis({ ...base, siren: IDENTITE_LEGALE.siren, registre, ...sur });
      expect(v.blocage).toBe(BLOCAGE_SIREN_AXION);
      expect(v.surKbis).toBe(false);
    }
  });

  it("registre qui juge le numéro invalide : refus, jamais « registre muet »", () => {
    const v = verdictRegistreKbis({
      ...base,
      registre: { ok: false, raison: "siren_invalide" },
      ...sur,
    });
    expect(v.blocage).toBe(BLOCAGE_SIREN_ABSENT);
    expect(v.surKbis).toBe(false);
    expect(v.registreMuet).toBe(false);
  });

  it("registre jamais consulté : refus", () => {
    const v = verdictRegistreKbis({ ...base, registre: null, ...sur });
    expect(v.blocage).not.toBeNull();
    expect(v.surKbis).toBe(false);
  });
});

describe("etatPieceKbis", () => {
  it("lit la pièce courante `immatriculation`", () => {
    expect(etatPieceKbis([])).toBe("aucune");
    expect(etatPieceKbis(null)).toBe("aucune");
    expect(etatPieceKbis([{ type: "identite", statut: "conforme" }])).toBe("aucune");
    expect(etatPieceKbis([{ type: "immatriculation", statut: "deposee" }])).toBe("deposee");
    expect(etatPieceKbis([{ type: "immatriculation", statut: "conforme" }])).toBe("conforme");
    expect(etatPieceKbis([{ type: "immatriculation", statut: "a_retransmettre" }])).toBe(
      "a_retransmettre",
    );
  });
});

describe("libellés : justificatif d'immatriculation, mêmes exigences", () => {
  it("la case nomme les trois pièces et garde les exigences", async () => {
    const { LIBELLE_CASE_KBIS } = await import("../regles-kbis");
    expect(LIBELLE_CASE_KBIS).toContain(
      "justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE)",
    );
    expect(LIBELLE_CASE_KBIS).toMatch(/en activité/);
    expect(LIBELLE_CASE_KBIS).toMatch(/moins de 3 mois/);
    expect(LIBELLE_CASE_KBIS).toMatch(/SIREN/);
  });

  it("la case dit que, pour une société, seuls Kbis ou RNE listent les dirigeants", async () => {
    const { LIBELLE_CASE_KBIS } = await import("../regles-kbis");
    expect(LIBELLE_CASE_KBIS).toMatch(/pour une société : Kbis ou extrait RNE/);
    expect(LIBELLE_CASE_KBIS).toMatch(/dirigeants/);
  });

  it("l'aide de la pièce et le texte de l'apporteur donnent la même précision", async () => {
    const { AIDE_PIECE } = await import("../regles-dossier");
    expect(AIDE_PIECE.immatriculation).toMatch(/société/);
    expect(AIDE_PIECE.immatriculation).toMatch(/dirigeants/);
    expect(AIDE_PIECE.immatriculation).toMatch(/entreprise individuelle/);
  });
});
