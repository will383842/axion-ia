/**
 * Châssis e-mail 2027 (lot E0) : mise en page, textes, règles de pied, crochets d'habillage.
 *
 * Trois choses sont verrouillées ici :
 *   1. les TEXTES du châssis 2027 sont ceux de l'ancien, mot pour mot (aucun texte réécrit par la refonte) ;
 *   2. la mise en page suit la maquette 00 et les règles du plan § 4 (600 px, un logo, bouton VML, aucun bleu,
 *      LinkedIn seul, `<title>` = objet, texte brut qui commence par le titre) ;
 *   3. les règles de pied par famille (aucun réseau en facturation, alertes, sécurité ; opposition comme l'ancien châssis).
 */
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { EMAIL_LEGAL } from "../../legal-footer";
import {
  EmailLayout,
  avecDonneesRendu,
  setReviewStats,
  type DonneesRenduEmail,
  type EmailLayoutProps,
} from "../../templates/_layout";
import { texteDe } from "../../templates/__tests__/regles-chassis";
import { Bandeau, Etapes, NoteSecurite, Pastille, Recapitulatif } from "../blocs";
import { Bouton } from "../bouton";
import { chassisAlternatifPour } from "../brancher";
import { ChassisV2027 } from "../ChassisV2027";
import { chassisPour } from "../choix";
import { HABILLAGE_NEUTRE, type Habillage } from "../habillage";
import { COULEURS, SOMBRE } from "../jetons";
import { decisionPied, estMessageDeSecurite } from "../regles";
import { TEXTES } from "../textes";
import { couleursBleues } from "./regles-delivrabilite";

const ADRESSE_PERSO = "https://axion-ia.com/apporteur/espace/exemple";
const OPPOSITION = "https://axion-ia.com/api/unsubscribe?token=exemple";

const DONNEES: DonneesRenduEmail = {
  oppositionHref: null,
  lienEspace: ADRESSE_PERSO,
  espaceApporteur: true,
  habillageApporteur: false,
  sansSignature: false,
};

type Surcharge = { [K in keyof EmailLayoutProps]?: EmailLayoutProps[K] | undefined };

function propsB(locale: "fr" | "en", extra: Surcharge = {}): EmailLayoutProps {
  const props: Record<string, unknown> = {
    famille: "B",
    preview: "Une phrase de pré-en-tête qui prolonge l'objet sans le répéter",
    title: "Titre du message de test",
    children: <p>Corps du message de test.</p>,
    cta: { label: "Agir maintenant", href: "https://axion-ia.com/fr/appel?depuis=test" },
    eyebrow: "Surtitre de test",
    trust: true,
    snowball: "both",
    signature: true,
    campagne: "test-e0",
    unsubscribeHref: OPPOSITION,
    locale,
    ...extra,
  };
  // `exactOptionalPropertyTypes` : une clé « absente » n'est pas une clé valant `undefined`.
  for (const k of Object.keys(props)) if (props[k] === undefined) delete props[k];
  return props as unknown as EmailLayoutProps;
}

/** Rend `EmailLayout` comme `renderEmailTemplate` : donnees de rendu posées, avec ou sans châssis 2027. */
async function rendre(
  props: EmailLayoutProps,
  options: { donnees?: DonneesRenduEmail; nom?: string; chassis2027?: boolean } = {},
): Promise<{ html: string; text: string }> {
  const donnees = options.donnees ?? DONNEES;
  const alt = options.chassis2027
    ? chassisAlternatifPour(
        options.nom ?? "contact-confirmed",
        { apercu2027: true },
        { locale: props.locale, payload: {}, subject: "Objet de test", donnees },
      )
    : undefined;
  const el: ReactElement = <EmailLayout {...props} />;
  return avecDonneesRendu(alt ? { ...donnees, chassisAlternatif: alt } : donnees, async () => ({
    html: await render(el, { pretty: false }),
    text: await render(el, { plainText: true }),
  }));
}

beforeEach(() => setReviewStats({ count: 12, avg: 4.8 }));
afterEach(() => setReviewStats({ count: 0, avg: 0 }));

