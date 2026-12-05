/**
 * Rebonds ZeptoMail : la charge réelle envoie des TABLEAUX (`event_name`, `event_message`,
 * `event_data`, `details`), parfois plusieurs événements. L'ancien lecteur ne tenait que des objets
 * et rendait `null` : aucun rebond n'était jamais enregistré, l'adresse morte restait sollicitée.
 */
import { describe, it, expect } from "vitest";
import { lireRebond, lireRebonds, estEvenementDeRebondIllisible } from "./bounce-service";

function chargeTableaux(over: Record<string, unknown> = {}): unknown {
  return {
    event_name: ["hardbounce"],
    event_message: [
      {
        email_info: {
          subject: "Rappel de votre rendez-vous",
          to: [{ email_address: { address: "Jean.Dupont@Domaine-Inexistant.fr", name: "Jean" } }],
          processed_time: "2026-12-03T09:00:00Z",
          object: "email",
        },
        event_data: [
          {
            details: [
              {
                bounced_recipient: "jean.dupont@domaine-inexistant.fr",
                time: "2026-12-03T09:00:12Z",
                reason: "Domain not found",
                diagnostic_message: "smtp;550 5.1.2 Host not found",
              },
            ],
            object: "hardbounce",
          },
        ],
        request_id: "req-1",
      },
    ],
    webhook_request_id: "wh-1",
    ...over,
  };
}

describe("lireRebond — forme en tableaux", () => {
  it("lit un rebond dur dont tous les niveaux sont des tableaux", () => {
    const r = lireRebond(chargeTableaux());
    expect(r?.type).toBe("hard");
    expect(r?.destinataire).toBe("jean.dupont@domaine-inexistant.fr");
    expect(r?.motif).toBe("Domain not found");
    expect(r?.survenuLe?.toISOString()).toBe("2026-12-03T09:00:12.000Z");
    expect(r?.requestId).toBe("req-1");
  });

  it("lit `email_address` objet ou tableau", () => {
    const sansAdresse = chargeTableaux();
    const r = lireRebond(sansAdresse);
    expect(r?.destinataire).toBe("jean.dupont@domaine-inexistant.fr");
  });

  it("se rabat sur `bounced_recipient` quand `to` est absent", () => {
    const c = chargeTableaux() as { event_message: Array<Record<string, unknown>> };
    c.event_message[0]!["email_info"] = { subject: "x" };
    expect(lireRebond(c)?.destinataire).toBe("jean.dupont@domaine-inexistant.fr");
  });

  it("défaut 3 : plusieurs `to` — c'est `bounced_recipient` qui est bloqué, pas `to[0]`", () => {
    const c = chargeTableaux() as { event_message: Array<Record<string, unknown>> };
    c.event_message[0]!["email_info"] = {
      subject: "x",
      to: [
        { email_address: { address: "valide@exemple.fr" } },
        { email_address: { address: "jean.dupont@domaine-inexistant.fr" } },
      ],
    };
    expect(lireRebond(c)?.destinataire).toBe("jean.dupont@domaine-inexistant.fr");
  });

  it("lit plusieurs événements dans un même message", () => {
    const un = (chargeTableaux() as { event_message: unknown[] }).event_message[0];
    const deux = JSON.parse(JSON.stringify(un)) as {
      email_info: { to: unknown };
      event_data: Array<{ details: Array<Record<string, unknown>> }>;
    };
    deux.email_info.to = [{ email_address: { address: "autre@exemple.fr" } }];
    deux.event_data[0]!.details[0]!["bounced_recipient"] = "autre@exemple.fr";
    const rebonds = lireRebonds(
      chargeTableaux({ event_name: ["hardbounce", "softbounce"], event_message: [un, deux] }),
    );
    expect(rebonds.map((r) => [r.type, r.destinataire])).toEqual([
      ["hard", "jean.dupont@domaine-inexistant.fr"],
      ["soft", "autre@exemple.fr"],
    ]);
  });

  it("n'invente pas de rebond pour un autre événement", () => {
    expect(lireRebonds(chargeTableaux({ event_name: ["email_open"] }))).toEqual([]);
  });

  it("reste compatible avec la forme objet", () => {
    const r = lireRebond({
      event_name: "hardbounce",
      event_message: {
        email_info: { to: [{ email_address: [{ address: "a@b.fr" }] }] },
        event_data: { details: { reason: "x", time: "2026-12-03T09:00:12Z" } },
      },
    });
    expect(r?.destinataire).toBe("a@b.fr");
  });
});

describe("estEvenementDeRebondIllisible", () => {
  it("vrai si le nom dit rebond mais qu'aucun rebond ne se lit", () => {
    expect(
      estEvenementDeRebondIllisible({ event_name: ["email_bounce_v2"], event_message: [] }),
    ).toBe(true);
  });
  it("vrai si le nom est absent", () => {
    expect(estEvenementDeRebondIllisible({ foo: 1 })).toBe(true);
  });
  it("faux pour une ouverture ou un rebond lisible", () => {
    expect(estEvenementDeRebondIllisible({ event_name: ["email_open"] })).toBe(false);
    expect(estEvenementDeRebondIllisible(chargeTableaux())).toBe(false);
  });
});
