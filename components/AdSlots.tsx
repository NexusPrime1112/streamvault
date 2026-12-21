"use client";

import { useEffect, useRef } from "react";

export const SMARTLINK_URL = "https://araplhn.org/4/a881cbfaa87af111fda5c568cbe3ad5b";

export function NativeBannerAd() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || el.dataset.loaded === "1") return;
    el.dataset.loaded = "1";

    const script = document.createElement("script");
    script.async = true;
    script.setAttribute("fetchpriority", "high");
    script.setAttribute("data-cfasync", "false");
    script.src = "https://bauval.org/21/58e6a53f326d5d27331ebdef8ba585d8";
    el.appendChild(script);
  }, []);

  return (
    <div className="adSlotWrap" ref={hostRef}>
      <div id="container-58e6a53f326d5d27331ebdef8ba585d8" />
    </div>
  );
}

export function Banner300x250Ad() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || el.dataset.loaded === "1") return;
    el.dataset.loaded = "1";

    const configScript = document.createElement("script");
    configScript.textContent = `
      atOptions = {
        'key' : '44ab07dbcf147a1c8ab243b6549f920f',
        'format' : 'iframe',
        'height' : 250,
        'width' : 300,
        'params' : {}
      };
    `;

    const invokeScript = document.createElement("script");
    invokeScript.setAttribute("data-cfasync", "false");
    invokeScript.src = "https://bauval.org/22/44ab07dbcf147a1c8ab243b6549f920f";

    el.appendChild(configScript);
    el.appendChild(invokeScript);
  }, []);

  return <div className="adBanner300" ref={hostRef} />;
}

export function SmartlinkBanner() {
  return (
    <div className="smartlinkWrap">
      <a
        className="smartlinkCard"
        href={SMARTLINK_URL}
        target="_blank"
        rel="noopener noreferrer sponsored"
      >
        <span className="smartlinkBadge">SPONSORED</span>
        <span className="smartlinkText">Explore Featured Partner Offers</span>
        <span className="smartlinkArrow">↗</span>
      </a>
    </div>
  );
}
