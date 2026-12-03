// Risultati del Marketing: legge Google Analytics (visite, provenienza, iscrizioni) per l'area privata.
// Solo l'amministratore. La chiave del service account sta nei segreti delle funzioni (GA_SERVICE_ACCOUNT).
const PROPERTY = Deno.env.get("GA_PROPERTY_ID") ?? "567111523";
const cors = {
  "Access-Control-Allow-Origin": "https://private.nocanty.com",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function isAdmin(authorization: string) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_ANON_KEY")!;
  const user = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: authorization } });
  if (!user.ok) return false;
  const { id } = await user.json();
  const role = await fetch(url + "/rest/v1/rpc/has_role", {
    method: "POST",
    headers: { apikey: key, Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify({ _user_id: id, _role: "admin" }),
  });
  return role.ok && (await role.json()) === true;
}

const b64url = (data: ArrayBuffer | string) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...new Uint8Array(data)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function googleToken(account: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: account.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const pem = account.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${b64url(signature)}` }),
  });
  if (!response.ok) throw new Error("Accesso a Google non riuscito");
  return (await response.json()).access_token as string;
}

type Report = { dimensionHeaders?: { name: string }[]; metricHeaders?: { name: string }[]; rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] };
function rows(report: Report) {
  const dims = (report.dimensionHeaders ?? []).map((h) => h.name);
  const mets = (report.metricHeaders ?? []).map((h) => h.name);
  return (report.rows ?? []).map((row) => Object.fromEntries([
    ...dims.map((name, i) => [name, row.dimensionValues[i].value]),
    ...mets.map((name, i) => [name, Number(row.metricValues[i].value)]),
  ]));
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization || !(await isAdmin(authorization))) return json({ error: "Permesso richiesto" }, 403);
  const secret = Deno.env.get("GA_SERVICE_ACCOUNT");
  if (!secret) return json({ connected: false });
  const { days = 28 } = await request.json().catch(() => ({}));
  const range = [{ startDate: `${Math.min(Math.max(Number(days) || 28, 1), 365)}daysAgo`, endDate: "today" }];
  try {
    const token = await googleToken(JSON.parse(secret));
    const report = (body: Record<string, unknown>) => ({ dateRanges: range, ...body });
    const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY}:batchRunReports`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requests: [
        report({ metrics: [{ name: "activeUsers" }, { name: "sessions" }, { name: "screenPageViews" }, { name: "keyEvents" }] }),
        report({ dimensions: [{ name: "sessionDefaultChannelGroup" }, { name: "sessionSource" }], metrics: [{ name: "sessions" }, { name: "activeUsers" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 15 }),
        report({ dimensions: [{ name: "sessionSource" }, { name: "customEvent:form_name" }], metrics: [{ name: "eventCount" }],
          dimensionFilter: { filter: { fieldName: "eventName", stringFilter: { value: "generate_lead" } } }, orderBys: [{ metric: { metricName: "eventCount" }, desc: true }], limit: 20 }),
        report({ dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }], orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }], limit: 10 }),
        report({ dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }], orderBys: [{ dimension: { dimensionName: "date" } }] }),
      ] }),
    });
    if (!response.ok) return json({ connected: true, error: "Google Analytics non ha risposto: " + response.status }, 502);
    const [totals, sources, leads, pages, daily] = (await response.json()).reports.map(rows);
    return json({ connected: true, days: Number(days) || 28, totals: totals[0] ?? {}, sources, leads, pages, daily });
  } catch (error) {
    return json({ connected: true, error: (error as Error).message }, 502);
  }
});
