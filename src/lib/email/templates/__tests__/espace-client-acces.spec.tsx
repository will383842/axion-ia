/**
 * E-mails d'accès à l'espace client (ADR 0086, lot L3) : ce que lit la personne, et où va le lien.
 * Toutes les valeurs sont inventées.
 */
import { describe, expect, it } from "vitest";

import { SITE_URL } from "@/lib/site-url";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { CATALOGUE, etatGabarit } from "@/server/email/apercu/catalogue";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import {
  EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  libelleTemplateEmail,
  resoudreModeEnvoi,
} from "@/server/email/outbox-policy";
import { TEMPLATES_REGLABLES } from "@/server/email/templates-reglables";
import { lienEspaceClientValide } from "../../lien-espace-client";
import { HEURES_VALIDITE_LIEN, JOURS_VALIDITE_INVITATION } from "../espace-client-noms";
import { EMAIL_TEMPLATE_NAMES, estGabaritConnu, renderEmailTemplate } from "../index";
import { horsOutlook } from "./hors-outlook";

const INVITATION = "espace-client-invitation";
const LIEN = "espace-client-lien";
const NOMS = [INVITATION, LIEN] as const;

/** Forme d'un jeton réel (32 octets, base64url), valeur figée : un tirage au hasard rendrait le test instable. */
const JETON = "Zk3vQ8pLr2Xw7sT4uYb6NcMd1Ge5HfJaKoPiRqStUvW";
const BASE = `https://${new URL(SITE_URL).host}`;
const ADRESSE = `${BASE}/fr/espace-client/acces/${JETON}`;
const CHARGE = { prenom: "Camille", entreprise: "Société Exemple", lienEspaceClient: ADRESSE };

const rendre = async (nom: (typeof NOMS)[number], charge: Record<string, unknown> = {}) => {
  const r = await renderEmailTemplate(nom, "fr", { ...CHARGE, ...charge });
  return { ...r, plat: r.text.replace(/\s+/g, " ") };
};

