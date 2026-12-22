/** The customer must never see an error's text, only Next's opaque digest. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import PageError from "@/app/error";
import GlobalError from "@/app/global-error";

const error = Object.assign(new Error("connect failed postgres://secret-host"), { digest: "4242" });

describe("error pages", () => {
  it.each([["page", PageError], ["global", GlobalError]] as const)("%s: explains, offers a way on, shows the reference and never the message", (_n, C) => {
    const html = renderToStaticMarkup(createElement(C as typeof PageError, { error, reset: () => {} }));
    for (const want of ["Something went wrong", "Try again", 'href="/"', "Reference: ", "4242", 'role="alert"']) expect(html).toContain(want);
    expect(html).not.toMatch(/postgres|secret-host/);
  });
});
