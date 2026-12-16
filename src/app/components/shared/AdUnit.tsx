import React, { useEffect, useRef, useState } from "react";
import { ADSENSE_CONFIG, getAdSlotId, isAdSenseEnabled, type AdUnitType } from "@/config/adsense";

declare global {
  interface Window {
    adsbygoogle: unknown[];
  }
}

interface AdUnitProps {
  type: AdUnitType;
  className?: string;
}

const minHeights: Record<AdUnitType, string> = {
  "home-in-feed": "120px",
  "search-in-feed": "120px",
  "detail-in-article": "280px",
};

const loadAdSenseScript = (clientId: string) => {
  if (document.querySelector("script[data-adsense-client]")) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  script.dataset.adsenseClient = clientId;
  document.head.appendChild(script);
};

export const AdUnit: React.FC<AdUnitProps> = ({ type, className = "" }) => {
  const enabled = isAdSenseEnabled(type);
  const insRef = useRef<HTMLModElement>(null);
  const [isUnfilled, setIsUnfilled] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const clientId = ADSENSE_CONFIG.clientId;
    loadAdSenseScript(clientId);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) {
      console.error("AdSense error:", e);
    }

    const ins = insRef.current;
    if (!ins) return;
    const sync = () => setIsUnfilled(ins.getAttribute("data-ad-status") === "unfilled");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    return () => observer.disconnect();
  }, [enabled]);

  if (!enabled) {
    if (ADSENSE_CONFIG.isDevelopment && ADSENSE_CONFIG.showPlaceholder) {
      return (
        <div
          className={`flex items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/20 bg-muted/50 ${className}`}
          style={{ minHeight: minHeights[type] }}
        >
          <span className="text-sm text-muted-foreground">Ad Placeholder ({type})</span>
        </div>
      );
    }
    return null;
  }

  return (
    <div
      className={`overflow-hidden bg-transparent ${className}`}
      style={isUnfilled ? { display: "none" } : { minHeight: minHeights[type] }}
      data-testid="ad-unit"
    >
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: "block", minHeight: isUnfilled ? undefined : minHeights[type] }}
        data-ad-client={ADSENSE_CONFIG.clientId}
        data-ad-slot={getAdSlotId(type)}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
