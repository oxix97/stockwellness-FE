import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAdSenseEnabled } from "@/config/adsense";
import { AdUnit } from "../AdUnit";

describe("AdUnit gating", () => {
  beforeEach(() => {
    window.adsbygoogle = [];
    document.head.querySelectorAll("script[data-adsense-client]").forEach((node) => node.remove());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders nothing and never touches adsbygoogle when unconfigured", () => {
    const { container } = render(<AdUnit type="home-in-feed" className="my-6" />);

    expect(container).toBeEmptyDOMElement();
    expect(container.querySelector("ins.adsbygoogle")).toBeNull();
    expect(window.adsbygoogle).toHaveLength(0);
    expect(document.querySelector("script[data-adsense-client]")).toBeNull();
  });

  it("rejects the legacy placeholder credentials", () => {
    vi.stubEnv("VITE_ADSENSE_CLIENT_ID", "ca-pub-XXXXXXXXXXXX");
    vi.stubEnv("VITE_ADSENSE_SLOT_HOME_IN_FEED", "1111111111");

    expect(isAdSenseEnabled("home-in-feed")).toBe(false);
    const { container } = render(<AdUnit type="home-in-feed" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("rejects a valid client with a dummy or missing slot", () => {
    vi.stubEnv("VITE_ADSENSE_CLIENT_ID", "ca-pub-1234567890123456");
    vi.stubEnv("VITE_ADSENSE_SLOT_SEARCH_IN_FEED", "2222222222");

    expect(isAdSenseEnabled("search-in-feed")).toBe(false);
    expect(isAdSenseEnabled("detail-in-article")).toBe(false);
  });

  it("renders the ad slot, loads the script once and collapses when unfilled", async () => {
    vi.stubEnv("VITE_ADSENSE_CLIENT_ID", "ca-pub-1234567890123456");
    vi.stubEnv("VITE_ADSENSE_SLOT_HOME_IN_FEED", "9876543210");

    const { container, rerender } = render(<AdUnit type="home-in-feed" />);
    rerender(<AdUnit type="home-in-feed" />);

    const ins = container.querySelector("ins.adsbygoogle");
    expect(ins).not.toBeNull();
    expect(ins).toHaveAttribute("data-ad-slot", "9876543210");
    expect(document.querySelectorAll("script[data-adsense-client]")).toHaveLength(1);
    expect(window.adsbygoogle).toHaveLength(1);

    ins!.setAttribute("data-ad-status", "unfilled");
    await vi.waitFor(() => {
      expect(container.querySelector("[data-testid='ad-unit']")).toHaveStyle({ display: "none" });
    });
  });
});