describe("textes : ceux de l'ancien châssis, mot pour mot", () => {
  for (const locale of ["fr", "en"] as const) {
    it(`(${locale}) chaque phrase du châssis 2027 existe dans l'ancien, et le nouveau la rend aussi`, async () => {
      // Quatre variantes couvrent tout : B complet, B signé « équipe » avec opposition, famille A,
      // famille A au pied neutre (l'invitation à l'espace client).
      const variantes: Array<[string, EmailLayoutProps, DonneesRenduEmail, string?]> = [
        ["B complet", propsB(locale), DONNEES],
        [
          "B équipe + opposition",
          propsB(locale, { signature: "equipe", unsubscribeHref: undefined }),
          { ...DONNEES, oppositionHref: OPPOSITION },
        ],
        [
          "A",
          propsB(locale, { famille: "A", trust: false, snowball: undefined, signature: false }),
          { ...DONNEES, lienEspace: null, espaceApporteur: false },
        ],
        [
          "A neutre",
          propsB(locale, {
            famille: "A",
            trust: false,
            snowball: undefined,
            signature: false,
            piedNeutre: true,
          }),
          { ...DONNEES, lienEspace: null, espaceApporteur: false },
          "espace-client-invitation",
        ],
      ];
      const dansAncien = new Set<string>();
      for (const [nom, props, donnees, gabarit] of variantes) {
        const ancien = texteDe((await rendre(props, { donnees })).html);
        const nouveau = texteDe(
          (
            await rendre(props, {
              donnees,
              chassis2027: true,
              ...(gabarit ? { nom: gabarit } : {}),
            })
          ).html,
        );
        for (const [cle, valeur] of Object.entries(TEXTES[locale])) {
          const v = texteDe(valeur);
          if (ancien.includes(v)) {
            dansAncien.add(cle);
            expect(
              nouveau,
              `(${nom}) « ${cle} » est dans l'ancien châssis mais pas dans le 2027`,
            ).toContain(v);
          }
        }
      }
      const jamaisVerifiees = Object.keys(TEXTES[locale]).filter((c) => !dansAncien.has(c));
      expect(
        jamaisVerifiees,
        `Phrase(s) du châssis 2027 absentes de l'ancien châssis (texte réécrit ?) : ${jamaisVerifiees.join(", ")}`,
      ).toEqual([]);
    });
  }

  it("les adresses de partage et leurs paramètres UTM sont identiques à l'ancien châssis", async () => {
    const adresses = (html: string) =>
      new Set(
        [...html.matchAll(/href="([^"]*(?:utm_|sharing\/share-offsite)[^"]*)"/g)].map((m) => m[1]),
      );
    const ancien = adresses((await rendre(propsB("fr"))).html);
    const nouveau = adresses((await rendre(propsB("fr"), { chassis2027: true })).html);
    expect(ancien.size).toBeGreaterThanOrEqual(3);
    expect(nouveau).toEqual(ancien);
  });
});

