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
  ["accès à l'espace client", `/fr/espace-client/acces/${V}`],
  ["enquête stagiaire", `/fr/portail/enquete/${V}`],
  ["signature", `/fr/portail/signer/${V}`],
  ["documents du devis", `/fr/portail/documents/${V}`],
  ...["signer", "documents"].flatMap((page): Array<[string, string]> => [
    [`${page}, sans langue`, `/portail/${page}/${V}`],
    [`${page}, en anglais, avec requête`, `/en/portail/${page}/${V}?utm_source=x`],
    [`${page}, encodé`, `/fr/x?suite=${encodeURIComponent(`/fr/portail/${page}/${V}?a=1`)}`],
    [
      `${page}, encodé deux fois`,
      `/x?suite=${encodeURIComponent(encodeURIComponent(`/portail/${page}/${V}`))}`,
    ],
  ]),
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
  ["reprise de la page vidéo", `/fr/video?r=${V}`],
  ["aperçu d'une fiche d'équipe", `/fr/equipe/fiche?apercu=${V}`],
  ["fichier de guide", `/api/guide?s=${V}`],
  ["photo d'équipe", `/api/equipe/photo/${V}/portrait.webp`],
  ["code du dirigeant", `/questionnaire/preaudit/${ID}/x?m=${V}`],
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
      trace: {
        data: { "http.target": chemin, "http.request.header.next_router_state_tree": arbre },
      },
      libre: { niveau: { url } },
    },
    spans: [
      {
        description: `GET ${url}`,
        data: { detail: { url }, "http.request.header.next_router_state_tree": arbre },
      },
    ],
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
    `/fr/portail/documents/${V}`,
    `/fr/espace-formateur/mission/${V}`,
    `/api/qualiopi/suivi-opco/${V}`,
  ])("le corps de la requête n'est pas lu : %s", (chemin) => {
    expect(corpsAIgnorer(`https://axion-ia.com${chemin}`)).toBe(true);
  });

  it("applique les motifs généraux au nom de transaction", () => {
    const sortie = piiScrubBeforeSend({ transaction: "GET /x/personne@exemple.test" } as never);
    expect(sortie?.transaction).toBe("GET /x/[EMAIL]");
  });

  it("garde le nom de fichier des cartes de sources égal à celui de la pile", () => {
    const fichier = "/app/.next/server/app/[locale]/portail/signer/[token]/page.js";
    const sortie = piiScrubBeforeSend({
      exception: { values: [{ stacktrace: { frames: [{ abs_path: fichier }] } }] },
      debug_meta: { images: [{ type: "sourcemap", code_file: fichier, debug_id: ID }] },
    } as never);
    expect(sortie?.debug_meta?.images?.[0]).toMatchObject({ code_file: fichier });
    expect(sortie?.exception?.values?.[0]?.stacktrace?.frames?.[0]?.abs_path).toBe(fichier);
  });

  it("ne mord pas sur la ligne suivante d'un texte à plusieurs lignes", () => {
    const pile = "at B (/app/src/components/booking/Bouton.tsx:12:3)\n at Page (/app/page.tsx:1:1)";
    const sortie = piiScrubBeforeSend({ contexts: { react: { componentStack: pile } } } as never);
    expect(sortie?.contexts?.["react"]?.["componentStack"]).toContain("\n at Page (/app/page.tsx");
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

describe("espace client : aucun cookie, sur aucun chemin", () => {
  const TEMOIN = "temoinInvente";
  const evt = (url: string | undefined, transaction?: string) =>
    ({
      ...(transaction ? { transaction } : {}),
      request: {
        ...(url ? { url } : {}),
        cookies: { session_client: TEMOIN },
        headers: { Cookie: `session_client=${TEMOIN}`, "user-agent": "x" },
      },
    }) as never;
  const nettoyages = [
    ["erreur", (e: never) => piiScrubBeforeSend(e)],
    ["transaction", (e: never) => piiScrubBeforeSendTransaction(e)],
  ] as const;

  describe.each(nettoyages)("%s", (_, nettoyer) => {
    it.each([
      "/fr/espace-client",
      "/espace-client",
      "/en/espace-client/documents",
      "/espace-client/documents/12",
      "/fr/espace-client?page=2",
      `/fr/espace-client/acces/${V}`,
      `/espace-client/acces/${V}`,
      "https://exemple.invalid/fr/espace-client/equipe",
      "https://exemple.invalid/espace-client#haut",
    ])("%s : supprimés", (url) => {
      const requete = nettoyer(evt(url))?.request;
      expect(requete).not.toHaveProperty("cookies.session_client");
      expect(Object.keys(requete?.headers ?? {})).toEqual(["user-agent"]);
      expect(JSON.stringify(requete)).not.toContain(TEMOIN);
    });

    it.each(["GET /fr/espace-client/documents", "POST /[locale]/espace-client"])(
      "nom de transaction « %s », sans adresse : supprimés",
      (transaction) => {
        const requete = nettoyer(evt(undefined, transaction))?.request;
        expect(requete).not.toHaveProperty("cookies.session_client");
        expect(Object.keys(requete?.headers ?? {})).toEqual(["user-agent"]);
      },
    );

    it("les cookies recopiés en attributs de mesure sont supprimés aussi", () => {
      const attributs = {
        "http.request.header.cookie.session_client": TEMOIN,
        "http.response.header.set_cookie": TEMOIN,
        "http.method": "GET",
      };
      const sortie = nettoyer({
        request: { url: "/espace-client/documents" },
        contexts: { trace: { data: { ...attributs } } },
        spans: [{ data: { ...attributs } }],
      } as never) as unknown as {
        contexts: { trace: { data: object } };
        spans: { data: object }[];
      };
      expect(sortie.contexts.trace.data).toEqual({ "http.method": "GET" });
      expect(sortie.spans[0]?.data).toEqual({ "http.method": "GET" });
    });

    it("une page voisine garde son traitement habituel", () => {
      const requete = nettoyer(evt("/fr/espace-client-presentation"))?.request;
      expect(requete).toHaveProperty("cookies.session_client");
      expect(requete?.headers).toHaveProperty("Cookie", "[REDACTED]");
    });
  });
});
