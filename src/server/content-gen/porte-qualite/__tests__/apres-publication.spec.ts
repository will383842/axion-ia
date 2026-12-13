import { describe, expect, it, vi } from "vitest";
import {
  tacheApresPublication,
  type ContenuPublieSuivi,
  type DepsApresPublication,
} from "../apres-publication";
import type { LigneSuivi, MesureSuivi } from "../suivi-apres-publication";
import type { PageSourceMaillage } from "../maillage-apres-publication";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const MAINTENANT = d("2026-11-28");
const ilYA = (jours: number) => new Date(MAINTENANT.getTime() - jours * 86_400_000);

const contenu = (surcharge: Partial<ContenuPublieSuivi> = {}): ContenuPublieSuivi => ({
  id: "c1",
  url: "https://axion-ia.com/fr/blog/contenu",
  titre: "Un contenu publié",
  categorie: "article",
  publieLe: ilYA(100),
  ...surcharge,
});

const ZERO: MesureSuivi = { impressions: 0, clics: 0, position: null };

/** Deux pages distinctes qui lient la cible : le maillage entrant est conforme. */
const SOURCES_OK: ReadonlyArray<PageSourceMaillage> = [
  {
    id: "s1",
    url: "https://axion-ia.com/fr/blog/source-1",
    corpsHtml: '<a href="https://axion-ia.com/fr/blog/contenu">un</a>',
  },
  {
    id: "s2",
    url: "https://axion-ia.com/fr/blog/source-2",
    corpsHtml: '<a href="/fr/blog/contenu">deux</a>',
  },
];

function deps(surcharge: Partial<DepsApresPublication> = {}) {
  const faits = new Set<string>();
  const lignes: LigneSuivi[] = [];
  const signalements: unknown[] = [];
  const dp = {
    lireMesure: vi.fn(async () => ZERO),
    ecrireLigne: vi.fn(async (ligne: LigneSuivi) => void lignes.push(ligne)),
    lireSourcesMaillage: vi.fn(async () => SOURCES_OK),
    signaler: vi.fn(async (s: unknown) => void signalements.push(s)),
    dejaFait: vi.fn(async (cle: string) => faits.has(cle)),
    marquer: vi.fn(async (cle: string) => void faits.add(cle)),
    maintenant: () => MAINTENANT,
    ...surcharge,
  } as DepsApresPublication;
  return { dp, faits, lignes, signalements };
}

const env = { CONTENT_PORTE_QUALITE: "true" };

describe("tâche après publication : interrupteur", () => {
  it("éteint par défaut : aucune lecture, aucune écriture", async () => {
    const { dp } = deps();
    const b = await tacheApresPublication([contenu()], dp, {});
    expect(b).toEqual({ issue: "eteint", lignes: 0, signalements: 0, nonEvalues: 0 });
    expect(dp.lireMesure).not.toHaveBeenCalled();
    expect(dp.lireSourcesMaillage).not.toHaveBeenCalled();
    expect(dp.ecrireLigne).not.toHaveBeenCalled();
    expect(dp.signaler).not.toHaveBeenCalled();
    expect(dp.marquer).not.toHaveBeenCalled();
  });

  it("seul « true » exact allume la tâche", async () => {
    const { dp } = deps();
    for (const v of ["TRUE", "1", "yes", "", " true"]) {
      const b = await tacheApresPublication([contenu()], dp, { CONTENT_PORTE_QUALITE: v });
      expect(b.issue).toBe("eteint");
    }
    expect(dp.lireMesure).not.toHaveBeenCalled();
  });
});

