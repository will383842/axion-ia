// GARDE — la famille apporteur porte UN SEUL habillage (décision de Will, 2026-12).
//
// Tous les e-mails adressés à un apporteur ou à un candidat apporteur (gabarits `apporteur-*`,
// `lead-apporteur-*`, `candidature-commercial-*`, `candidature-recue`,
// `entreprise-information-coordonnees`, et la réponse écrite à la main à un candidat apporteur)
// passent par le même châssis (`_layout.tsx`) et rendent :
//   · une salutation UNIQUE, seule sur sa ligne (jamais « Bonjour Prénom, Merci… » collé) ;
//   · une signature UNIQUE : Williams Jullin, nom et rôle (pas de « L'équipe Axion-IA », pas de
//     positionnement client) ;
//   · une version texte ;
//   · aucun lien secret recopié en clair sous le bouton ;
//   · la mention « Ce lien vous est personnel : ne le transférez pas. » sous chaque bouton à lien
//     personnel ;
//   · un poids inférieur à 102 Ko (Gmail coupe au-delà) ;
//   · un aperçu par variante : chaque variante déclarée dans `VARIANTES_EXEMPLE` se rend et
//     diffère de la variante par défaut.
//
// La garde parcourt le REGISTRE : un gabarit de la famille ajouté demain est contrôlé sans qu'on
// y touche. Un gabarit qui sort de la famille doit le dire dans `famille-apporteur.ts`.

import { describe, expect, it } from "vitest";

