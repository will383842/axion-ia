/**
 * Nettoyage des rapports d'erreur : contrôle sur l'évènement ENTIER.
 * Toutes les valeurs sont inventées.
 */
import { describe, expect, it } from "vitest";

import {
  corpsAIgnorer,
  piiScrubBeforeSend,
  piiScrubBeforeSendTransaction,
} from "@/lib/observability/sentry-pii-scrub";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
/** Volontairement sans forme reconnaissable : seule la route permet de le masquer. */
const V = "valeurInventee-Q7x";

const CHEMINS: ReadonlyArray<[string, string]> = [
  ["dossier apporteur", `/apporteur/dossier/${ID}/${V}/commissions`],
  ["compte apporteur", `/apporteur/dossier/compte/${ID}/${V}`],
  ["demande de contrat", `/apporteur/dossier/demande-contrat/${ID}/${V}`],
  ["dossier formateur", `/formateur/dossier/${ID}/${V}`],
  ["connexion formateur", `/fr/espace-formateur/connexion/${V}`],
  ["mission formateur", `/fr/espace-formateur/mission/${V}`],
  ["connexion ressources", `/fr/espace-ressources/connexion/${V}`],
  ["accès stagiaire", `/fr/portail/acces/${V}`],
  ["enquête stagiaire", `/fr/portail/enquete/${V}`],
  ["signature", `/fr/portail/signer/${V}`],
  ["avis collaborateur", `/fr/avis/collaborateur/${ID}/${V}`],
  ["avis invité", `/fr/avis/donner/${ID}/${V}`],
  ["document", `/document/${ID}/${V}`],
  ["questionnaire", `/questionnaire/${ID}/${V}`],
  ["questionnaire préalable", `/questionnaire/preaudit/${ID}/${V}`],
  ["rappels", `/questionnaire/rappels/${ID}/${V}`],
  ["questionnaire préalable, api", `/api/questionnaire-preaudit/${ID}/${V}/brouillon`],
  ["suivi de financement", `/api/qualiopi/suivi-opco/${V}/dossier`],
  ["désinscription", `/fr/desabonnement?token=${V}`],
  ["complément de candidature", `/fr/candidature/complement?a=1&jeton=${V}`],
];

/** Le même lien posé à tous les endroits d'un évènement. */
function evenement(chemin: string) {
  const url = `https://axion-ia.com${chemin}`;
  const arbre = encodeURIComponent(JSON.stringify(["", { children: [["p", V, "d"], {}] }]));
  return {
    message: `Échec sur ${url}`,
    logentry: { message: "Échec sur %s", params: [url] },
    transaction: `POST ${chemin}`,
    request: { url, headers: { "Next-Router-State-Tree": arbre, "next-url": chemin } },
    exception: { values: [{ value: `Échec ${url}`, stacktrace: { frames: [{ vars: { url } }] } }] },
    breadcrumbs: [{ message: `GET ${url}`, data: { detail: { pile: [url] } } }],
    extra: { detail: { liens: [url] } },
    tags: { page: chemin },
    contexts: {
      nextjs: { request_path: chemin, router_path: "/x" },
      trace: { data: { "http.target": chemin } },
      libre: { niveau: { url } },
    },
    spans: [{ description: `GET ${url}`, data: { detail: { url } } }],
  };
}

describe("rapports d'erreur : nettoyage de l'évènement entier", () => {
  it.each(CHEMINS)("erreur, %s", (_, chemin) => {
    const sortie = piiScrubBeforeSend(evenement(chemin) as never);
    expect(JSON.stringify(sortie)).not.toContain(V);
  });

  it.each(CHEMINS)("mesure de performance, %s", (_, chemin) => {
    const sortie = piiScrubBeforeSendTransaction(evenement(chemin) as never);
    expect(JSON.stringify(sortie)).not.toContain(V);
  });

  it.each([
    `/fr/avis/donner/${ID}/${V}`,
    `/questionnaire/rappels/${ID}/${V}`,
    `/fr/portail/enquete/${V}`,
    `/fr/espace-formateur/mission/${V}`,
    `/api/qualiopi/suivi-opco/${V}`,
  ])("le corps de la requête n'est pas lu : %s", (chemin) => {
    expect(corpsAIgnorer(`https://axion-ia.com${chemin}`)).toBe(true);
  });

  it("garde lisibles la route, les identifiants de trace et les fichiers de la pile", () => {
    const trace = "0123456789abcdef0123456789abcdef";
    const fichier = "/app/src/features/booking/actions.ts";
    const sortie = piiScrubBeforeSend({
      transaction: "GET /fr/formations",
      contexts: { trace: { trace_id: trace } },
      exception: { values: [{ stacktrace: { frames: [{ filename: fichier }] } }] },
    } as never);
    expect(sortie?.transaction).toBe("GET /fr/formations");
    expect(sortie?.contexts?.["trace"]?.["trace_id"]).toBe(trace);
    expect(sortie?.exception?.values?.[0]?.stacktrace?.frames?.[0]?.filename).toBe(fichier);
  });
});