describe("mise en page : maquette 00 et règles du plan § 4", () => {
  it("600 px, tableaux, un seul logo officiel, bouton VML, titre = objet, lang, estampilles", async () => {
    const { html } = await rendre(propsB("fr"), { chassis2027: true });
    expect(html).toContain("max-width:600px");
    expect(html).toContain('role="presentation"');
    expect(html).toMatch(/<html[^>]*lang="fr"/);
    expect(html).toContain("<title>Objet de test</title>");
    expect(html).toContain('data-famille="B"');
    expect(html).toContain('data-famille-2027="transactionnel"');
    expect(html).toContain('data-desabonnement="oui"');
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toContain('alt="Axion-IA.com"');
    expect(imgs[0]).toContain('width="120"');
    expect(imgs[0]).toContain('data-skip-in-text="true"');
    expect(imgs[0]).toContain("/email/axion-ia-logo-pill.png");
    expect(html).toContain("<!--[if mso]><v:roundrect");
    // Les commentaires conditionnels Outlook restent équilibrés (sinon deux boutons, ou aucun).
    expect(html.match(/<!--\[if /g)?.length).toBe(html.match(/<!\[endif\]-->/g)?.length);
    expect(html).toContain('href="https://axion-ia.com/fr/appel?depuis=test"');
    expect(html).toContain("color-scheme");
    expect(html).toContain("prefers-color-scheme: dark");
  });

  it("mode sombre : la règle des liens sombres suit (et égale en spécificité) la règle des liens clairs", async () => {
    const { html } = await rendre(propsB("fr"), { chassis2027: true });
    const clair = html.indexOf(".ax-card a:not(.ax-cta) { color:#b23f16 !important; }");
    const sombre = html.indexOf(".ax-card a:not(.ax-cta) { color:#eb8560 !important; }");
    const media = html.indexOf("@media (prefers-color-scheme: dark)");
    expect(clair).toBeGreaterThan(-1);
    expect(sombre).toBeGreaterThan(-1);
    // Le sombre vient après le clair ET dans le bloc sombre : sinon le lien brique reste sur fond mocha.
    expect(media).toBeGreaterThan(clair);
    expect(sombre).toBeGreaterThan(media);
  });

  it("couleurs de la charte, aucun bleu, LinkedIn seul", async () => {
    const { html } = await rendre(propsB("fr"), { chassis2027: true });
    expect(html).toContain(COULEURS_MARQUE.terracotta);
    expect(html).toContain(COULEURS_MARQUE.paper);
    expect(couleursBleues(html)).toEqual([]);
    expect(html).toContain("linkedin.com/company/");
    expect(html).not.toMatch(/facebook\.com|x\.com|twitter\.com/);
  });

  it("le texte brut commence par le surtitre : ni le logo ni une adresse en tête (D17)", async () => {
    const { text } = await rendre(propsB("fr"), { chassis2027: true });
    expect(text.trimStart().toLowerCase().startsWith("surtitre de test")).toBe(true);
  });

  it("le pied porte les mentions légales de `legal-footer.ts`, sans changement", async () => {
    const { html } = await rendre(propsB("fr"), { chassis2027: true });
    const t = texteDe(html);
    for (const v of [
      EMAIL_LEGAL.legalName,
      EMAIL_LEGAL.address,
      EMAIL_LEGAL.siren,
      EMAIL_LEGAL.vat,
      EMAIL_LEGAL.nda,
      EMAIL_LEGAL.mentionNonAgrement,
      EMAIL_LEGAL.contactEmail,
    ]) {
      expect(t, v).toContain(texteDe(v));
    }
  });

  it("le lien personnel est dit personnel, le repli en clair est supprimé pour une adresse secrète", async () => {
    const secret = propsB("fr", { ctaSecret: true });
    const { html } = await rendre(secret, { chassis2027: true });
    expect(html).not.toContain(TEXTES.fr.ctaFallback);
    const normal = await rendre(propsB("fr"), { chassis2027: true });
    expect(normal.html).toContain("Le bouton ne fonctionne pas");
  });

  it("le châssis 2027 se pose avec ou sans aperçu ; jamais pour un nom inconnu", () => {
    const fournir = (nom: string, apercu2027: boolean) =>
      chassisAlternatifPour(
        nom,
        { apercu2027 },
        { locale: "fr", payload: {}, subject: "x", donnees: DONNEES },
      );
    expect(fournir("contact-confirmed", false)).toBeTypeOf("function");
    expect(fournir("contact-confirmed", true)).toBeTypeOf("function");
    expect(fournir("nom-inconnu-d-un-worker-ancien", true)).toBeUndefined();
  });
});

describe("pied : qui reçoit quoi (plan § 4.5, § 4.6)", () => {
  const entree = {
    sansReseauxSociaux: false,
    reseauxAutorises: true,
    unsubscribeHref: undefined,
    oppositionHref: OPPOSITION,
    familleAncienne: "B" as const,
    interne: false,
  };
  it("facturation : aucun réseau ; lien d'opposition en famille B (devis…), jamais en famille A (facture)", () => {
    const b = decisionPied({ ...entree, nom: "relance-devis-client", famille2027: "facturation" });
    expect(b.reseau).toBe(false);
    expect(b.lien).toEqual({ type: "opposition", href: OPPOSITION });
    const a = decisionPied({
      ...entree,
      nom: "facture-envoi",
      famille2027: "facturation",
      familleAncienne: "A",
    });
    expect(a).toEqual({ reseau: false, lien: null });
  });
  it("alertes internes et sécurité (famille A) : ni opposition ni réseau", () => {
    for (const [nom, famille2027, propre] of [
      ["qualiopi-alerte-interne", "alertes", { interne: true }],
      ["formateur-magic-link", "equipe", { familleAncienne: "A" }],
      ["gdpr-export-link", "transactionnel", { familleAncienne: "A" }],
    ] as const) {
      const d = decisionPied({ ...entree, ...propre, nom, famille2027 });
      expect(d, nom).toEqual({ reseau: false, lien: null });
    }
  });
  it("informatif : opposition visible et LinkedIn ; famille A de l'ancien référentiel : jamais d'opposition", () => {
    const d = decisionPied({ ...entree, nom: "roi-report", famille2027: "informatif" });
    expect(d.reseau).toBe(true);
    expect(d.lien).toEqual({ type: "opposition", href: OPPOSITION });
    const a = decisionPied({
      ...entree,
      nom: "roi-report",
      famille2027: "informatif",
      familleAncienne: "A",
    });
    expect(a.lien).toBeNull();
  });
  it("le désabonnement de liste prime sur l'opposition ; `sansReseauxSociaux` retire LinkedIn", () => {
    const d = decisionPied({
      ...entree,
      nom: "roi-report",
      famille2027: "informatif",
      unsubscribeHref: "https://axion-ia.com/desabo",
      sansReseauxSociaux: true,
    });
    expect(d.lien).toEqual({ type: "desabonnement", href: "https://axion-ia.com/desabo" });
    expect(d.reseau).toBe(false);
  });
  it("rendu : pas d'opposition sous une facture (famille A), une opposition sous un message informatif", async () => {
    const donnees = {
      ...DONNEES,
      oppositionHref: OPPOSITION,
      lienEspace: null,
      espaceApporteur: false,
    };
    const props = propsB("fr", { unsubscribeHref: undefined });
    const facture = await rendre(
      { ...props, famille: "A" },
      { donnees, nom: "facture-envoi", chassis2027: true },
    );
    expect(facture.html).not.toContain("/api/unsubscribe");
    expect(facture.html).toContain('data-desabonnement="non"');
    const info = await rendre(props, { donnees, nom: "roi-report", chassis2027: true });
    expect(info.html).toContain("/api/unsubscribe");
    expect(info.html).toContain('data-desabonnement="oui"');
    expect(texteDe(info.html)).toContain(TEXTES.fr.opposition);
  });
  it("les liens d'accès (portail, émargement, dossier) sont des messages de sécurité", () => {
    for (const n of [
      "qualiopi-portail-acces",
      "qualiopi-emargement-lien",
      "apporteur-dossier-lien",
    ]) {
      expect(estMessageDeSecurite(n), n).toBe(true);
    }
  });
  it("messages de sécurité reconnus par leur nom", () => {
    expect(estMessageDeSecurite("ressources-magic-link")).toBe(true);
    expect(estMessageDeSecurite("gdpr-export-link")).toBe(true);
    expect(estMessageDeSecurite("audit-confirmed")).toBe(false);
  });
});

describe("crochets d'habillage : les seuls points d'accroche des lots de famille", () => {
  const habillage: Habillage = {
    pastille: () => "PASTILLE-HABILLAGE",
    avantCorps: () => <p>AVANT-CORPS</p>,
    apresCorps: () => <p>APRES-CORPS</p>,
    apresAction: () => <p>APRES-ACTION</p>,
  };
  const monter = (h: Habillage) => (
    <ChassisV2027
      {...propsB("fr")}
      contexte={{
        nom: "contact-confirmed",
        famille2027: "transactionnel",
        payload: {},
        donnees: DONNEES,
        habillage: h,
      }}
    />
  );
  it("chaque bloc tombe au bon endroit, dans l'ordre", async () => {
    const html = await render(monter(habillage), { pretty: false });
    const ordre = [
      "PASTILLE-HABILLAGE",
      "AVANT-CORPS",
      'data-bloc="debut-corps"',
      "Corps du message de test",
      'data-bloc="fin-corps"',
      "APRES-CORPS",
      'data-bloc="action"',
      "APRES-ACTION",
    ];
    const positions = ordre.map((o) => html.indexOf(o));
    expect(
      positions.every((p) => p >= 0),
      JSON.stringify(positions),
    ).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).not.toContain("Surtitre de test");
  });
  it("l'habillage neutre n'ajoute rien", async () => {
    const html = await render(monter(HABILLAGE_NEUTRE), { pretty: false });
    expect(html).toContain("Surtitre de test");
    expect(html).not.toContain("AVANT-CORPS");
  });
});

