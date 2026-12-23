/** AUD-L2d : trois refus à tort retirés, sans rien laisser passer de grave. */
import { describe, expect, it } from "vitest";
import { detecterInterdits } from "../interdits-publication";
import { controlerContenu } from "@/server/videos/gardes-contenu";
import { publicationValide } from "@/server/videos/__tests__/fixtures";

const OPTS = { actualite: false, financementPublicAutorise: false };
const codes = (t: string) => detecterInterdits(t, OPTS).map((d) => d.code);

describe("conforme suivi d'un délai : refusé seulement s'il s'agit de droit", () => {
  it.each([
    "Livré conforme au cahier des charges en 48 heures.",
    "Un site conforme à votre maquette en une semaine.",
    "Des visuels conformes aux attentes en un jour.",
    "Un livrable conforme avec la commande sous 24 heures.",
  ])("passe : %s", (p) => {
    expect(codes(p)).not.toContain("promesse-conformite");
  });

  it.each([
    "Vous serez conforme au RGPD en 48 heures.",
    "Vous serez conforme à la loi en une semaine.",
    "Soyez conforme au règlement européen en un jour.",
    "Soyez conforme aux recommandations de la CNIL en 48 heures.",
    "Un outil conforme à l'AI Act en une journée.",
    "Un atelier conforme aux normes en une semaine.",
    "Un dossier conforme à vos obligations légales en 48 heures.",
    "Une conformité réglementaire : soyez conforme au référentiel en un jour.",
    "Vous serez conforme au devis et vous serez conforme en 48 heures.",
    "Livré conforme au devis en 48 heures, conformité garantie.",
    "Vous serez conforme à 100 % en 48 heures.",
  ])("refusée : %s", (p) => {
    expect(codes(p)).toContain("promesse-conformite");
  });
});

const regles = (transcription: string) =>
  controlerContenu(publicationValide({ transcription }), {
    qualiopiCertificationObtenue: false,
    ofPublicDisclosure: true,
    nomsClientsInterdits: [],
  }).map((v) => v.regle);

describe("transcription : prix d'un outil tiers nommé en sujet", () => {
  it.each([
    "ChatGPT coûte 20 euros par mois.",
    "Claude est à 18 euros par mois.",
    "Microsoft Copilot est facturé 28 euros par utilisateur.",
    "Zapier passe à 30 euros par mois.",
    "Bonjour à tous. ChatGPT Plus coûte 23 euros.",
  ])("passe : %s", (p) => {
    expect(regles(p)).not.toContain("prix_non_officiel");
  });

  it.each([
    "Axion coûte 990 euros.",
    "ChatGPT coûte 20 euros et notre accompagnement 990 euros.",
    "ChatGPT coûte 20 euros, la prestation coûte 800 euros.",
    "Ça coûte 2 500 euros.",
    "Cela est facturé 800 euros.",
    "Elle passe à 300 euros.",
    "Audit IA est à 500 euros.",
    "Formation Claude coûte 900 euros.",
    "La Journée IA est à 990 euros.",
    "Cet outil coûte 20 euros par mois.",
  ])("signalé : %s", (p) => {
    expect(regles(p)).toContain("prix_non_officiel");
  });
});

const mots = (n: number) => Array.from({ length: n }, () => "alors").join(" ");

describe("transcription sans ponctuation : découpée avant d'être jugée", () => {
  it("une attribution à un tiers n'écarte pas toute la transcription", () => {
    const t = `chez Microsoft on voit ça ${mots(80)} la prestation coûte 800 euros`;
    expect(regles(t)).toContain("prix_non_officiel");
  });

  it("le prix proche de son attribution reste écarté", () => {
    const t = `${mots(80)} chez Microsoft la licence coûte 28 euros`;
    expect(regles(t)).not.toContain("prix_non_officiel");
  });

  it.each([37, 38, 39, 40])("un montant n'est jamais coupé en deux (%i mots avant)", (n) => {
    expect(regles(`${mots(n)} 2 500 euros ${mots(40)}`)).toContain("prix_non_officiel");
  });

  it("un morceau du milieu n'est pas un début de phrase", () => {
    const t = `${mots(40)} Zapier coûte 30 euros ${mots(30)}`;
    expect(regles(t)).toContain("prix_non_officiel");
  });
});

describe("transcription : le nom d'une de nos offres n'est pas un tiers (AUD-L2e)", () => {
  it("Coaching IA coûte 300 euros est jugé comme notre offre", () => {
    expect(regles("Coaching IA coûte 300 euros.")).toContain("prix_non_officiel");
  });

  it.each([
    "Coaching",
    "Diagnostic IA",
    "Journee IA",
    "Intervention 1-to-1",
    "Bras Droit IA",
    "Vision IA",
    "Pilote IA",
    "Mission PME",
    "Mission Multi-sites",
    "Grand Programme",
    "IA Custom",
    "IA Express",
    "IA Fondamentaux",
    "IA Commercial",
    "IA Transformation",
    "IA Intégration Métier",
    "Claude Découverte",
    "Claude Decouverte",
    "Claude Créateur",
    "Claude Createur",
    "Claude Architecte",
  ])("notre offre reste jugée : %s", (nom) => {
    expect(regles(`${nom} coûte 333 euros.`)).toContain("prix_non_officiel");
  });

  it.each([
    "ChatGPT Plus coûte 20 dollars par mois.",
    "ChatGPT Plus coûte 23 euros par mois.",
    "Microsoft Copilot coûte 30 dollars.",
    "Microsoft Copilot coûte 30 euros.",
    "Copilot Studio coûte 190 euros par mois.",
    "Claude Pro est à 18 euros par mois.",
    "Mistral IA coûte 15 euros par mois.",
    "Microsoft Copilot coûte 30 dollars par collaborateur.",
    "ChatGPT Team coûte 25 dollars par collaborateur et par mois.",
    "Notion AI coûte 10 euros pour chaque dirigeant.",
    "Zapier coûte 20 euros par mois pour une automatisation.",
    "Make coûte 9 euros par mois pour une intégration.",
    "GitHub Copilot coûte 10 dollars par mois pour le codage.",
    "Wix coûte 17 euros par mois pour un site web.",
    "Zendesk coûte 55 euros par mois, maintenance comprise.",
  ])("un vrai tiers reste un tiers : %s", (p) => {
    expect(regles(p)).not.toContain("prix_non_officiel");
  });
});
