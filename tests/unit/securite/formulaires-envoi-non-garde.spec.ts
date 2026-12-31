/**
 * @vitest-environment node
 *
 * Pour chaque formulaire : si l'envoi retenu n'a PAS pu être gardé, la personne lit un refus, jamais
 * « envoyé ». S'il est gardé sans un fichier, l'écran le dit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { retenir } = vi.hoisted(() => ({ retenir: vi.fn() }));

vi.mock("@/server/securite/envois-pieges", () => ({
  MESSAGE_NON_GARDE: "NON_GARDE",
  retenirEnvoiPiege: retenir,
  retirerEnvoisRetenus: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  reserverTentative: async () => ({ allowed: true, rendre: async () => {} }),
}));
vi.mock("@/lib/client-ip", async (original) => ({
  ...(await original<typeof import("@/lib/client-ip-core")>()),
  getClientIp: async () => "203.0.113.7",
  getClientUserAgent: async () => "essai",
}));
vi.mock("@/server/reviews/invitation-lecture", () => ({
  lireInvitation: async (_i: string, _j: string, public_: string) => ({
    ok: true,
    invitation: { id: "i", role: public_ === "collaborateur" ? "formateur" : "client" },
  }),
}));
vi.mock("@/features/avis-collaborateurs/roles", async (original) => ({
  ...(await original<object>()),
  estRoleCollaborateur: () => true,
}));
vi.mock("@/lib/barometre-questionnaire/constantes", async (original) => ({
  ...(await original<typeof import("@/lib/barometre-questionnaire/constantes")>()),
  estOuvert: () => true,
}));

import { HASH_OK, UTILISATEUR } from "@/lib/barometre-questionnaire/__tests__/_commun";
import { envoyerReponsesBarometre } from "@/server/actions/barometre-questionnaire/envoyer";
import { submitJobApplicationAction } from "@/features/job-application/actions";
import { submitPodcastRequestAction } from "@/features/podcast-request/actions";
import { submitReviewAction } from "@/features/review-submission/actions";
import { deposerAvisInvitation } from "@/features/review-submission/depot-invitation";
import { deposerAvisCollaborateur } from "@/features/avis-collaborateurs/depot";
import { submitRoiReportAction } from "@/features/roi-report/actions";
import { submitCommercialApplicationAction } from "@/features/commercial-application/actions";
import { submitLeadApporteurAction } from "@/features/commercial-application/lead-actions";
import { demanderGuideAction } from "@/features/guide-ia/actions";
import { envoyerQuestionnaireAction } from "@/server/actions/equipe/questionnaire";
import { submitUnifiedContactAction } from "@/features/unified-contact/actions";
import { submitBarometerResponse } from "@/server/actions/observatoire/public";
import { ajouterALObservatoire } from "@/server/actions/score-ia-pme/ajouter-a-l-observatoire";
import { REPONSES_VALIDES } from "@/server/actions/score-ia-pme/__tests__/_commun";
import { REGION_SLUGS, SECTOR_SLUGS } from "@/content/observatoire/questions";
import { CONSENT_VERSION } from "@/lib/score-ia-pme/constantes";

const fd = () => {
  const f = new FormData();
  f.set("ax_reserve", "rempli");
  return f;
};
type Action = (...args: never[]) => Promise<unknown>;
const avecEtat = (a: Action) => () => a({} as never, fd() as never);

const reponses = () => ({
  ...REPONSES_VALIDES,
  useCases: ["automation"],
  tools: ["chatgpt"],
  barriers: ["budget"],
  sector: SECTOR_SLUGS[0],
  region: REGION_SLUGS[0],
  consentement: true,
  consentVersion: CONSENT_VERSION,
  codeRetraitHash: HASH_OK,
  website: "rempli",
  startedAt: Date.now() - 60_000,
});

const FORMULAIRES: [string, () => Promise<unknown>][] = [
  ["candidature-emploi", avecEtat(submitJobApplicationAction as Action)],
  ["podcast", avecEtat(submitPodcastRequestAction as Action)],
  ["avis", avecEtat(submitReviewAction as Action)],
  ["avis sur invitation", () => deposerAvisInvitation(fd())],
  ["avis collaborateur", () => deposerAvisCollaborateur(fd())],
  ["rapport ROI", avecEtat(submitRoiReportAction as Action)],
  ["candidature commerciale", avecEtat(submitCommercialApplicationAction as Action)],
  ["lead apporteur", avecEtat(submitLeadApporteurAction as Action)],
  ["guide IA", avecEtat(demanderGuideAction as Action)],
  ["questionnaire équipe", avecEtat(envoyerQuestionnaireAction as Action)],
  ["contact", avecEtat(submitUnifiedContactAction as Action)],
  [
    "observatoire",
    () => {
      // Schéma strict : les champs propres au Score sont retirés.
      const horsSchema = ["consentement", "consentVersion", "codeRetraitHash"];
      const saisie = Object.entries(reponses()).filter(([cle]) => !horsSchema.includes(cle));
      return submitBarometerResponse(Object.fromEntries(saisie));
    },
  ],
  ["score vers l'observatoire", () => ajouterALObservatoire(reponses())],
];

beforeEach(() => retenir.mockReset().mockResolvedValue(false));

describe("envoi retenu mais NON gardé", () => {
  it.each(FORMULAIRES)("%s : un refus lisible, jamais un succès", async (_nom, envoyer) => {
    const r = await envoyer();
    expect(retenir).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).toContain("NON_GARDE");
    expect(r).not.toMatchObject({ ok: true });
  });
});

describe("gardé, mais un fichier ne l'a pas été", () => {
  beforeEach(() => retenir.mockResolvedValue({ fichiersNonGardes: 1 }));

  it("candidature, avis et questionnaire le disent", async () => {
    expect(await avecEtat(submitJobApplicationAction as Action)()).toMatchObject({
      ok: true,
      fichiersNonEnregistres: true,
    });
    expect(await avecEtat(submitReviewAction as Action)()).toMatchObject({ photoEcartee: true });
    expect(await avecEtat(envoyerQuestionnaireAction as Action)()).toMatchObject({
      photo: "echec",
    });
    expect(await deposerAvisInvitation(fd())).toMatchObject({ ok: false, code: "photo" });
    expect(await deposerAvisCollaborateur(fd())).toMatchObject({ ok: false, code: "photo" });
  });
});

describe("baromètre envoyé en moins de 3 secondes (ou horloge en avance)", () => {
  const rapide = () => ({
    ...UTILISATEUR,
    codeRetraitHash: HASH_OK,
    startedAt: Date.now() + 60_000,
  });

  it("gardé, sans IP ni adresse, avec l'empreinte de retrait", async () => {
    retenir.mockResolvedValue({ fichiersNonGardes: 0 });
    expect(await envoyerReponsesBarometre(rapide())).toEqual({ ok: true });
    expect(retenir.mock.calls[0]![3]).toEqual({
      anonyme: true,
      codeRetraitHash: HASH_OK,
      motif: "delai",
    });
  });

  it("non gardé : jamais « envoyé »", async () => {
    expect(await envoyerReponsesBarometre(rapide())).toEqual({ ok: false, error: "NON_GARDE" });
  });
});
