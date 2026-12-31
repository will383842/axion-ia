/**
 * Défauts du site public relevés par la vérification Y12 (30/12) : G1, G2, G3 (rendez-vous), M1 (réservation à
 * vérifier), M2 (montant du simulateur), M4 (désabonnement sans lien). Aucun appel réseau.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const etat = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  raison: "refus" as string,
  lieuRate: false,
  redirections: [] as string[],
}));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: vi.fn((url: string) => {
    etat.redirections.push(url);
    throw new Error(`redirect:${url}`);
  }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (etat.cookies.has(n) ? { value: etat.cookies.get(n) } : undefined),
    set: (n: string, v: string, o?: { maxAge?: number }) => {
      if (o?.maxAge === 0) etat.cookies.delete(n);
      else etat.cookies.set(n, v);
    },
  }),
}));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span data-lien="">{children}</span>,
}));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => true,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  reserverTentative: async () => ({ allowed: true, rendre: async () => undefined }),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));
vi.mock("@/server/calendly/alertes-reservation", () => ({
  prevenir: async () => undefined,
  signalerRepliPermanent: async () => undefined,
}));
vi.mock("@/server/calendly/emails-bloques", () => ({
  lireInterdiction: async () => ({ interdit: false }),
}));
vi.mock("@/server/calendly/arrivee-ecriture", () => ({ enregistrerArrivee: async () => "eteint" }));
vi.mock("@/server/calendly/page-origine-ecriture", () => ({
  enregistrerPageOrigine: async () => "eteint",
}));
vi.mock("@/server/calendly/demande-ecriture", () => ({ enregistrerDemande: async () => "eteint" }));
vi.mock("@/server/calendly/reservation", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/reservation")>()),
  reserverCreneau: async () => ({
    ok: false,
    raison: etat.raison,
    detail: "x",
    eventUri: "https://api.calendly.com/scheduled_events/FAUX",
  }),
}));
vi.mock("@/server/calendly/availability", () => ({
  resoudreEventTypePourReservation: async () => ({
    uri: "https://api.calendly.com/event_types/FAUX",
    dureeMinutes: 45,
    questions: [],
    lieux: { formats: ["visio", "telephone"], adresse: null },
  }),
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/choix-rendez-vous")>()),
  resoudreChoix: async () => ({ url: "https://calendly.com/faux/faux" }),
}));
vi.mock("@/server/calendly/formulaire-reservation", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/formulaire-reservation")>()),
  reservationDirecteActive: () => true,
  creneauExploitable: () => true,
}));

// Jetons factices : la valeur du paramètre désigne la personne, sans signature.
const personne = async (j: unknown) =>
  j === "lien-b"
    ? { nom: "Dominique Autre", email: "dominique@exemple.fr", telephone: null }
    : null;
vi.mock("@/features/commercial-application/identite-reservation-vsl", async (orig) => ({
  ...(await orig<typeof import("@/features/commercial-application/identite-reservation-vsl")>()),
  identiteDuJetonVsl: (j: unknown) => personne(j),
}));
vi.mock("@/server/qualiopi/formateurs-independants/identite-reservation", () => ({
  identiteDuJetonReservation: (j: unknown) => personne(j),
}));

import ReserverPage from "@/app/[locale]/appel/reserver/page";
import ConfirmePage from "@/app/[locale]/appel/confirme/page";
import { soumettreLaReservation } from "@/app/[locale]/appel/reserver/actions";
import { Desabonnement2027 } from "@/app/[locale]/desabonnement/_v2027/Desabonnement2027";
import { CHAMPS, CHAMP_LOCALE } from "@/server/calendly/formulaire-reservation";

const A = new Date(Date.now() + 5 * 86_400_000).toISOString();
const B = new Date(Date.now() + 6 * 86_400_000).toISOString();

function formulaire(debut: string): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    [CHAMP_LOCALE]: "fr",
    [CHAMPS.debut]: debut,
    [CHAMPS.nom]: "Camille Essai",
    [CHAMPS.email]: "camille@exemple.fr",
    [CHAMPS.format]: "telephone",
    [CHAMPS.telephone]: "06 39 98 12 34",
    [CHAMPS.entreprise]: "Atelier Essai",
    [CHAMPS.unMot]: "Gagner du temps.",
    [CHAMPS.consent]: "on",
  }))
    fd.set(k, v);
  return fd;
}

const refuser = async (raison: string) => {
  etat.raison = raison;
  await soumettreLaReservation(formulaire(A)).catch(() => undefined);
};

const page = (debut: string) =>
  ReserverPage({
    params: Promise.resolve({ locale: "fr" }),
    searchParams: Promise.resolve({ debut }),
  });

const vus: string[] = [];
beforeEach(() => {
  etat.cookies.clear();
  etat.redirections.length = 0;
  vus.length = 0;
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = function (this: Element) {
    vus.push(this.textContent ?? "");
  };
});
afterEach(cleanup);

describe("G1 : après un refus, le message est amené à l'écran et reçoit le focus", () => {
  it("à chaque refus, y compris le second sur la même page", async () => {
    await refuser("creneau_pris");
    const r = render(await page(A));
    expect(vus).toHaveLength(1);
    expect(vus[0]).toContain("Ce créneau vient d");
    expect(document.activeElement?.textContent).toContain("Ce créneau vient d");
    r.rerender(await page(A));
    expect(vus).toHaveLength(2);
  });
});

describe("G2 : un nouveau créneau garde la saisie, sans les erreurs", () => {
  it("nom, e-mail, message et format reviennent ; rien de personnel dans l'adresse", async () => {
    await refuser("creneau_pris");
    const { container } = render(await page(B));
    const val = (n: string) => container.querySelector<HTMLInputElement>(`[name="${n}"]`)?.value;
    expect(val(CHAMPS.nom)).toBe("Camille Essai");
    expect(val(CHAMPS.email)).toBe("camille@exemple.fr");
    expect(val(CHAMPS.unMot)).toBe("Gagner du temps.");
    expect(
      container.querySelector<HTMLInputElement>(`[name="${CHAMPS.format}"]:checked`)?.value,
    ).toBe("telephone");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(etat.redirections.join(" ")).not.toMatch(/Camille|exemple\.fr|Atelier/);
  });

  it("la saisie ne passe pas vers un autre type de rendez-vous", async () => {
    await refuser("creneau_pris");
    const { lireLaRepriseDuCreneau } = await import("@/server/calendly/reprise-formulaire");
    expect(await lireLaRepriseDuCreneau(B, "salon")).toBeNull();
  });
});

describe("G3 : chaque message de refus propose une issue présente sur la page", () => {
  it.each(["creneau_pris", "refus", "portee_manquante", "email_bloque"])("%s", async (raison) => {
    await refuser(raison);
    const { container } = render(await page(A));
    const bandeau = container.querySelector(".bandeau.e");
    expect(bandeau?.textContent).not.toMatch(/Calendly/);
    expect(bandeau?.querySelector('a[href="/fr/contact"]')).not.toBeNull();
    expect(bandeau?.textContent).toMatch(/autre créneau|Choisissez-en un autre|page Contact/);
  });
});

describe("M1 : réservation à vérifier, au dessin 2027 et sans promesse", () => {
  it("ni « Premier contact », ni délai, ni e-mail annoncé", async () => {
    const ui = await ConfirmePage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({ incertain: "1" }),
    });
    const html = renderToStaticMarkup(ui);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("Nous vérifions votre réservation.");
    expect(html).toContain("ne pas réserver à nouveau");
    expect(html).not.toMatch(/Premier contact|prochaines minutes|Vous recevrez/);
  });
});

describe("M2 : le montant du simulateur garde sa taille au téléphone", () => {
  it("le plancher de 16 px épargne les tailles posées sur l'élément", () => {
    const css = readFileSync(join(process.cwd(), "public/refonte/pages/simulateur.css"), "utf8");
    const regle = css.split("\n").find((l) => l.includes(".p27 .roi27 :is(p, li")) ?? "";
    expect(regle).toContain(':not(:where([style*="font-size"]))');
  });
});

describe("M4 : désabonnement sans lien valable", () => {
  const rendre = (hasToken: boolean) =>
    renderToStaticMarkup(
      <Desabonnement2027
        bandeau={null}
        hasToken={hasToken}
        status={undefined}
        estOpposition={false}
      />,
    );
  it("le titre dit la vérité et une issue est proposée en haut", () => {
    const html = rendre(false);
    const h1 = /<h1[\s\S]*?<\/h1>/.exec(html)?.[0].replace(/<[^>]+>/g, "") ?? "";
    expect(h1).toContain("introuvable");
    expect(h1).not.toContain("Confirmer");
    expect(html).not.toContain("1 clic");
    expect(html).toContain("Demander mon retrait par e-mail");
  });
  it("le parcours normal ne change pas", () => {
    const html = rendre(true);
    expect(html).toContain("1 clic");
    expect(html).toContain("Confirmer le désabonnement");
    expect(html).not.toContain("introuvable");
  });
});

describe("Y36 : finitions de la reprise de saisie", () => {
  const pageDe = (debut: string, rdv: string, j?: string) =>
    ReserverPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({ debut, rdv, ...(j ? { j } : {}) }),
    });
  const refuserPrive = async (rdv: string) => {
    etat.raison = "creneau_pris";
    const fd = formulaire(A);
    fd.set("rdv", rdv);
    await soumettreLaReservation(fd).catch(() => undefined);
  };
  const champ = (c: HTMLElement, n: string) => c.querySelector<HTMLInputElement>(`[name="${n}"]`);

  it("la case de consentement n'est jamais précochée sur un nouveau créneau", async () => {
    await refuserPrive("apporteur");
    const meme = render(await pageDe(A, "apporteur"));
    expect(champ(meme.container, CHAMPS.consent)?.checked).toBe(true);
    cleanup();
    const autre = render(await pageDe(B, "apporteur"));
    expect(champ(autre.container, CHAMPS.nom)?.value).toBe("Camille Essai");
    expect(champ(autre.container, CHAMPS.consent)?.checked).toBe(false);
  });

  it.each(["apporteur", "formateur"])(
    "un lien à jeton %s ne reçoit jamais la saisie d'un autre lien",
    async (rdv) => {
      await refuserPrive(rdv);
      for (const debut of [A, B]) {
        const { container } = render(await pageDe(debut, rdv, "lien-b"));
        expect(champ(container, CHAMPS.nom)?.value).toBe("Dominique Autre");
        expect(container.innerHTML).not.toContain("camille@exemple.fr");
        cleanup();
      }
      // Jeton illisible : formulaire vide, jamais la saisie d'autrui.
      const { container } = render(await pageDe(B, rdv, "faux"));
      expect(champ(container, CHAMPS.nom)?.value).toBe("");
    },
  );

  it("depuis un lien à jeton, le retour au calendrier garde le jeton", async () => {
    await refuserPrive("apporteur");
    const { container } = render(await pageDe(B, "apporteur", "lien-b"));
    const retours = [...container.querySelectorAll("a")]
      .map((a) => a.getAttribute("href") ?? "")
      .filter((h) => h.includes("/appel/apporteur"));
    expect(retours.length).toBeGreaterThan(0);
    for (const h of retours) expect(h).toContain("j=lien-b");
  });

  it("rendez-vous pris au mauvais format : la saisie est effacée", async () => {
    await refuser("creneau_pris");
    expect(etat.cookies.size).toBe(1);
    await refuser("lieu_non_pris_en_compte");
    expect(etat.redirections.at(-1)).toContain("/fr/appel/confirme?e=FAUX");
    expect(etat.cookies.size).toBe(0);
  });

  it("aucun message ne promet une saisie conservée au-delà du cookie", async () => {
    const { REPRISE_TTL_SECONDES } = await import("@/server/calendly/reprise-formulaire");
    expect(REPRISE_TTL_SECONDES).toBe(300);
    await refuser("creneau_pris");
    const { container } = render(await page(A));
    const texte = container.querySelector(".bandeau.e")?.textContent ?? "";
    expect(texte).toContain(`dans les ${REPRISE_TTL_SECONDES / 60} minutes`);
    expect(texte).not.toMatch(/conservé/);
  });
});
