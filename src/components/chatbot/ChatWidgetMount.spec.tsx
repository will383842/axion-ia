import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatWidgetMount } from "./ChatWidgetMount";

// Le widget réel est chargé à la demande : un témoin lit les mêmes messages que lui.
vi.mock("next/dynamic", () => ({
  default: () =>
    function Temoin() {
      return <p>{useTranslations("chatbot")("title")}</p>;
    },
}));

afterEach(() => vi.unstubAllGlobals());

describe("ChatWidgetMount allumé", () => {
  it("fournit au widget les messages reçus, sans casser la page", async () => {
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => {
      cb();
      return 1;
    });
    vi.stubGlobal("cancelIdleCallback", () => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          enabled: true,
          pages: ["*"],
          messages: { chatbot: { title: "Assistant" } },
        }),
      ),
    );
    render(
      <NextIntlClientProvider locale="fr" timeZone="Europe/Paris" messages={{}}>
        <ChatWidgetMount />
      </NextIntlClientProvider>,
    );
    expect(await screen.findByText("Assistant")).toBeDefined();
  });
});
