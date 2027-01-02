/** Train 18 : annonces tenues (sans appel), FAQ présente (sans question inventée). */
import { describe, expect, it } from "vitest";
import { controlerAnnonces } from "./roles/annonces-tenues";
import { completerFaqManquante } from "./roles/faq-manquante";
import {
  CompteurCout,
  estimerCoutMaxRole,
  MODELES_ROLES,
  type AppelModele,
  type RequeteModele,
} from "./roles/commun";
import { redigerArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";

const article = (bodyHtml: string, o: Partial<ArticleRedige> = {}): ArticleRedige => ({
  directAnswer: "Une réponse.",
  bodyHtml,
  faq: [],
  h1DansSortieBrute: false,
  ...o,
});
const puces = (n: number) =>
  `<ul>${Array.from({ length: n }, (_, i) => `<li>Élément ${"abcdefgh"[i]}</li>`).join("")}</ul>`;
const lire = (html: string) => controlerAnnonces(article(html));

describe("4. annonces tenues", () => {
  it.each([
    [
      "intertitre, liste",
      `<h2>Trois cas à distinguer</h2><p>Voici.</p>${puces(4)}`,
      "Quatre cas à distinguer",
    ],
    [
      "phrase qui ouvre la liste",
      `<h2>Pourquoi ?</h2><p>Quatre raisons l'expliquent :</p>${puces(3)}`,
      "Trois raisons l'expliquent :",
    ],
    ["nombre en chiffres", `<h2>Les 6 postes à relever</h2>${puces(5)}`, "Les 5 postes à relever"],
    [
      "sous-titres",
      "<h2>Quels sont les deux pièges ?</h2><h3>Le prix</h3><p>a</p><h3>Le délai</h3><p>b</p><h3>Le lot</h3><p>c</p>",
      "Quels sont les trois pièges ?",
    ],
  ])("corrigée : %s", (_n, html, attendu) => {
    const r = lire(html);
    expect(r.article.bodyHtml).toContain(attendu);
    expect(r.corrigees).toHaveLength(1);
    expect(r.signalees).toEqual([]);
    // Une seconde lecture ne trouve plus rien.
    expect(controlerAnnonces(r.article).corrigees).toEqual([]);
  });

  it.each([
    ["nombre juste", `<h2>Trois cas à distinguer</h2>${puces(3)}`],
    ["aucune suite comptable", "<h2>Trois cas à distinguer</h2><p>Le premier est simple.</p>"],
    [
      "part d'un total",
      `<h2>Que faire ?</h2><p>Dans trois cas sur quatre, relisez :</p>${puces(2)}`,
    ],
    [
      "renvoi à une autre section",
      `<h2>Que faire ?</h2><p>Les trois cas ci-dessus aident.</p>${puces(2)}`,
    ],
    [
      "le compte est tenu par le tableau",
      `<h2>Trois postes à relever</h2>${puces(2)}<table><tr><th>Poste</th></tr><tr><td>a</td></tr><tr><td>b</td></tr><tr><td>c</td></tr></table>`,
    ],
    ["durée, pas un décompte", `<h2>Trois mois pour décider</h2>${puces(2)}`],
    [
      "calendrier avec délais",
      "<h2>Quel calendrier prévoir ?</h2><p>Comptez deux semaines de relevé.</p>",
    ],
    ["mot calendrier en passant", "<h2>Que noter ?</h2><p>Ouvrez votre calendrier partagé.</p>"],
  ])("laissée telle quelle : %s", (_n, html) => {
    const r = lire(html);
    expect(r.article.bodyHtml).toBe(html);
    expect([...r.corrigees, ...r.signalees]).toEqual([]);
  });

  it("deux suites possibles, aucune ne tient le compte : signalée, jamais devinée", () => {
    const html = `<h2>Trois cas à distinguer</h2>${puces(4)}<p>Et aussi.</p>${puces(2)}`;
    const r = lire(html);
    expect(r.article.bodyHtml).toBe(html);
    expect(r.signalees).toMatchObject([{ section: 0, probleme: "annonce_non_tenue" }]);
  });

  it("calendrier sans aucun délai : signalé", () => {
    const r = lire("<h2>Quel calendrier prévoir ?</h2><p>Commencez petit, puis étendez.</p>");
    expect(r.signalees).toMatchObject([{ section: 0, probleme: "annonce_non_tenue" }]);
  });
});

const Q = [
  "Combien coûte un relevé d'énergie ?",
  "Qui doit relire les factures ?",
  "Quel compteur faut-il regarder ?",
  "Comment comparer deux offres ?",
];
const REPONSE =
  "Le responsable du site relit chaque facture avec la comptabilité, compare la quantité livrée au relevé du compteur, puis note l'écart dans un tableau partagé que tout le monde consulte avant la réunion suivante.";
const entree = (faqPrevue: number[]) =>
  ({
    brief: {
      motCle: "facture énergie",
      intention: "information",
      questions: Q.map((question) => ({ question, origine: "search-console", reference: "r" })),
    },
    structure: {
      h1: "Comment lire sa facture ?",
      lecteur: {},
      faitsACollecter: [],
      planHn: [{ type: "informatif", intitule: "Que lire ?" }],
      gabaritCible: "analyse",
      liensInternes: [],
      fourchetteMots: { min: 1, max: 2000 },
      faqPrevue,
      angleUnique: "a",
    },
    faits: [],
    maintenant: new Date("2027-01-02T00:00:00Z"),
  }) as unknown as EntreeRedaction;
const rendre =
  (faq: string[]): AppelModele =>
  async () => ({
    texte: JSON.stringify({
      directAnswer: "x",
      bodyHtml: "<h2>Que lire ?</h2><p>y</p>",
      faq: faq.map((question) => ({ question, answer: REPONSE })),
    }),
    coutUsd: 0.1,
  });

describe("5. FAQ présente", () => {
  it("question du brief à peine retouchée par le rédacteur : reconnue, texte du brief rendu", async () => {
    const r = await redigerArticle(
      entree([0, 1, 2]),
      rendre([
        "Combien coûte le relevé d'énergie ?",
        "Qui doit relire les factures",
        "Quel est le compteur qu'il faut regarder ?",
      ]),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.article.faq.map((f) => f.question)).toEqual(Q.slice(0, 3));
  });

  it("une question vraiment nouvelle reste refusée", async () => {
    const r = await redigerArticle(
      entree([0, 1, 2]),
      rendre([Q[0]!, Q[1]!, "Quel compteur faut-il changer en 2028 ?"]),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.article.faq).toEqual([]);
    expect(r.problemes.map((p) => p.probleme)).toContain("faq_question_inventee");
    // Les deux bonnes réponses ne sont pas perdues : elles serviront à compléter.
    expect(r.faqReconnue?.map((f) => f.question)).toEqual(Q.slice(0, 2));
  });

  it("FAQ jetée faute de 3 réponses : UN appel court demande les manquantes, du brief seulement", async () => {
    const requetes: RequeteModele[] = [];
    const appel: AppelModele = async (r) => {
      requetes.push(r);
      return {
        texte: JSON.stringify({
          faq: [
            { question: Q[2], answer: REPONSE },
            { question: "Une question inventée ?", answer: REPONSE },
          ],
        }),
        coutUsd: 0.05,
      };
    };
    const r = await completerFaqManquante(
      entree([0, 1, 2]),
      article("<h2>Que lire ?</h2><p>y</p>"),
      [
        { question: Q[0]!, answer: REPONSE },
        { question: Q[1]!, answer: REPONSE },
      ],
      appel,
      new CompteurCout(),
    );
    expect(requetes).toHaveLength(1);
    expect(requetes[0]!.user).toContain(Q[2]!);
    expect(requetes[0]!.user).not.toContain(Q[0]!);
    expect(r.article.faq.map((f) => f.question)).toEqual([Q[0], Q[1], Q[2]]);
  });

  it("brief à moins de 3 questions, ou FAQ déjà là : aucun appel, rien d'inventé", async () => {
    const jamais: AppelModele = async () => {
      throw new Error("appel interdit");
    };
    const nue = article("<h2>Que lire ?</h2><p>y</p>");
    expect(
      (await completerFaqManquante(entree([0, 1]), nue, [], jamais, new CompteurCout())).article,
    ).toBe(nue);
    const pleine = { ...nue, faq: [{ question: Q[0]!, answer: REPONSE }] };
    expect(
      (await completerFaqManquante(entree([0, 1, 2]), pleine, [], jamais, new CompteurCout()))
        .article,
    ).toBe(pleine);
  });

  it("réponse illisible ou chiffre hors dossier : l'article reste tel quel", async () => {
    const nue = article("<h2>Que lire ?</h2><p>y</p>");
    for (const faq of [
      "pas du json",
      JSON.stringify({
        faq: Q.slice(0, 3).map((question) => ({
          question,
          answer: `${REPONSE} Comptez 450 € par an.`,
        })),
      }),
    ]) {
      const r = await completerFaqManquante(
        entree([0, 1, 2]),
        nue,
        [],
        async () => ({ texte: faq, coutUsd: 0.05 }),
        new CompteurCout(),
      );
      expect(r.article.faq).toEqual([]);
    }
  });

  it("surcoût au pire des deux appels ajoutés : sous 0,30 $", async () => {
    let requete: RequeteModele | null = null;
    await completerFaqManquante(
      entree([0, 1, 2]),
      article(`<h2>Que lire ?</h2><p>${"mot ".repeat(2000)}</p>`),
      [],
      async (r) => ((requete = r), { texte: "{}", coutUsd: 0 }),
      new CompteurCout(),
    );
    const faq = estimerCoutMaxRole(MODELES_ROLES.redacteur, requete!);
    const { LIMITES_CONFIRMATION, SYSTEM_COLLECTEUR } = await import("./roles/collecteur-faits");
    const confirmation = estimerCoutMaxRole(MODELES_ROLES.collecteur, {
      system: SYSTEM_COLLECTEUR,
      user: "x".repeat(3000),
      outils: ["web_search", "web_fetch"],
      schemaJson: {} as never,
      ...LIMITES_CONFIRMATION,
    });
    expect(faq + confirmation).toBeLessThan(0.3);
  });
});
