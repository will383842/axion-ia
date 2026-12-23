/**
 * AUD-L2b (relecture de la PR 4650) : le français courant passe, les phrases interdites restent
 * refusées, « Diagnostic IA » est un simple avertissement, les dérivés voient les anciens slogans.
 */
import { describe, expect, it, vi } from "vitest";
import {
  detecterAvertissements,
  detecterInterdits,
  premierInterditDerive,
  type CodeInterdit,
} from "../interdits-publication";
import { controlerContenu } from "@/server/videos/gardes-contenu";
import { publicationValide } from "@/server/videos/__tests__/fixtures";
import { premierTexteInterdit } from "@/server/epingles/textes-interdits";
import { extraitRefuseImage } from "@/server/image-bank/utils/forbidden-claims";
import { controlerSection } from "@/server/content-gen/pages-collaborateurs/controles";
import { questionsEnvoyeesAuModele } from "@/server/content-gen/pages-collaborateurs/questions-envoyees";
import { checkDoctrine } from "@/server/content-gen/quality/doctrine-check";
import { verdictRequete } from "@/server/seo-pilotage/donnees/interdits";

vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn().mockResolvedValue([]) } },
}));

const OPTS = { actualite: false, financementPublicAutorise: false };
const codes = (t: string) => detecterInterdits(t, OPTS).map((d) => d.code);

const PASSENT: ReadonlyArray<string> = [
  "En règle générale, un audit se fait en une journée.",
  "En règle générale, vous êtes prêt en une journée.",
  "Le module n° 1 de la formation porte sur les bases.",
  "Le module numéro 1 de la formation porte sur les bases.",
  "L'outil aide à répondre à des centaines de clients.",
  "Vous pouvez répondre à plus de centaines de clients.",
  "Mistral, leader français, propose un modèle.",
  "Toute entreprise a gagné 2 heures par jour grâce à l'électricité.",
  "Mon entreprise a gagné 2 heures par semaine.",
  "Aucune entreprise a gagné 10 % sans effort.",
  "Selon l'Insee, la société Dupont a augmenté de 5 % son effectif (source : insee.fr).",
  "Il faut supprimer un poste de dépense inutile.",
  "Vous pouvez supprimer des postes de coûts.",
  "Sujet évité : « l'IA va supprimer des postes ».",
];

const REFUSEES: ReadonlyArray<readonly [CodeInterdit, string]> = [
  ["promesse-conformite", "Soyez en règle avec le RGPD en une journée."],
  ["promesse-conformite", "Une journée suffit pour être en règle avec la loi."],
  ["promesse-conformite", "Mettez-vous en conformité AI Act en une journée."],
  ["superlatif-marche", "Axion-IA, leader français de l'IA."],
  ["superlatif-marche", "Nous sommes le leader du marché."],
  ["superlatif-marche", "Notre cabinet, numéro 1 de la formation."],
  ["superlatif-marche", "Nous avons déjà des centaines de clients."],
  ["superlatif-marche", "Rejoignez nos centaines de clients."],
  ["faux-client", "La société Dupont a gagné 12 heures par semaine."],
  ["faux-client", "Entreprise Martin a économisé 8 000 euros."],
  ["suppression-postes", "Supprimez des postes grâce à l'IA."],
  ["suppression-postes", "Supprimer un poste devient possible."],
];

describe("français courant : permis", () => {
  it.each(PASSENT)("%s", (p) => {
    expect(codes(p)).toEqual([]);
  });
});

describe("toujours refusé", () => {
  it.each(REFUSEES)("%s : %s", (code, p) => {
    expect(codes(p)).toContain(code);
  });
});

describe("non bloquant de la relecture", () => {
  it("une négation plus tôt dans la phrase n'excuse pas la promesse", () => {
    expect(codes("N'attendez pas : soyez en règle avec le RGPD en une journée.")).toContain(
      "promesse-conformite",
    );
  });
  it("« Notre équipe d'Axion-IA » n'est pas une fausse équipe", () => {
    expect(codes("Notre équipe d'Axion-IA vous répond.")).toEqual([]);
  });
});

describe("« Diagnostic IA » : avertissement, jamais un blocage", () => {
  const phrase = "Demandez votre Diagnostic IA.";
  it("n'est pas un interdit, mais un avertissement", () => {
    expect(codes(phrase)).toEqual([]);
    expect(detecterAvertissements(phrase, OPTS).map((d) => d.code)).toEqual(["ancienne-offre"]);
    expect(premierInterditDerive(phrase)).toBeNull();
  });
  it("est noté par le contrôle de doctrine sans retenir l'article", async () => {
    const r = await checkDoctrine(`Axion-IA.com : audit et intervention. ${phrase}`);
    expect(r.blockingViolations.map((v) => v.pattern)).not.toContain("ancienne-offre");
    expect(r.warnings.map((v) => v.pattern)).toContain("ancienne-offre");
  });
  it("n'exclut pas une requête des propositions SEO", () => {
    expect(verdictRequete("diagnostic ia gratuit").exclue).toBe(false);
  });
});

const video = (texte: string) =>
  controlerContenu(publicationValide({ transcription: texte }), {
    qualiopiCertificationObtenue: false,
    ofPublicDisclosure: false,
    nomsClientsInterdits: [],
  });
const question = questionsEnvoyeesAuModele()[0]!;
const SLOGAN = "Axion-IA.com, le cabinet IA opérationnel.";

describe("anciens slogans refusés dans les dérivés", () => {
  it("vidéo", () => {
    expect(video(SLOGAN).map((v) => v.regle)).toContain("interdit_commun");
  });
  it("épingle", () => {
    expect(premierTexteInterdit(SLOGAN, "/fr/roi")?.motif).toBe("ancien-slogan");
  });
  it("image", () => {
    expect(extraitRefuseImage("alt", {}, SLOGAN)).not.toBeNull();
  });
  it("page collaborateur", () => {
    expect(
      controlerSection(question.id, SLOGAN, SLOGAN, { max: 2000, villePropre: null }),
    ).toContain("mot_interdit");
  });
  it("mais pas dans le contrôle des articles publiés", () => {
    expect(codes(SLOGAN)).toEqual([]);
  });
});

describe("galerie : la phrase du site reste permise", () => {
  it("image", () => {
    const phrase = "Vous entendez parler de l'IA partout, sans savoir par où commencer ?";
    expect(extraitRefuseImage("description", {}, phrase)).toBeNull();
  });
});

describe("vidéo : prix d'un tiers dans la transcription", () => {
  it("ne refuse pas la demande", () => {
    expect(video("Cet outil coûte 20 euros par mois chez son éditeur.")).toEqual([]);
  });
  it("mais un prix à nous non officiel reste refusé", () => {
    expect(video("La journée coûte 990 euros.").map((v) => v.regle)).toContain("prix_non_officiel");
  });
});
