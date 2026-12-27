// Couverture render — TOUS les templates email (P2 2026-06-21).
//
// Garde-fou : chaque template enregistré rend un subject + HTML + texte non
// vides en FR et EN, NE FUIT AUCUNE trace Estonie/OÜ (l'entité est une SAS
// française), et affiche le footer légal France. Empêche toute régression de
// layout ou de bascule France→Estonie sur l'ensemble du parc email.

import { texteAvenantExemple } from "@/server/email/apercu/payloads-exemple";
import { SITE_URL } from "@/lib/site-url";
import { describe, it, expect } from "vitest";
import { renderEmailTemplate, EMAIL_TEMPLATE_NAMES } from "./index";

// Payload « superset » : les templates ignorent les champs inconnus et ont des
// fallbacks, donc une seule charge couvre tous les cas (rendu non vide garanti).
const PAYLOAD: Record<string, unknown> = {
  // `apporteur-avenant-appel-enregistre` : la copie de l'avenant accepté (le rendu échoue sans elle).
  texteAvenant: texteAvenantExemple(),
  // E-mail 1 de changement de compte : exige https, l'hôte du site et le chemin de demande.
  lienConfirmer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande/signature-a`,
  lienBloquer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande/signature-b`,
  // Changement d'adresse e-mail (plan 2026-12-12) : liens signés d'un chemin propre, et la boîte qui reçoit.
  lienConfirmerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande/signature-a`,
  lienOpposerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande/signature-b`,
  pourAdresse: "ancienne",
  nouveauMasque: "n***@exemple.invalid",
  contactName: "Jean Dupont",
  invoiceNumber: "F-2026-0001",
  amountTtc: "1 200,00 €",
  amountOverdue: "1 200,00 €",
  amountDue: "1 200,00 €",
  dueDate: "20/05/2026",
  daysOverdue: 30,
  deadlineDate: "30/06/2026",
  installmentNumber: "2/4",
  regularizeUrl: "https://axion-ia.com/contact",
  checkoutUrl: "https://example.com/pay",
  expiresAt: "2026-06-30",
  signUrl: "https://example.com/sign",
  reason: "Mise à jour des conditions",
  interventionType: "essentielle",
  bookingDate: "2026-06-15",
  newDate: "2026-07-01",
  meetingDate: "2026-06-15 09:00",
  scheduledAt: "2026-06-15T09:00:00.000Z",
  durationMin: 45,
  durationMinutes: 45,
  cadrageId: "00000000-0000-0000-0000-000000000002",
  visioUrl: "https://meet.example.com/x",
  feedbackUrl: "https://example.com/feedback",
  quoteNumber: "D-2026-0001",
  validUntil: "2026-07-15",
  quoteUrl: "https://example.com/quote",
  paidAt: "2026-05-13",
  paymentType: "deposit",
  bookingId: "00000000-0000-0000-0000-000000000001",
  subject: "Votre demande — Axion-IA",
  bodyMarkdown: "Bonjour,\n\nMerci de votre message, voici notre retour.",
  numero: "AXI-CONV-2026-001",
  intituleFormation: "IA appliquée aux entreprises",
  // Le gabarit de demande de présence refuse de se rendre sans lien (jamais de repli).
  lienPresence: "https://axion-ia.com/fr/portail/presence/jeton",
  // Espace client (L3) : le rendu refuse de partir sans son lien d'accès (jamais de repli).
  lienEspaceClient: `https://${new URL(SITE_URL).host}/fr/espace-client/acces/jeton-de-demonstration`,
  // Changement de session (L5d) : le rendu refuse de partir sans « cas » connu.
  cas: "modification",
  changements: ["dates"],
};

// Règle « appel réel » (lot S3) : ces gabarits exigent une charge `v: 1` (échec franc sinon, pas de repli).
const CHARGE_APPEL: Record<string, unknown> = {
  v: 1,
  entreprise: "Atelier Démo",
  limite: "18 h 00",
  dateFin: "15 septembre 2026",
  question: "Quelle était la durée de l'appel ?",
  decision: "déclaration maintenue",
  motif: "durée cohérente avec l'historique",
};

const ESTONIA_LEAKS = ["oü", "estoni", "tallinn", "aki.ee", "registrikood", "eesti"];

describe("Couverture render — tous les templates email", () => {
  it("expose au moins 35 templates enregistrés", () => {
    expect(EMAIL_TEMPLATE_NAMES.length).toBeGreaterThanOrEqual(35);
  });

  for (const name of EMAIL_TEMPLATE_NAMES) {
    for (const locale of ["fr", "en"] as const) {
      it(`${name} (${locale}) : rend + zéro fuite Estonie + footer France`, async () => {
        const r = await renderEmailTemplate(
          name,
          locale,
          name.startsWith("demande-appel-") ? { ...PAYLOAD, ...CHARGE_APPEL } : PAYLOAD,
        );

        // Rendu non vide.
        expect(r.subject.length).toBeGreaterThan(3);
        expect(r.html).toContain("<html");
        expect(r.html.length).toBeGreaterThan(400);
        expect(r.text.length).toBeGreaterThan(40);

        // Zéro fuite Estonie/OÜ (sujet + html + texte).
        const blob = `${r.subject} ${r.html} ${r.text}`.toLowerCase();
        for (const leak of ESTONIA_LEAKS) {
          expect(blob, `${name} (${locale}) ne doit pas contenir « ${leak} »`).not.toContain(leak);
        }

        // Footer légal France (forme juridique SAS).
        expect(r.html).toContain(locale === "fr" ? "SAS française" : "French company (SAS)");
      });
    }
  }
});
