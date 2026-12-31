// Chaque lien d'un e-mail envoyé à un apporteur (ou à un candidat apporteur) mène à une route qui existe
// et, dans l'espace, à une rubrique du nouvel espace. Un bouton de réservation mène à la réservation des
// APPORTEURS (`/fr/appel/apporteur`), jamais à celle des clients ni à une adresse Calendly brute.
// Rendu réel des gabarits, liens construits par les mêmes fonctions que les émetteurs.

import { readdirSync } from "node:fs";
import { join } from "node:path";

import { beforeAll, describe, expect, it, vi } from "vitest";

const SITE = "https://axion-ia.com";
const ID = "11111111-1111-4111-8111-111111111111";
const DEMANDE = "22222222-2222-4222-8222-222222222222";

/** Pages de l'espace apporteur ouvertes par un e-mail : liste FERMÉE, à tenir avec le nouvel espace. */
const RUBRIQUES = new Set([
  "",
  "aide",
  "avenant",
  "challenge",
  "demandes",
  "documents",
  "entreprises",
  "fiche-commissions",
  "guide",
  "livret",
  "ma-page",
  "ma-page/retirer",
]);

/** Routes de l'application (`page.tsx` et `route.ts`), sans les attrape-tout. */
function routes(): RegExp[] {
  const racine = join(process.cwd(), "src/app");
  const fichiers = readdirSync(racine, { recursive: true, encoding: "utf8" }).filter((f) =>
    /(^|\/)(page\.tsx|route\.ts)$/.test(f),
  );
  return (
    fichiers
      // Ni attrape-tout ni console : `[adminPrefix]` avalerait toute adresse inconnue.
      .filter((f) => !f.includes("[...") && !f.includes("[adminPrefix]"))
      .map((f) => {
        const morceaux = f
          .split("/")
          .slice(0, -1)
          .filter((m) => !/^\(.*\)$/.test(m))
          .map((m) =>
            m === "[locale]"
              ? "(?:fr|en)"
              : /^\[.*\]$/.test(m)
                ? "[^/]+"
                : m.replace(/[.]/g, "\\."),
          );
        return new RegExp(`^/${morceaux.join("/")}$`);
      })
  );
}

const ROUTES = routes();

/** Ce qui ne va pas avec ce lien d'un e-mail d'apporteur, ou `null`. */
function defaut(url: string): string | null {
  const u = new URL(url);
  if (/(^|\.)calendly\.com$/.test(u.hostname)) return "réservation Calendly brute";
  if (u.origin !== SITE) return null; // réseaux sociaux
  const chemin = u.pathname.replace(/(.)\/+$/, "$1");
  if (chemin === "/") return null; // le logo
  if (chemin === "/fr") return "retour à l'accueil";
  if (/^\/fr\/appel(\/|$)/.test(chemin)) {
    // « Reporter » et « Annuler » portent sur un rendez-vous DÉJÀ pris.
    if (!/^\/fr\/appel\/(apporteur|reporter|annuler)$/.test(chemin)) {
      return "réservation des clients";
    }
  }
  if (!ROUTES.some((r) => r.test(chemin))) return "aucune route";
  const espace =
    /^\/apporteur\/dossier\/(?!retrouver|compte\/|email\/|demande-contrat\/)[^/]+\/[^/]+(?:\/(.*))?$/.exec(
      chemin,
    );
  if (espace && !RUBRIQUES.has(espace[1] ?? "")) return "rubrique absente du nouvel espace";
  return null;
}

