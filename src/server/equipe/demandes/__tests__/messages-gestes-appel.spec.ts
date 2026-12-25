/**
 * @vitest-environment node
 */
// Textes exacts des informations internes d'un geste d'appel. Les dates partent de l'heure RÉELLE : l'attendu est
// reconstruit ici par une autre voie que le code testé (jamais une date figée).
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/queue/queues", () => ({ emailsQueue: null, enqueueEmail: vi.fn() }));

import {
  libelleLimiteInterne,
  texteInfoContact,
  texteInfoEssai,
  texteInfoPrise,
} from "../messages-gestes-appel";

const H = 3_600_000;

/** Un instant dont l'heure de Paris est exactement `heure` h, `jours` jours après aujourd'hui (Paris). */
function paris(heure: number, jours: number): Date {
  const base = new Date(Date.now() + jours * 24 * H);
  const jour = base.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  for (const decalage of [1, 2]) {
    const t = new Date(`${jour}T${String(heure - decalage).padStart(2, "0")}:00:00Z`);
    const h = Number(
      new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        hour: "numeric",
        hourCycle: "h23",
      })
        .formatToParts(t)
        .find((x) => x.type === "hour")?.value,
    );
    if (h === heure) return t;
  }
  throw new Error("heure introuvable");
}

const LIEN = "https://exemple.test/admin/collaborateurs/demandes/abc";

describe("libellé de l'heure limite", () => {
  it("le jour même : l'heure seule ; le lendemain : « demain » ; plus loin : le jour en toutes lettres", () => {
    const maintenant = paris(9, 0);
    expect(libelleLimiteInterne(paris(18, 0), maintenant)).toBe("18 h");
    expect(libelleLimiteInterne(paris(18, 1), maintenant)).toBe("demain 18 h");
    const plusLoin = libelleLimiteInterne(paris(18, 3), maintenant);
    expect(plusLoin).toMatch(/^[a-zéû]+ \d{1,2} [a-zéû]+, 18 h$/);
  });
  it("une heure non pleine garde ses minutes", () => {
    const t = new Date(paris(18, 0).getTime() + 30 * 60_000);
    expect(libelleLimiteInterne(t, paris(9, 0))).toBe("18 h 30");
  });
});

describe("textes des informations internes", () => {
  const maintenant = paris(9, 0);
  it("prise", () => {
    expect(
      texteInfoPrise({
        prenom: "Dominique",
        entreprise: "Atelier Démo",
        limite: paris(18, 0),
        maintenant,
        lien: LIEN,
      }),
    ).toBe(
      `✋ Dominique prend la demande de Atelier Démo. Appel possible jusqu'à 18 h. Rien à faire. ${LIEN}`,
    );
  });
  it("essai : le numéro et « demain 18 h »", () => {
    expect(
      texteInfoEssai({
        prenom: "Dominique",
        entreprise: "Atelier Démo",
        numero: 1,
        limite: paris(18, 1),
        maintenant,
        lien: LIEN,
      }),
    ).toBe(
      `📞 Dominique a essayé d'appeler Atelier Démo sans réponse (essai 1 sur 2). Demande gardée jusqu'à demain 18 h. Rien à faire. ${LIEN}`,
    );
  });
  it("contact : date réelle, moyen et suite de la liste fermée, ni personne jointe ni note", () => {
    const faitAt = new Date(paris(14, 0).getTime() + 10 * 60_000);
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        day: "2-digit",
        month: "2-digit",
      })
        .formatToParts(faitAt)
        .map((x) => [x.type, x.value]),
    );
    const t = texteInfoContact({
      prenom: "Dominique",
      entreprise: "Atelier Démo",
      faitAt,
      moyen: "telephone",
      suite: "rdv",
      lien: LIEN,
    });
    expect(t).toBe(
      `✅ Dominique a parlé à Atelier Démo (le ${p["day"]}/${p["month"]} à 14 h 10, par téléphone). Suite : rendez-vous prévu. Rien à faire. ${LIEN}`,
    );
  });
  it("apporteur non habilité : « À contrôler. » remplace « Rien à faire. »", () => {
    const t = texteInfoContact({
      prenom: "Dominique",
      entreprise: "Atelier Démo",
      faitAt: paris(14, 0),
      moyen: "telephone",
      suite: "rdv",
      lien: LIEN,
      aControler: true,
    });
    expect(t).toContain(" À contrôler. ");
    expect(t).not.toContain("Rien à faire");
  });
  it("chaque moyen et chaque suite a son libellé", () => {
    const faitAt = paris(14, 0);
    const moyens = {
      telephone: "par téléphone",
      visio: "en visio",
      presence: "sur place",
      ecrit: "par écrit",
    };
    for (const [k, v] of Object.entries(moyens)) {
      expect(
        texteInfoContact({
          prenom: "D",
          entreprise: "E",
          faitAt,
          moyen: k,
          suite: "rien",
          lien: LIEN,
        }),
      ).toContain(`, ${v})`);
    }
    const suites = {
      rdv: "rendez-vous prévu",
      rappel: "rappel prévu",
      documentation: "documentation à envoyer",
      ne_plus_contacter: "ne plus contacter",
      rien: "pas de suite",
    };
    for (const [k, v] of Object.entries(suites)) {
      expect(
        texteInfoContact({
          prenom: "D",
          entreprise: "E",
          faitAt,
          moyen: "visio",
          suite: k,
          lien: LIEN,
        }),
      ).toContain(`Suite : ${v}.`);
    }
  });
});