describe("blocs réutilisables", () => {
  it("récapitulatif, étapes, bandeau, note de sécurité, pastille : le texte donné, rien d'autre", async () => {
    const html = await render(
      <div>
        <Pastille>Étiquette</Pastille>
        <Recapitulatif titre="Récapitulatif" lignes={[{ cle: "Montant", valeur: "1 450,00 €" }]} />
        <Etapes
          titre="Ce qui se passe ensuite"
          etapes={[{ titre: "Première", detail: "Détail" }, { titre: "Seconde" }]}
        />
        <Bandeau>Texte du bandeau</Bandeau>
        <NoteSecurite>Jamais vos coordonnées bancaires par e-mail.</NoteSecurite>
      </div>,
      { pretty: false },
    );
    const t = texteDe(html);
    for (const v of [
      "Étiquette",
      "Récapitulatif",
      "Montant",
      "1 450,00 €",
      "Première",
      "Détail",
      "Seconde",
      "Texte du bandeau",
      "Jamais vos coordonnées bancaires par e-mail.",
    ]) {
      expect(t, v).toContain(v);
    }
    expect(couleursBleues(html)).toEqual([]);
  });
  it("un récapitulatif sans ligne ne rend rien", async () => {
    expect(
      await render(
        <div>
          <Recapitulatif lignes={[]} />
        </div>,
        { pretty: false },
      ),
    ).not.toContain("recapitulatif");
  });
  it("le bouton échappe le libellé et l'adresse dans la balise VML", async () => {
    const html = await render(
      <Bouton
        href={'https://axion-ia.com/a?x="1"&y=<2>'}
        libelle={'<script>alert("x")</script>'}
      />,
      { pretty: false },
    );
    const vml = /<!--\[if mso\]>([\s\S]*?)<!\[endif\]-->/.exec(html)?.[1] ?? "";
    expect(vml).not.toContain("<script>");
    expect(vml).toContain("&lt;script&gt;");
    expect(vml).toContain("&quot;1&quot;");
  });
});