/** Le lien personnel, sans le jeton : ce qui suit est la rubrique visée. */
const ESPACE_PERSO = `${SITE}/apporteur/dossier/${ID}/`;
const rubrique = (url: string): string | null =>
  url.startsWith(ESPACE_PERSO) ? url.slice(ESPACE_PERSO.length).replace(/^[^/?#]+/, "") : null;

const LA_DEMANDE = `/demandes#demande-${DEMANDE}`;
const PUBLIC = null; // hors de l'espace : jugé par `defaut`, jamais par une rubrique

/**
 * TEXTE DU BOUTON → rubriques qu'il a le droit de viser (`""` = l'accueil du dossier). Un libellé
 * absent d'ici est une faute : tout nouveau bouton dit où il mène.
 */
const DESTINATIONS: ReadonlyArray<readonly [RegExp, readonly string[] | typeof PUBLIC]> = [
  [/^Déclarer /, ["/entreprises#declarer"]],
  [/^Déposer (mes documents|mon justificatif)/, ["#depot"]],
  [/^Ouvrir mon compte bancaire/, ["#compte"]],
  [/^(Ouvrir la demande|Voir la demande|Voir les coordonnées)/, [LA_DEMANDE]],
  [/^Ouvrir mon espace/, [""]],
  [/^(Reprendre|Voir) mon dossier/, [""]],
  [/^Compléter mon dossier/, [""]],
  [/^(Créer|Revoir|Modifier) ma page web|^Ouvrir Ma page web/, ["/ma-page"]],
  [/^Retirer ma page web$/, ["/ma-page/retirer"]],
  [/^Signaler une correction/, ["/aide?sujet=page"]],
  [/^Mes documents|^Mon espace apporteur/, ["/documents"]],
  [/^La fiche des commissions/, ["/fiche-commissions"]],
  [/^Le livret d'accueil/, ["/livret"]],
  [/^Le guide de démarrage/, ["/guide"]],
  [/^Voir la mise à jour/, ["/avenant"]],
  [/^Lire le règlement/, ["/challenge"]],
  [/^(Je confirme|Bloquer cette demande|Ce n'est pas moi)/, PUBLIC],
  [
    /^(Choisir|Réserver|Annuler|Je souhaite|Compléter ma candidature|compléter ma candidature)/,
    PUBLIC,
  ],
  [
    /^(Donner mon avis|Répondre au questionnaire|Voir un exemple|Voir ma page web|Retirer ma page web ou)/,
    PUBLIC,
  ],
  [/^(Terminer ma demande|Supprimer|Rejoindre)/, PUBLIC],
  [
    /^(Nos formations|Ne plus recevoir|LinkedIn|Facebook|X$|politique|Politique|Notre politique)/,
    PUBLIC,
  ],
];

const texteDe = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/\s*→\s*$/, "")
    .trim();

/** Ce qui ne va pas avec la destination de CE bouton, ou `null`. */
function mauvaiseRubrique(texte: string, url: string): string | null {
  if (!texte || /^https?:\/\//.test(texte) || texte.includes("@")) return null; // logo, adresse recopiée
  const regle = DESTINATIONS.find(([motif]) => motif.test(texte));
  if (!regle) return `bouton « ${texte} » absent de la table`;
  const attendues = regle[1];
  if (attendues === PUBLIC) return null;
  const obtenue = rubrique(url);
  return obtenue !== null && attendues.includes(obtenue)
    ? null
    : `« ${texte} » doit mener à ${attendues.join(" ou ") || "l'accueil"}, pas à « ${obtenue ?? new URL(url).pathname} »`;
}

/** Alertes internes (adressées à l'équipe) et gabarit adressé au client. */
const HORS_APPORTEUR = new Set([
  "apporteur-declaration-recue",
  "apporteur-dossier-a-verifier",
  "candidature-commercial-recap",
  "demande-appel-client-essai",
]);
const FAMILLE =
  /^(apporteur-|candidature-commercial-|lead-apporteur|demande-appel|garde-collaborateur|equipe-)/;

let rendre: typeof import("../templates").renderEmailTemplate;
let noms: string[] = [];
let charge: Record<string, unknown>;

beforeAll(async () => {
  vi.stubEnv("AUTH_SECRET", "secret-de-test-suffisamment-long-0123456789");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", SITE);
  vi.stubEnv("CALENDLY_APPORTEUR_URL", "https://calendly.com/exemple/appel-apporteur");
  vi.resetModules();
  const gabarits = await import("../templates");
  const { PAYLOAD_EXEMPLE } = await import("@/server/email/apercu/payloads-exemple");
  const { urlDossier } = await import("@/features/apporteurs-reseau/jeton");
  const iban = await import("@/features/apporteurs-reseau/jeton-changement-iban");
  const email = await import("@/features/apporteurs-reseau/jeton-changement-email");
  const { lienDemandeContrat } =
    await import("@/features/commercial-application/jeton-demande-contrat");
  const { lienInvitation } = await import("@/lib/reviews/jeton-invitation");
  rendre = gabarits.renderEmailTemplate;
  noms = gabarits.EMAIL_TEMPLATE_NAMES.filter((n) => FAMILLE.test(n) && !HORS_APPORTEUR.has(n));

  const dossier = urlDossier(ID, 1)!;
  const empreintes = {
    demandeId: DEMANDE,
    apporteurId: ID,
    ancienEmailHash: "a".repeat(64),
    nouvelEmailHash: "b".repeat(64),
  };
  charge = {
    ...PAYLOAD_EXEMPLE,
    prenom: "Camille",
    demandeId: DEMANDE,
    nouveauMasque: "c***@exemple.invalid",
    lienEspace: dossier,
    dossierUrl: dossier,
    lien: dossier,
    lienAvenant: `${dossier}/avenant`,
    demandeUrl: lienDemandeContrat(ID, new Date()),
    calendlyUrl: process.env["CALENDLY_APPORTEUR_URL"],
    consoleUrl: undefined,
    cancelUrl: `${SITE}/fr/appel/annuler?t=x`,
    rescheduleUrl: `${SITE}/fr/appel/reporter?t=x`,
    lienConfirmer: iban.lienConfirmerDemande(DEMANDE, ID, new Date()),
    lienBloquer: iban.lienBloquerDemande(DEMANDE, ID),
    lienConfirmerEmail: email.lienConfirmerChangementEmail(empreintes, new Date()),
    lienOpposerEmail: email.lienOpposerChangementEmail(empreintes),
    adresse: `${SITE}/fr/equipe/camille-lyon`,
    lienExemple: `${SITE}/fr/equipe/camille-lyon`,
  };
  Object.assign(charge, { lienAvis: lienInvitation("collaborateur", DEMANDE, "x".repeat(20)) });
});

/** La charge propre aux gabarits dont le lien ne vient pas de l'espace. */
function chargeDe(nom: string): Record<string, unknown> {
  if (nom.startsWith("lead-apporteur")) {
    return { ...charge, dossierUrl: `${SITE}/fr/devenir-commercial-ia/candidature` };
  }
  if (nom === "apporteur-demande-avis") return { ...charge, lien: charge["lienAvis"] };
  if (nom === "equipe-questionnaire-invitation") {
    return { ...charge, lien: `${SITE}/fr/equipe/questionnaire/${"j".repeat(43)}` };
  }
  if (nom === "equipe-page-en-ligne") {
    return { ...charge, lien: `${SITE}/fr/equipe/retrait/${"j".repeat(43)}` };
  }
  return charge;
}

/** Les gabarits, puis les variantes dont les boutons changent. */
function variantes(): Array<readonly [string, Record<string, unknown>]> {
  const v: Array<readonly [string, Record<string, unknown>]> = noms.map((n) => [n, chargeDe(n)]);
  v.push(
    ["lead-apporteur-recu", { ...charge, variante: "vsl-etape2" }],
    ["apporteur-pieces-a-renvoyer", { ...charge, compteBancaire: true }],
    ["apporteur-demande-via-page", { ...charge, avecCoordonnees: true }],
    ["apporteur-demande-via-page", { ...charge, avecCoordonnees: true, gardeJusqu: "18 h 00" }],
  );
  return v;
}

describe("liens des e-mails aux apporteurs", () => {
  it("chaque lien mène à une route qui existe et à la bonne réservation", async () => {
    expect(noms.length).toBeGreaterThan(60);
    const fautes: string[] = [];
    for (const [nom, p] of variantes()) {
      const r = await rendre(nom as never, "fr", p, { destinataire: "c@exemple.invalid" });
      const liens = [
        ...[...r.html.matchAll(/<a\b[^>]*?href="(https?:[^"]*)"/g)].map((m) =>
          m[1]!.replace(/&amp;/g, "&"),
        ),
        ...(r.text.match(/https?:\/\/[^\s<>"'\])]+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, "")),
      ];
      for (const url of new Set(liens)) {
        const d = defaut(url);
        // Jamais le jeton dans le rapport d'échec.
        if (d) fautes.push(`${nom} : ${d} (${new URL(url).pathname.replace(/[^/]{30,}/g, "…")})`);
      }
    }
    expect(fautes).toEqual([]);
  }, 60_000);

  it("chaque bouton mène à la rubrique que son texte annonce", async () => {
    const fautes = new Set<string>();
    const vus = new Set<string>();
    for (const [nom, p] of variantes()) {
      const r = await rendre(nom as never, "fr", p, { destinataire: "c@exemple.invalid" });
      for (const m of r.html.matchAll(/<a\b[^>]*?href="(https?:[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const texte = texteDe(m[2]!);
        vus.add(texte);
        const faute = mauvaiseRubrique(texte, m[1]!.replace(/&amp;/g, "&"));
        if (faute) fautes.add(`${nom} : ${faute.replace(/[A-Za-z0-9_-]{30,}/g, "…")}`);
      }
    }
    expect([...fautes]).toEqual([]);
    for (const attendu of [
      "Déclarer une entreprise",
      "Déclarer cette entreprise (facultatif)",
      "Ouvrir la demande",
      "Déposer mes documents",
      "Ouvrir mon compte bancaire",
    ]) {
      expect(vus, attendu).toContain(attendu);
    }
  }, 60_000);

  it.each(["Déclarer une entreprise", "Déposer mes documents", "Ouvrir la demande"])(
    "le contrôle refuse « %s » quand il revient à l'accueil",
    (texte) => {
      expect(mauvaiseRubrique(texte, `${ESPACE_PERSO}${"j".repeat(43)}`)).not.toBeNull();
    },
  );

  it("les e-mails de la règle « appel » qui renvoient aux « Demandes reçues » ont un bouton", async () => {
    for (const nom of [
      "demande-appel-rappeler",
      "demande-appel-delai-fini",
      "demande-appel-reservee",
    ]) {
      const r = await rendre(nom as never, "fr", charge, { destinataire: "c@exemple.invalid" });
      expect(r.html, nom).toContain(`${LA_DEMANDE}"`);
    }
  });

  it("aucun point n'est collé à une adresse dans la version texte", async () => {
    const fautes = new Set<string>();
    for (const [nom, p] of variantes()) {
      const r = await rendre(nom as never, "fr", p, { destinataire: "c@exemple.invalid" });
      if (/https?:\/\/[^\s<>"'\])]*\.(?=[\s\])]|$)/.test(r.text)) fautes.add(nom);
    }
    expect([...fautes]).toEqual([]);
  }, 60_000);

  it.each([
    `${SITE}/fr/appel?depuis=email`,
    `${SITE}/fr/appel/diagnostic`,
    "https://calendly.com/exemple/appel-apporteur",
    `${SITE}/fr`,
    `${SITE}/fr/page-qui-nexiste-pas`,
    `${SITE}/apporteur/dossier/${ID}/jeton/mes-papiers`,
  ])("le contrôle refuse %s", (url) => {
    expect(defaut(url)).not.toBeNull();
  });
});
