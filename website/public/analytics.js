(() => {
  "use strict";
  const script = document.currentScript;
  const conversion = script?.dataset.adsConversion;
  const settings = document.querySelector("[data-privacy-settings]");
  if (!settings || location.protocol !== "https:" || location.hostname !== script.dataset.siteHost) return;

  const choicesKey = "__Host-site_choices";
  const visitorKey = "__Host-site_visitor";
  const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function readCookie(name) {
    try { return document.cookie.split(/;\s*/).find(part => part.startsWith(name + "="))?.slice(name.length + 1); }
    catch { return undefined; }
  }
  const writeCookie = (name, value, age) => {
    try { document.cookie = name + "=" + value + "; Path=/; Max-Age=" + age + "; Secure; SameSite=Lax"; }
    catch { /* The subsequent read confirms whether the browser saved the choice. */ }
  };

  // Remove the former Nano ID without reading it or transferring it into the new cookie.
  if (script.dataset.legacyNano !== undefined) {
    if (readCookie("nano_md_visitor_id")) writeCookie("nano_md_visitor_id", "", 0);
    try {
      localStorage.removeItem("nano_md_visitor_id");
      if (localStorage.getItem("te_analytics_excluded") === "true") writeCookie("nano_md_analytics_excluded", "true", 31536000);
    } catch { /* Storage can be disabled. */ }
  }

  function privacySignal() {
    return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" ||
      readCookie("nano_md_analytics_excluded") === "true";
  }
  function choices() {
    const value = readCookie(choicesKey) || "";
    const saved = /^v1\.[01][01]\.\d{4}-\d{2}-\d{2}$/.test(value);
    const allowed = saved && !privacySignal();
    return { saved, analytics: allowed && value[3] === "1", ads: Boolean(conversion && allowed && value[4] === "1") };
  }

  let pageRecorded = false;
  let adsLoaded = false;
  function googleTag() { window.dataLayer.push(arguments); }
  const adsDenied = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" };

  function applyChoices() {
    const current = choices();
    if (!current.analytics) {
      if (readCookie(visitorKey)) writeCookie(visitorKey, "", 0);
    } else if (!pageRecorded && crypto.randomUUID) {
      if (!idPattern.test(readCookie(visitorKey) || "")) writeCookie(visitorKey, crypto.randomUUID(), 31536000);
      if (idPattern.test(readCookie(visitorKey) || "")) {
        let referrer = "";
        try { referrer = new URL(document.referrer).hostname; } catch { /* Direct visit. */ }
        pageRecorded = true;
        fetch("/_analytics/view", {
          method: "POST", credentials: "same-origin", keepalive: true, referrerPolicy: "strict-origin",
          headers: { "X-Page-Path": location.pathname, "X-Referrer-Host": referrer },
        }).catch(() => {});
      }
    }

    if (current.ads && !adsLoaded) {
      adsLoaded = true;
      const tagId = conversion.split("/")[0];
      window.dataLayer = window.dataLayer || [];
      googleTag("consent", "default", adsDenied);
      googleTag("consent", "update", { ...adsDenied, ad_storage: "granted", ad_user_data: "granted" });
      googleTag("js", new Date());
      googleTag("config", tagId, { allow_ad_personalization_signals: false, cookie_domain: location.hostname });
      const tag = document.createElement("script");
      tag.async = true;
      tag.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(tagId);
      document.head.append(tag);
    } else if (!current.ads && adsLoaded) {
      googleTag("consent", "update", adsDenied);
      for (const cookie of document.cookie.split(/;\s*/)) {
        const name = cookie.split("=")[0];
        if (name.startsWith("_gcl_")) writeCookie(name, "", 0);
      }
      location.reload();
    }
  }

  const form = document.createElement("form");
  form.className = "site-privacy";
  form.setAttribute("aria-label", "Website privacy settings");
  form.innerHTML =
    '<strong>Privacy settings</strong><p>Allow this site to count page views and download requests with a cookie that recognizes this browser. You can change your choice in the footer.</p>' +
    '<div class="site-privacy-options"><label><input type="checkbox" name="analytics"> Site analytics</label>' +
    (conversion ? '<label><input type="checkbox" name="ads"> Google Ads download measurement</label>' : '') +
    '</div><div class="site-privacy-actions"><button type="button" data-decline>Decline optional</button><button type="submit">Save choices</button></div>' +
    '<p data-privacy-status role="status" hidden></p>';
  const analyticsInput = form.elements.namedItem("analytics");
  const adsInput = form.elements.namedItem("ads");
  const status = form.querySelector("[data-privacy-status]");
  function syncForm() {
    const current = choices();
    analyticsInput.checked = current.analytics;
    if (adsInput) adsInput.checked = current.ads;
    analyticsInput.disabled = privacySignal();
    if (adsInput) adsInput.disabled = privacySignal();
    status.hidden = !privacySignal();
    status.textContent = privacySignal() ? "Your browser’s privacy preference turns optional tracking off." : "";
  }
  function save(analytics, ads) {
    const day = new Date().toISOString().slice(0, 10);
    const value = "v1." + (analytics ? "1" : "0") + (ads ? "1" : "0") + "." + day;
    writeCookie(choicesKey, value, 15552000);
    if (readCookie(choicesKey) !== value) {
      status.hidden = false;
      status.textContent = "Cookie settings could not be saved in this browser.";
      return;
    }
    form.hidden = true;
    settings.setAttribute("aria-expanded", "false");
    settings.focus({ preventScroll: true });
    applyChoices();
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    save(analyticsInput.checked && !privacySignal(), Boolean(adsInput?.checked && !privacySignal()));
  });
  form.querySelector("[data-decline]").addEventListener("click", () => save(false, false));
  form.id = "website-privacy-settings";
  const header = document.querySelector("body > header");
  if (header) header.after(form); else document.body.prepend(form);
  form.hidden = choices().saved || privacySignal();
  settings.hidden = false;
  settings.setAttribute("aria-controls", form.id);
  settings.setAttribute("aria-expanded", String(!form.hidden));
  settings.addEventListener("click", () => {
    syncForm();
    form.hidden = false;
    settings.setAttribute("aria-expanded", "true");
    form.scrollIntoView({ block: "center" });
    form.querySelector("button").focus({ preventScroll: true });
  });
  if (conversion) {
    function onDownload(event) {
      if (!event.isTrusted || event.defaultPrevented || !adsLoaded || !choices().ads ||
          !(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!link) return;
      const url = new URL(link.href);
      if (url.origin === location.origin && url.pathname === "/download") {
        googleTag("event", "conversion", { send_to: conversion, transport_type: "beacon" });
      }
    }
    document.addEventListener("click", event => { if (event.button === 0) onDownload(event); });
    document.addEventListener("auxclick", event => { if (event.button === 1) onDownload(event); });
  }
  syncForm();
  applyChoices();
  window.addEventListener("pageshow", applyChoices);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) applyChoices(); });
})();