describe("tâche après publication : suivi J+28 / J+90", () => {
  it("écrit une ligne par échéance échue, et signale l'élagage à J+90 zéro", async () => {
    const { dp, lignes, signalements } = deps();
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b).toMatchObject({ issue: "fait", lignes: 2, signalements: 1, nonEvalues: 0 });
    expect(lignes.map((l) => l.echeance)).toEqual(["j28", "j90"]);
    expect(lignes.every((l) => l.impressions === 0)).toBe(true);
    expect(signalements).toHaveLength(1);
    expect(signalements[0]).toMatchObject({
      famille: "elagage-90-jours",
      id: "c1",
      url: contenu().url,
    });
  });

  it("signale l'élagage à J+90 en jour UTC, même mesuré tôt le matin", async () => {
    // Publié à 15:00 UTC, passage à 00:30 UTC le jour J+90 : l'âge exact vaut
    // moins de 90 jours, mais le jour UTC a bien 90 jours d'écart.
    const publieLe = new Date("2026-08-30T15:00:00Z");
    const maintenant = new Date("2026-11-28T00:30:00Z");
    const { dp, signalements } = deps({ maintenant: () => maintenant });
    const b = await tacheApresPublication([contenu({ publieLe })], dp, env);
    expect(b.signalements).toBe(1);
    expect(signalements).toHaveLength(1);
    expect(signalements[0]).toMatchObject({ famille: "elagage-90-jours" });
  });

  it("J+28 seulement : aucune revue d'élagage", async () => {
    const { dp, lignes, signalements } = deps();
    const b = await tacheApresPublication([contenu({ publieLe: ilYA(30) })], dp, env);
    expect(b.lignes).toBe(1);
    expect(lignes[0]?.echeance).toBe("j28");
    expect(b.signalements).toBe(0);
    expect(signalements).toHaveLength(0);
  });

  it("une mesure indisponible n'écrit rien, n'invente aucun signalement, et sera retentée", async () => {
    const { dp, lignes, signalements } = deps({
      lireMesure: vi.fn(async () => null),
    });
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b).toMatchObject({ lignes: 0, signalements: 0 });
    expect(b.nonEvalues).toBe(2); // J+28 et J+90 indisponibles
    expect(lignes).toHaveLength(0);
    expect(signalements).toHaveLength(0);
    // Rien n'est marqué : un passage ultérieur retentera.
    expect(dp.marquer).not.toHaveBeenCalledWith(expect.stringContaining("suivi-"));
  });

  it("une mesure présente mais vide est non évaluée : aucune ligne, aucune clé marquée", async () => {
    const { dp, lignes, signalements } = deps({
      lireMesure: vi.fn(async () => ({ impressions: null, clics: null, position: null })),
    });
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b).toMatchObject({ lignes: 0, signalements: 0, nonEvalues: 2 });
    expect(lignes).toHaveLength(0);
    expect(dp.ecrireLigne).not.toHaveBeenCalled();
    expect(dp.marquer).not.toHaveBeenCalledWith(expect.stringContaining("suivi-"));
    expect(signalements).toHaveLength(0);
  });

  it("un signalement J+90 en échec laisse l'échéance non marquée, à retenter", async () => {
    const { dp } = deps({
      signaler: vi.fn(async () => {
        throw new Error("signalement indisponible");
      }),
    });
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b.nonEvalues).toBe(1);
    expect(dp.marquer).toHaveBeenCalledWith(`suivi-j28:${contenu().url}`);
    expect(dp.marquer).not.toHaveBeenCalledWith(`suivi-j90:${contenu().url}`);
  });

  it("une exception sur un contenu n'empêche pas de traiter le suivant", async () => {
    const premier = contenu({ id: "c1", url: "https://axion-ia.com/fr/blog/un" });
    const second = contenu({ id: "c2", url: "https://axion-ia.com/fr/blog/deux" });
    const ecrireLigne = vi.fn(async (ligne: LigneSuivi) => {
      if (ligne.url === premier.url) throw new Error("écriture impossible");
    });
    const { dp } = deps({ ecrireLigne });
    const b = await tacheApresPublication([premier, second], dp, env);
    expect(b.nonEvalues).toBe(1);
    expect(b.lignes).toBe(2); // J+28 et J+90 du second contenu
    expect(ecrireLigne).toHaveBeenCalledWith(
      expect.objectContaining({ url: second.url, echeance: "j90" }),
      expect.any(String),
    );
    expect(dp.marquer).toHaveBeenCalledWith(`suivi-j90:${second.url}`);
  });

  it("une erreur de lecture est traitée comme indisponible, sans lever", async () => {
    const { dp } = deps({
      lireMesure: vi.fn(async () => {
        throw new Error("Search Console en panne");
      }),
    });
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b.nonEvalues).toBe(2);
    expect(b.lignes).toBe(0);
  });

  it("deux passages : aucune ligne ni signalement en double", async () => {
    const { dp, lignes, signalements } = deps();
    await tacheApresPublication([contenu()], dp, env);
    const b = await tacheApresPublication([contenu()], dp, env);
    expect(b).toEqual({ issue: "fait", lignes: 0, signalements: 0, nonEvalues: 0 });
    expect(lignes).toHaveLength(2);
    expect(signalements).toHaveLength(1);
  });

  it("marquer échoue après signaler : pas de ligne en double", async () => {
    const url = contenu().url;
    const parCle = new Map<string, LigneSuivi>();
    const faits = new Set<string>();
    let echecsJ90 = 0;
    // Écrivain idempotent par clé (contenu + échéance) : réécrire met à jour.
    const ecrireLigne = vi.fn(async (ligne: LigneSuivi, cle: string) => {
      parCle.set(cle, ligne);
    });
    const marquer = vi.fn(async (cle: string) => {
      // Le marquage de J+90 échoue au premier passage, APRÈS le signalement.
      if (cle === `suivi-j90:${url}` && echecsJ90++ === 0) {
        throw new Error("marquage indisponible");
      }
      faits.add(cle);
    });
    const { dp, signalements } = deps({
      ecrireLigne,
      marquer,
      dejaFait: vi.fn(async (cle: string) => faits.has(cle)),
    });

    const premier = await tacheApresPublication([contenu()], dp, env);
    expect(premier.nonEvalues).toBe(1);
    expect(parCle.size).toBe(2);

    const second = await tacheApresPublication([contenu()], dp, env);
    expect(second.nonEvalues).toBe(0);
    expect(parCle.size).toBe(2); // une seule ligne J+28 et une seule J+90
    expect(parCle.get(`suivi-j90:${url}`)?.echeance).toBe("j90");
    expect(signalements).toHaveLength(1); // pas de signalement en double non plus
    // Le second passage réutilise la même clé, donc met à jour sans doublon.
    expect(ecrireLigne).toHaveBeenCalledWith(
      expect.objectContaining({ url, echeance: "j90" }),
      `suivi-j90:${url}`,
    );
  });

  it("une page noindex n'est jamais signalée à l'élagage", async () => {
    const { dp, lignes, signalements } = deps();
    const b = await tacheApresPublication([contenu({ indexable: false })], dp, env);
    expect(lignes).toHaveLength(2); // le suivi des mesures reste utile
    expect(b.signalements).toBe(0);
    expect(signalements).toHaveLength(0);
  });

  it("une catégorie legal ou conversion n'est jamais signalée à l'élagage", async () => {
    for (const categorie of ["legal", "conversion"]) {
      const { dp, signalements } = deps();
      const b = await tacheApresPublication([contenu({ categorie })], dp, env);
      expect(b.signalements).toBe(0);
      expect(signalements).toHaveLength(0);
    }
  });
});