describe("bouton sans adresse (charge ancienne ou incomplète)", () => {
  it("le rendu ne casse pas : libellé gardé, ni lien ni version Outlook", async () => {
    const html = await render(<Bouton href={undefined} libelle="Payer" />, { pretty: false });
    expect(html).toContain("Payer");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("v:roundrect");
  });
});

describe("choix du châssis et jetons", () => {
  it("en service : le 2027 avec ou sans aperçu, pour un nom connu seulement", () => {
    expect(chassisPour("contact-confirmed", { apercu: false })).toBe("v2027");
    expect(chassisPour("nom-inconnu", { apercu: false })).toBe("ancienne");
    expect(chassisPour("contact-confirmed", { apercu: true })).toBe("v2027");
    expect(chassisPour("formateur-invitation-echange", { apercu: true })).toBe("v2027");
    expect(chassisPour("nom-inconnu", { apercu: true })).toBe("ancienne");
  });
  it("les jetons de marque viennent de `COULEURS_MARQUE`, le mode sombre n'a aucun bleu", () => {
    expect(COULEURS.brique).toBe(COULEURS_MARQUE.terracotta);
    expect(COULEURS.page).toBe(COULEURS_MARQUE.paper);
    expect(COULEURS.texte).toBe(COULEURS_MARQUE.fg);
    expect(COULEURS.texteDoux).toBe(COULEURS_MARQUE["fg-soft"]);
    expect(COULEURS.brique).toBe("#b23f16");
    expect(COULEURS.page).toBe("#ffffff");
    expect(couleursBleues(Object.values({ ...COULEURS, ...SOMBRE }).join(" "))).toEqual([]);
  });
});