import { PAYLOAD_EXEMPLE, VARIANTES_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { estGabaritFamilleApporteur, habillageApporteur } from "../../famille-apporteur";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";
import { MENTION_LIEN_PERSONNEL } from "../_layout";
import { EMAIL_LEGAL } from "../../legal-footer";
import { SOMBRE } from "@/lib/email/v2027/jetons";

const LIEN_ESPACE = "https://exemple.invalid/apporteur/dossier/id-demo/jeton-secret-demo";
const DESTINATAIRE = "personne@exemple.invalid";
const POIDS_MAX = 102 * 1024;

const FAMILLE = EMAIL_TEMPLATE_NAMES.filter((n) => estGabaritFamilleApporteur(n));

interface Cas {
  readonly nom: string;
  readonly variante: string | null;
  readonly extra: Record<string, unknown>;
}

const CAS: Cas[] = FAMILLE.flatMap((nom) => [
  { nom, variante: null, extra: {} },
  ...Object.entries(VARIANTES_EXEMPLE[nom] ?? {}).map(([variante, extra]) => ({
    nom,
    variante,
    extra: { ...extra },
  })),
]);

async function rendre(c: Cas) {
  return renderEmailTemplate(
    c.nom as never,
    "fr",
    {
      ...PAYLOAD_EXEMPLE,
      // Données d'exemple neutres : « Grenoble » du jeu d'exemple n'est pas du texte de gabarit.
      city: "Ville",
      ville: "Ville",
      lieuAdresseComplete: "12 rue de l'Exemple, Ville",
      lienEspace: LIEN_ESPACE,
      ...c.extra,
    },
    { destinataire: DESTINATAIRE },
  );
}

const libelle = (c: Cas): string => (c.variante ? `${c.nom}#${c.variante}` : c.nom);

describe("famille apporteur : le périmètre", () => {
  it("couvre les gabarits attendus du registre", () => {
    expect(FAMILLE.length).toBeGreaterThanOrEqual(40);
    for (const attendu of [
      "apporteur-compte-a-confirmer",
      "apporteur-issue-retenu",
      "lead-apporteur-recu",
      "candidature-commercial-confirmee",
    ]) {
      expect(FAMILLE, attendu).toContain(attendu);
    }
  });

  it("les alertes internes n'en font pas partie", () => {
    for (const interne of [
      "apporteur-declaration-recue",
      "apporteur-dossier-a-verifier",
      "candidature-commercial-recap",
    ]) {
      expect(estGabaritFamilleApporteur(interne), interne).toBe(false);
    }
  });

  it("candidature-recue et entreprise-information-coordonnees ne sont pas de la famille sans condition", () => {
    // `candidature-recue` part pour toutes les offres (formateurs compris) ; l'e-mail d'information
    // s'adresse à l'ENTREPRISE : ni l'un ni l'autre ne prend l'habillage par son seul nom.
    expect(estGabaritFamilleApporteur("candidature-recue")).toBe(false);
    expect(estGabaritFamilleApporteur("entreprise-information-coordonnees")).toBe(false);
    expect(habillageApporteur("entreprise-information-coordonnees", { apporteur: true })).toBe(
      false,
    );
  });

  it("l'accusé de candidature ne prend l'habillage que par la charge explicite", () => {
    expect(habillageApporteur("candidature-recue", {})).toBe(false);
    expect(habillageApporteur("candidature-recue", { intervenant: true })).toBe(false);
    expect(habillageApporteur("candidature-recue", { apporteur: true })).toBe(true);
  });

  it("la réponse écrite à un candidat apporteur prend l'habillage, pas celle d'un client", () => {
    expect(habillageApporteur("submission-reply", { apporteur: true })).toBe(true);
    expect(habillageApporteur("submission-reply", {})).toBe(false);
    expect(habillageApporteur("payment-receipt", {})).toBe(false);
  });
});

describe("famille apporteur : un habillage, une salutation, une signature", () => {
  for (const c of CAS) {
    it(libelle(c), async () => {
      const r = await rendre(c);
      const nom = libelle(c);

      // Version texte présente.
      expect(r.text.length, `${nom} : version texte`).toBeGreaterThan(50);

      // Poids : sous le seuil de coupure de Gmail.
      expect(Buffer.byteLength(r.html, "utf8"), `${nom} : poids`).toBeLessThan(POIDS_MAX);

      // Salutation : une seule, seule sur sa ligne, jamais collée à la phrase suivante.
      const lignes = r.text.split("\n").map((l) => l.trim());
      const salutations = lignes.filter((l) => /^(Bonjour|Hello)\b/.test(l));
      expect(salutations.length, `${nom} : une salutation exactement`).toBe(1);
      expect(salutations[0], `${nom} : salutation seule sur sa ligne`).toMatch(
        /^(Bonjour|Hello)(?: [^,]{1,70})?,$/,
      );

      // Signature : une seule, celle de la famille.
      expect(r.html.split('data-bloc="signature"').length - 1, `${nom} : une signature`).toBe(1);
      expect(r.text, `${nom} : signature`).toContain("Williams Jullin");
      expect(r.text, `${nom} : pas de signature d'équipe`).not.toMatch(/L'équipe Axion-IA\s*$/m);
      expect(r.text, `${nom} : pas de positionnement client`).not.toContain(
        "Nous repérons où votre entreprise",
      );
      expect(r.text, `${nom} : pas d'agenda client`).not.toContain("Prendre rendez-vous");

      // Jamais « Grenoble » ni la promesse de gain dans ce qui est écrit pour la famille
      // (le pied légal porte l'adresse du siège : on lit le CORPS seulement).
      const corps = r.html.slice(
        r.html.indexOf('data-bloc="debut-corps"'),
        r.html.indexOf('data-bloc="fin-corps"'),
      );
      // L'adresse du siège (mention légale de l'art. 14 RGPD) est la seule occurrence admise.
      expect(corps.replaceAll(EMAIL_LEGAL.address, ""), `${nom} : Grenoble`).not.toContain(
        "Grenoble",
      );
      expect(corps, `${nom} : gain garanti`).not.toMatch(/Aucun gain garanti/i);
    });
  }
});

describe("famille apporteur : les liens personnels", () => {
  for (const c of CAS) {
    it(libelle(c), async () => {
      const r = await rendre(c);
      const nom = libelle(c);
      const aUnBouton = r.html.includes('data-bloc="action"');
      const aUnRepli = r.text.includes("Copiez cette adresse");

      if (aUnRepli) {
        // Un lien recopié en clair est un lien copiable : jamais un lien personnel.
        const apres = r.text.slice(r.text.indexOf("Copiez cette adresse"));
        expect(
          apres.split("\n").slice(0, 3).join(" "),
          `${nom} : lien secret en clair`,
        ).not.toMatch(/\/apporteur\/dossier\/|signature-|jeton|\/espace\//);
      }
      if (aUnBouton && !aUnRepli) {
        // Pas de repli en clair : c'est un lien secret, la mention doit suivre le bouton.
        expect(r.text, `${nom} : mention du lien personnel`).toContain(MENTION_LIEN_PERSONNEL);
      }
      // Le lien de l'espace (jeton) n'est jamais recopié hors de son href.
      // (un bouton peut viser un onglet de l'espace : `…/challenge` pour l'annonce d'une prime exceptionnelle,
      // `…/ma-page` pour l'invitation à créer sa page, B3a1).
      const hors = r.html
        .replaceAll(`href="${LIEN_ESPACE}"`, "")
        .replaceAll(`href="${LIEN_ESPACE}/challenge"`, "")
        .replaceAll(`href="${LIEN_ESPACE}/ma-page"`, "")
        // « Votre page est en ligne » (F1a) : « Signaler une correction » et « Retirer ma page » visent l'espace.
        .replaceAll(`href="${LIEN_ESPACE}/aide?sujet=page"`, "")
        .replaceAll(`href="${LIEN_ESPACE}/ma-page/retirer"`, "")
        // « Ouvrir la demande » : la page « Demandes reçues », ancrée ou non sur la demande.
        .replaceAll(`href="${LIEN_ESPACE}/demandes"`, "")
        // « Déclarer », « Déposer », « Ouvrir mon compte bancaire » : la rubrique que le bouton annonce.
        .replaceAll(`href="${LIEN_ESPACE}/entreprises#declarer"`, "")
        .replaceAll(`href="${LIEN_ESPACE}#depot"`, "")
        .replaceAll(`href="${LIEN_ESPACE}#compte"`, "")
        .replace(new RegExp(`href="${LIEN_ESPACE}/demandes#demande-[0-9a-f-]{36}"`, "g"), "");
      expect(hors.includes("jeton-secret-demo"), `${nom} : lien de l'espace recopié`).toBe(false);
    });
  }
});

describe("famille apporteur : un aperçu par variante", () => {
  const parGabarit = new Map<string, Cas[]>();
  for (const c of CAS) parGabarit.set(c.nom, [...(parGabarit.get(c.nom) ?? []), c]);

  for (const [nom, cas] of parGabarit) {
    if (cas.length < 2) continue;
    it(`${nom} : chaque variante se rend et diffère de la variante par défaut`, async () => {
      const [defaut, ...autres] = cas;
      const base = await rendre(defaut!);
      for (const c of autres) {
        const r = await rendre(c);
        expect(r.text, libelle(c)).not.toBe(base.text);
      }
    });
  }

  it("l'issue « retenu » d'un dossier signé ne parle pas de dossier à compléter", async () => {
    const r = await renderEmailTemplate("apporteur-issue-retenu", "fr", {
      ...PAYLOAD_EXEMPLE,
      dossierSigne: true,
    });
    expect(r.html).not.toMatch(/dossier à compléter/i);
  });

  it("la résiliation à l'initiative de l'apporteur accuse réception (jamais « nous vous notifions »)", async () => {
    const r = await renderEmailTemplate("apporteur-resiliation-notifiee", "fr", {
      ...PAYLOAD_EXEMPLE,
      fondement: "11.1-apporteur",
    });
    expect(r.html).not.toContain("Nous vous notifions la résiliation");
    expect(r.html).toContain("Nous accusons réception de votre résiliation écrite");
  });
});

describe("réponse écrite à la main : candidat apporteur ou client", () => {
  const corps = "Bonjour Camille,\n\nMerci pour votre message, voici notre réponse.";

  it("candidat apporteur : habillage apporteur, opposition, sans bouton d'appel client", async () => {
    const r = await renderEmailTemplate(
      "submission-reply",
      "fr",
      { subject: "Votre candidature", bodyMarkdown: corps, apporteur: true },
      { destinataire: DESTINATAIRE },
    );
    expect(r.html).not.toContain('data-bloc="action"');
    expect(r.text).not.toContain("Réserver un appel");
    expect(r.html.split('data-bloc="signature"').length - 1).toBe(1);
    expect(r.text).toContain("Williams Jullin");
    expect(r.text).not.toContain("cabinet IA opérationnel");
    expect(r.text).toContain("Ne plus recevoir de sollicitations commerciales");
    const salutations = r.text.split("\n").filter((l) => /^Bonjour/.test(l.trim()));
    expect(salutations).toEqual(["Bonjour Camille,"]);
  });

  it("client : lettre personnelle (bouton d'appel, signature de la charte, aucune opposition posée ici)", async () => {
    const r = await renderEmailTemplate("submission-reply", "fr", {
      subject: "Votre demande",
      bodyMarkdown: corps,
    });
    expect(r.text).toContain("Réserver un appel");
    expect(r.text).toContain("Axion-IA.com, entreprise française");
    expect(r.text).not.toContain("cabinet IA opérationnel");
    expect(r.text).not.toContain("Fondateur");
  });
});

describe("mode sombre : les blocs à fond ivoire basculent avec le texte", () => {
  it("le bloc « Votre rendez-vous » porte la classe qui reçoit le fond sombre", async () => {
    const r = await renderEmailTemplate("rappel-confirme", "fr", { ...PAYLOAD_EXEMPLE });
    // Le récapitulatif (fond ivoire en ligne) doit porter `ax-recap`, sinon le texte clair du
    // mode sombre se pose sur du crème.
    if (r.html.includes("Votre rendez-vous")) expect(r.html).toContain("ax-recap");
    expect(r.html).toContain(
      `.ax-card .ax-recap, .ax-card .ax-trust { background-color:${SOMBRE.bloc} !important`,
    );
  });

  it("le pied de page est éclairci en mode sombre", async () => {
    const r = await renderEmailTemplate("apporteur-lien-espace", "fr", { ...PAYLOAD_EXEMPLE });
    expect(r.html).toContain('class="ax-pied"');
    expect(r.html).toContain(`.ax-pied a { color:${SOMBRE.lien} !important`);
  });
});

describe("candidature-recue : habillage apporteur seulement par charge explicite", () => {
  const PAYLOAD = { contactName: "Camille Martin", offerTitle: "Chargé de projet IA" };
  const sansStyle = (h: string) =>
    h.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/ class="ax-pied"/g, "");

  it("sans charge `apporteur` : un seul rendu, celui d'un candidat ordinaire", async () => {
    const a = await renderEmailTemplate("candidature-recue", "fr", PAYLOAD);
    const b = await renderEmailTemplate("candidature-recue", "fr", {
      ...PAYLOAD,
      intervenant: true,
    });
    expect(a.html).not.toContain(MENTION_LIEN_PERSONNEL);
    expect(sansStyle(a.html)).not.toBe(sansStyle(b.html));
  });

  it("avec `apporteur: true` : salutation seule et signature de la famille", async () => {
    const r = await renderEmailTemplate("candidature-recue", "fr", { ...PAYLOAD, apporteur: true });
    expect(r.html.split('data-bloc="signature"').length - 1).toBe(1);
    expect(r.text).toContain("Williams Jullin");
    const salutations = r.text.split("\n").filter((l) => /^Bonjour/.test(l.trim()));
    expect(salutations.length).toBe(1);
    expect(salutations[0]).toMatch(/^Bonjour(?: [^,]{1,70})?,$/);
  });
});