describe("ce que lit la personne", () => {
  it("les durées sont celles de l'ADR 0086", () => {
    expect(JOURS_VALIDITE_INVITATION).toBe(7);
    expect(HEURES_VALIDITE_LIEN).toBe(24);
  });

  it("invitation : objet, entreprise, durée, usage unique, qui voit quoi, quoi faire sinon", async () => {
    const { subject, plat, html } = await rendre(INVITATION);
    expect(subject).toBe("Votre accès à l'espace client Axion-IA.com");
    expect(plat).toContain("Bonjour Camille, vous avez maintenant accès à l'espace client de");
    expect(plat).toContain("Société Exemple");
    expect(plat).toContain("valable 7 jours et ne sert qu'une fois");
    expect(plat).toContain("date de dernière connexion de chacun");
    expect(plat).toContain("Vous n'attendiez pas cette invitation ?");
    // La personne n'a rien demandé : le pied ne parle pas d'une action de sa part.
    expect(plat).not.toContain("suite à une action sur votre compte");
    expect(html).toContain("Ouvrir mon espace");
  });

  it("invitation : d'où vient l'adresse, ce qui est gardé, et un vrai lien vers les droits", async () => {
    const { plat, html } = await rendre(INVITATION);
    expect(plat).toContain(
      "Votre adresse nous a été donnée par votre entreprise ou par vous-même.",
    );
    expect(plat).toContain("la date de vos connexions et les documents que vous ouvrez");
    expect(html).toContain(`href="${SITE_URL}/fr/politique-confidentialite"`);
    expect(plat.indexOf("Vos droits")).toBeLessThan(plat.indexOf("Vous n'attendiez pas"));
    expect((await rendre(LIEN)).plat).not.toContain("Vos droits");
  });

  it("lien redemandé : objet, entreprise, durée, usage unique, quoi faire si l'on n'a rien demandé", async () => {
    const { subject, plat, html } = await rendre(LIEN);
    expect(subject).toBe("Votre lien vers l'espace client");
    expect(plat).toContain("Bonjour Camille, vous avez demandé un nouveau lien");
    expect(plat).toContain("Société Exemple");
    expect(plat).toContain("valable 24 heures et ne sert qu'une fois");
    expect(plat).toContain("Vous n'avez rien demandé ? Ne cliquez pas et ignorez cet e-mail");
    expect(html).toContain("Ouvrir mon espace");
  });

  it.each(NOMS)("%s : la durée ne se lit jamais dans la charge", async (nom) => {
    const { plat } = await rendre(nom, { joursValidite: 90, heuresValidite: 90 });
    expect(plat).not.toContain("90");
  });

  it.each(NOMS)("%s : ni mot interdit, ni émoji, ni tiret long, ni tutoiement", async (nom) => {
    const { subject, plat, html } = await rendre(nom);
    const corps = html.slice(html.indexOf('data-bloc="titre"'), html.indexOf('data-bloc="action"'));
    const lu = `${subject} ${plat} ${corps}`;
    expect(corps.length).toBeGreaterThan(200);
    expect(lu).not.toMatch(/garanti|offert|certifi|qualiopi|diagnostic ia/i);
    expect(`${subject} ${corps}`).not.toMatch(/—|–|\p{Extended_Pictographic}/u);
    expect(plat).not.toMatch(/(?<!\p{L})(?:tu|ton|ta|tes|toi)(?!\p{L})/iu);
    expect(lu).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it.each(NOMS)("%s : sans prénom ni entreprise, la phrase tient", async (nom) => {
    const { plat } = await rendre(nom, { prenom: undefined, entreprise: undefined });
    expect(plat).toContain("Bonjour, vous avez");
    expect(plat).toContain("l'espace client de votre entreprise");
    expect(plat).not.toContain("undefined");
  });
});

describe("aucun texte libre", () => {
  it.each(NOMS)("%s : une adresse glissée dans un nom est écartée", async (nom) => {
    const { html, plat } = await rendre(nom, {
      prenom: "piege.example/gagner",
      entreprise: "Gagnez sur https://piege.example",
    });
    expect(`${html} ${plat}`).not.toContain("piege.example");
    expect(plat).toContain("l'espace client de votre entreprise");
  });

  it.each([
    "exemple.test/chemin",
    "Gagnez sur exemple.test/chemin",
    "sous.exemple.test/",
    "exemple.test./chemin",
    "exemple.test:8080/chemin",
    "EXEMPLE.TEST/CHEMIN",
  ])("entreprise « %s » : un domaine suivi d'une barre oblique est écarté", async (entreprise) => {
    for (const nom of NOMS) {
      const { html, plat } = await rendre(nom, { entreprise });
      expect(`${html} ${plat}`).not.toMatch(/exemple\.test/i);
      expect(plat).toContain("l'espace client de votre entreprise");
    }
  });

  it.each(["Exemple.fr", "Exemple S.A./Filiale", "Exemple / Associés", "Exemple 24/7"])(
    "entreprise « %s » : gardée",
    async (entreprise) => {
      for (const nom of NOMS)
        expect((await rendre(nom, { entreprise })).plat).toContain(entreprise);
    },
  );

  it.each(NOMS)("%s : un nom trop long est écarté, le HTML est échappé", async (nom) => {
    const { plat } = await rendre(nom, { prenom: "a".repeat(41), entreprise: "b".repeat(81) });
    expect(plat).not.toMatch(/a{41}|b{81}/i);
    const { html } = await rendre(nom, { entreprise: "<b>Exemple</b>" });
    expect(html).not.toContain("<b>Exemple</b>");
  });
});

describe("habillage 2027", () => {
  const ACTION = "suite à une action sur votre compte";
  const ORIGINE = "Vous n'êtes pas à l'origine de cette demande ?";
  const texte2027 = async (nom: string, charge: Record<string, unknown> = {}) => {
    const r = await renderEmailTemplate(
      nom as (typeof NOMS)[number],
      "fr",
      { ...PAYLOAD_EXEMPLE, ...CHARGE, ...charge },
      { apercu2027: true },
    );
    expect(r.html).toContain("data-famille-2027=");
    return r.text.replace(/\s+/g, " ");
  };

  it("invitation : le même pied neutre que l'habillage actuel", async () => {
    const actuel = (await rendre(INVITATION)).plat;
    const nouveau = await texte2027(INVITATION);
    for (const t of [actuel, nouveau]) {
      expect(t).toContain(
        "Cet e-mail vous a été envoyé automatiquement. Une question ? Écrivez-nous :",
      );
      expect(t).not.toContain(ACTION);
      expect(t).not.toContain(ORIGINE);
    }
  });

  it("accès ouvert par l'organisme (qualiopi-portail-acces) : le stagiaire n'a rien demandé, pied neutre", async () => {
    const t = await texte2027("qualiopi-portail-acces", { ouvertParOrganisme: true });
    expect(t).toContain(
      "Cet e-mail vous a été envoyé automatiquement. Une question ? Écrivez-nous :",
    );
    expect(t).not.toContain(ACTION);
    expect(t).not.toContain(ORIGINE);
  });

  it("lien demandé par la personne : le pied parle bien de sa demande", async () => {
    for (const plat of [
      await texte2027(LIEN),
      await texte2027("ressources-magic-link"),
      await texte2027("qualiopi-portail-acces", { ouvertParOrganisme: false }),
    ]) {
      expect(plat).toContain(ACTION);
      expect(plat).toContain(ORIGINE);
    }
  });
});

describe("le lien", () => {
  it.each(NOMS)("%s : dans le bouton seulement, jamais recopié en clair", async (nom) => {
    const { html } = await rendre(nom);
    expect(horsOutlook(html).split(JETON).length - 1).toBe(1);
    expect(html).toContain(`href="${ADRESSE}"`);
    expect(html).not.toContain("Copiez cette adresse");
  });

  it.each(NOMS)("%s : la copie gardée en console ne porte pas le jeton", async (nom) => {
    const r = await rendre(nom);
    const copie = masquerSecretsEmail({ subject: r.subject, html: r.html, text: r.text });
    expect(r.html).toContain(JETON);
    expect(JSON.stringify(copie)).not.toContain(JETON);
    expect(copie.html).toContain("/fr/espace-client/acces/[masqué]");
  });

  it.each([
    ["absent", undefined],
    ["vide", ""],
    ["autre site", `https://exemple.invalid/fr/espace-client/acces/${JETON}`],
    ["autre page", `${BASE}/fr/portail/acces/${JETON}`],
    ["sans jeton", `${BASE}/fr/espace-client/acces/`],
    ["avec requête", `${ADRESSE}?suite=1`],
    ["script", `javascript:alert("${JETON}")`],
  ])("lien %s : refusé, le rendu échoue sans citer l'adresse", async (_, lien) => {
    expect(lienEspaceClientValide(lien)).toBeNull();
    for (const nom of NOMS) {
      const erreur = await rendre(nom, { lienEspaceClient: lien }).then(
        () => null,
        (e: unknown) => e as Error,
      );
      expect(erreur).toBeInstanceOf(Error);
      expect(erreur?.message).toContain("lien absent ou refusé");
      expect(erreur?.message).not.toContain(JETON);
    }
  });
});

describe("inscriptions", () => {
  it.each(NOMS)(
    "%s : connu du worker, au catalogue avec son seul émetteur, aperçu complet",
    async (nom) => {
      expect(estGabaritConnu(nom)).toBe(true);
      expect(EMAIL_TEMPLATE_NAMES).toContain(nom);
      expect(CATALOGUE[nom].source).toBe("server/espace-client/acces/liens.ts");
      // Déclaré d'avance : c'est `liens.ts` qui relit l'interrupteur et n'envoie rien tant qu'il est éteint.
      expect(CATALOGUE[nom].quand).toContain("Aucun envoi tant que l'espace est éteint");
      expect(etatGabarit(nom, null)).toBe("actif");
      const apercu = await renderEmailTemplate(nom, "fr", { ...PAYLOAD_EXEMPLE });
      expect(apercu.html).toContain("/fr/espace-client/acces/jeton-de-demonstration");
      expect(apercu.text).toContain("Société Exemple");
      expect(apercu.famille).toBe("A");
    },
  );

  it.each(NOMS)("%s : part seul (Q15), et aucune règle du menu ne peut le retenir", (nom) => {
    expect(EMAILS_AUTOMATIQUES_PAR_DEFAUT).toContain(nom);
    expect(resoudreModeEnvoi(nom, [])).toBe("auto");
    expect(TEMPLATES_REGLABLES).not.toContain(nom);
    expect(libelleTemplateEmail(nom)).toMatch(/^Espace client : /);
  });
});
