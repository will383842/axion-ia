/**
 * AUD-L2 : une seule liste d'interdits pour les articles et les dérivés (vidéo, épingle, image,
 * pages collaborateurs). Chaque exemple est refusé par CHAQUE garde ; les phrases saines passent.
 */
import { describe, expect, it } from "vitest";
import { detecterInterdits, type CodeInterdit } from "../interdits-publication";
import { controlerContenu } from "@/server/videos/gardes-contenu";
import { publicationValide } from "@/server/videos/__tests__/fixtures";
import { premierTexteInterdit } from "@/server/epingles/textes-interdits";
import { extraitRefuseImage } from "@/server/image-bank/utils/forbidden-claims";
import { controlerSection } from "@/server/content-gen/pages-collaborateurs/controles";
import { questionsEnvoyeesAuModele } from "@/server/content-gen/pages-collaborateurs/questions-envoyees";

const OPTS = { actualite: false, financementPublicAutorise: false };

const REFUSES: ReadonlyArray<readonly [CodeInterdit, string]> = [
  ["faux-client", "Dupont Menuiserie a gagné 12 heures par semaine."],
  ["faux-client", "La menuiserie Dupont a économisé 8 000 euros."],
  ["promesse-conformite", "Une journée suffit pour être en conformité avec l'AI Act."],
  ["promesse-conformite", "Soyez en règle avec la loi sur l’IA en une journée."],
  ["promesse-garantie", "Un résultat garanti dès le premier mois."],
  ["fausse-equipe-locale", "Notre équipe locale de Marseille vous reçoit."],
  ["fausse-equipe-locale", "Passez voir notre agence de Dijon."],
  ["superlatif-marche", "Axion-IA, numéro un de l'IA."],
  ["superlatif-marche", "Nous sommes n°1 en France."],
  ["superlatif-marche", "Le leader du marché de l'IA."],
  ["superlatif-marche", "Des centaines de clients nous font confiance."],
  ["ancienne-offre", "Demandez votre Diagnostic IA."],
  ["suppression-postes", "Supprimez des postes grâce à l'IA."],
  ["suppression-postes", "L'IA vous permet la suppression de postes."],
];

const SAINES: ReadonlyArray<string> = [
  "Nous intervenons dans vos locaux, partout en France.",
  "Une journée ne suffit pas pour être en conformité avec l'AI Act.",
  "La priorité du dirigeant reste son temps.",
  "Notre équipe prépare la journée avec vous.",
  "Une menuiserie peut gagner du temps sur ses devis.",
  "L'IA ne sert pas à supprimer des postes.",
  "Ce projet se fait sans suppression de postes.",
  "Comment garantir la conformité RGPD de vos données.",
  "Aider vos équipes à suivre des centaines de clients.",
  "Notre agence de communication relit vos textes.",
];

const video = (texte: string) =>
  controlerContenu(publicationValide({ transcription: texte }), {
    qualiopiCertificationObtenue: false,
    ofPublicDisclosure: false,
    nomsClientsInterdits: [],
  });

const question = questionsEnvoyeesAuModele()[0]!;
const page = (texte: string) =>
  controlerSection(question.id, texte, texte, { max: 2000, villePropre: null });

describe("chaque exemple est refusé par chaque garde", () => {
  for (const [code, phrase] of REFUSES) {
    it(phrase, () => {
      expect(detecterInterdits(phrase, OPTS).map((d) => d.code)).toContain(code);
      expect(video(phrase).map((v) => v.regle)).toContain("interdit_commun");
      expect(premierTexteInterdit(phrase, "/fr/roi")).not.toBeNull();
      expect(extraitRefuseImage("alt", {}, phrase)).not.toBeNull();
      expect(page(phrase)).toContain("mot_interdit");
    });
  }
});

describe("les phrases saines passent partout", () => {
  for (const phrase of SAINES) {
    it(phrase, () => {
      expect(detecterInterdits(phrase, OPTS)).toEqual([]);
      expect(video(phrase)).toEqual([]);
      expect(premierTexteInterdit(phrase, "/fr/roi")).toBeNull();
      expect(extraitRefuseImage("alt", {}, phrase)).toBeNull();
      // « poste » est déjà refusé par la règle propre des pages collaborateurs.
      if (!phrase.includes("poste")) expect(page(phrase)).not.toContain("mot_interdit");
    });
  }
});

describe("exceptions", () => {
  it("« priorité numéro un » reste permis dans un article", () => {
    expect(detecterInterdits("La priorité numéro un du dirigeant reste son temps.", OPTS)).toEqual(
      [],
    );
  });
  it("une question n'est pas une promesse", () => {
    const codes = detecterInterdits("L'audit propose-t-il de supprimer des postes ?", OPTS);
    expect(codes).toEqual([]);
  });
  it("Grenoble (siège réel) n'est pas pris pour une fausse équipe", () => {
    const codes = detecterInterdits("Notre équipe de Grenoble.", OPTS).map((d) => d.code);
    expect(codes).not.toContain("fausse-equipe-locale");
  });
});

describe("vidéo : prix officiel seulement", () => {
  it("refuse 990 euros", () => {
    expect(video("La journée coûte 990 euros.").map((v) => v.regle)).toContain("prix_non_officiel");
  });
  it("accepte 1 490 € HT", () => {
    expect(video("La Journée IA est à 1 490 € HT.")).toEqual([]);
  });
});