describe("tâche après publication : maillage entrant (B13)", () => {
  it("à J+7, un maillage insuffisant crée un signalement, sans rien modifier", async () => {
    const { dp, signalements } = deps({
      lireSourcesMaillage: vi.fn(async () => [
        {
          id: "s1",
          url: "https://axion-ia.com/fr/blog/source-1",
          corpsHtml: '<a href="/fr/blog/contenu">un</a>',
        },
      ]),
    });
    const b = await tacheApresPublication([contenu({ publieLe: ilYA(10) })], dp, env);
    const maillage = signalements.filter(
      (s) => (s as { famille?: string }).famille === "liens-entrants",
    );
    expect(maillage).toHaveLength(1);
    expect(b.signalements).toBe(maillage.length); // pas de revue d'élagage à J+28
  });

  it("un corpus indisponible est non évalué et ne marque pas l'échéance", async () => {
    const { dp } = deps({ lireSourcesMaillage: vi.fn(async () => null) });
    const b = await tacheApresPublication([contenu({ publieLe: ilYA(10) })], dp, env);
    expect(b.nonEvalues).toBe(1);
    expect(dp.marquer).not.toHaveBeenCalledWith(expect.stringContaining("maillage-j7:"));
  });

  it("avant J+7, le maillage n'est pas mesuré", async () => {
    const { dp } = deps();
    await tacheApresPublication([contenu({ publieLe: ilYA(3) })], dp, env);
    expect(dp.lireSourcesMaillage).not.toHaveBeenCalled();
  });

  it("le corpus est lu une seule fois pour plusieurs contenus dus", async () => {
    const { dp } = deps();
    const contenus = [
      contenu({ id: "c1", url: "https://axion-ia.com/fr/blog/un", publieLe: ilYA(10) }),
      contenu({ id: "c2", url: "https://axion-ia.com/fr/blog/deux", publieLe: ilYA(10) }),
    ];
    await tacheApresPublication(contenus, dp, env);
    expect(dp.lireSourcesMaillage).toHaveBeenCalledTimes(1);
  });
});
