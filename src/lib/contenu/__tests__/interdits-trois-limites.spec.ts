/** AUD-L2c : trois limites de la liste commune d'interdits fermées. */
import { describe, expect, it } from "vitest";
import { detecterInterdits } from "../interdits-publication";
import { controlerContenu } from "@/server/videos/gardes-contenu";
import { publicationValide } from "@/server/videos/__tests__/fixtures";

const OPTS = { actualite: false, financementPublicAutorise: false };
const codes = (t: string) => detecterInterdits(t, OPTS).map((d) => d.code);

describe("limite 1 : promesse de conformité sans mot de droit", () => {
  it.each([
    "Nous assurons votre mise en conformité en une journée.",
    "Devenez conforme en un jour.",
    "Vous serez en conformité sous 24 heures.",
    "Nous garantissons votre conformité en une semaine.",
    "Une semaine suffit pour être conforme.",
    "En 48 heures, vous serez conforme.",
    "Mettez-vous en règle avec la loi en une semaine.",
  ])("refusée : %s", (p) => {
    expect(codes(p)).toContain("promesse-conformite");
  });

  it.each([
    "En règle générale, un audit se fait en une journée.",
    "En règle générale, vous êtes prêt en une semaine.",
    "Soyez en règle avec vos clients en une journée.",
    "Une journée ne suffit pas pour être conforme.",
    "La mise en conformité prend plusieurs mois.",
    "Le responsable conformité intervient une semaine sur deux.",
    "Comment rester conforme dans la durée ?",
  ])("passe : %s", (p) => {
    expect(codes(p)).not.toContain("promesse-conformite");
  });
});

describe("limite 2 : « selon » n'excuse plus un résultat d'entreprise nommée", () => {
  it.each([
    "Selon son dirigeant, Dupont Menuiserie a gagné 12 heures par semaine.",
    "La menuiserie Dupont a économisé 8 000 euros selon son gérant.",
    "Selon l'Insee, la société Martin a réduit ses coûts de 30 %.",
    "Dupont Menuiserie a gagné 12 heures selon une étude.",
    "La société Martin a gagné 3 heures par jour, source : .",
  ])("refusée : %s", (p) => {
    expect(codes(p)).toContain("faux-client");
  });

  it.each([
    "La société Dupont a augmenté de 5 % son effectif (source : insee.fr).",
    "Source : Les Échos, la société Martin a réduit ses coûts de 30 %.",
    "La menuiserie Dupont a économisé 8 000 euros (https://www.lesechos.fr/article).",
    "Selon la presse, la société Martin a gagné 2 heures par jour, voir http://exemple.fr/a.",
    "Selon son dirigeant, une menuiserie peut gagner du temps.",
  ])("passe : %s", (p) => {
    expect(codes(p)).not.toContain("faux-client");
  });
});

const regles = (transcription: string) =>
  controlerContenu(publicationValide({ transcription }), {
    qualiopiCertificationObtenue: false,
    ofPublicDisclosure: true,
    nomsClientsInterdits: [],
  }).map((v) => v.regle);

describe("limite 3 : prix non officiel dans une transcription", () => {
  it.each([
    "Comptez 990 euros pour la demi-heure.",
    "Ça coûte 2 500 € seulement.",
    "Le tarif est de 300 euros par mois.",
    "Cet outil coûte 20 euros par mois chez son éditeur.",
    "La Journée IA est à 990 euros (source : notre site).",
    "Chez Axion-IA, c'est 990 euros.",
    "Selon son dirigeant, c'est 500 euros.",
    "Source : https://exemple.fr. La prestation coûte 800 euros.",
  ])("signalé : %s", (p) => {
    expect(regles(p)).toContain("prix_non_officiel");
  });

  it.each([
    "La Journée IA est à 1 490 € HT.",
    "Cet outil coûte 20 euros par mois (source : openai.com).",
    "L'abonnement est à 30 euros, voir https://exemple.fr/tarifs.",
    "Chez Microsoft, la licence coûte 28 euros.",
    "La société Dupont facture 450 euros la visite.",
    "Cet outil coûte vingt minutes de réglage.",
  ])("passe : %s", (p) => {
    expect(regles(p)).not.toContain("prix_non_officiel");
  });
});
