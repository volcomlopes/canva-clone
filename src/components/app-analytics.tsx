"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";

// Caminhos com TOKEN secreto na URL: o analytics registra so o formato da
// rota, nunca o token (ex: /aprovar/abc123 -> /aprovar/[token]).
const TOKEN_ROUTES = [/^\/aprovar\/[^/]+/, /^\/invite\/[^/]+/];

function redactTokens(event: BeforeSendEvent): BeforeSendEvent {
  try {
    const url = new URL(event.url);
    for (const re of TOKEN_ROUTES) {
      if (re.test(url.pathname)) {
        url.pathname = url.pathname.replace(re, (m) => m.replace(/\/[^/]+$/, "/[token]"));
        url.search = "";
        return { ...event, url: url.toString() };
      }
    }
    return event;
  } catch {
    return event;
  }
}

export const AppAnalytics = () => {
  return <Analytics beforeSend={redactTokens} />;
};
