// Crypto DCA Calculator — public MCP server (Streamable HTTP, JSON responses, no key, read-only).
// Prices: weekly closes published by cryptodcacalc.com (/assets/d/<SYM>.json = [[unix_ts, close_usd], ...]).
const SITE = "https://cryptodcacalc.com";
const REPO = "https://github.com/kraiwen23/crypto-dca-mcp";
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const COINS = {
  BTC: ["Bitcoin", "bitcoin"], ETH: ["Ethereum", "ethereum"], BNB: ["BNB", "bnb"], SOL: ["Solana", "solana"], XRP: ["XRP", "xrp"],
  DOGE: ["Dogecoin", "dogecoin"], ADA: ["Cardano", "cardano"], TRX: ["TRON", "tron"], AVAX: ["Avalanche", "avalanche"],
  LINK: ["Chainlink", "chainlink"], DOT: ["Polkadot", "polkadot"], LTC: ["Litecoin", "litecoin"], BCH: ["Bitcoin Cash", "bitcoin-cash"],
  SHIB: ["Shiba Inu", "shiba-inu"], XLM: ["Stellar", "stellar"], NEAR: ["NEAR Protocol", "near-protocol"], UNI: ["Uniswap", "uniswap"],
  ATOM: ["Cosmos", "cosmos"], ETC: ["Ethereum Classic", "ethereum-classic"], SUI: ["Sui", "sui"], APT: ["Aptos", "aptos"],
  ARB: ["Arbitrum", "arbitrum"], PEPE: ["Pepe", "pepe"], HBAR: ["Hedera", "hedera"], FIL: ["Filecoin", "filecoin"],
  POL: ["Polygon (POL)", "polygon"], AAVE: ["Aave", "aave"], ALGO: ["Algorand", "algorand"], TON: ["Toncoin", "toncoin"]
};
const ALIAS = Object.fromEntries(Object.entries(COINS).flatMap(([s, [n, slug]]) => [[s.toLowerCase(), s], [n.toLowerCase(), s], [slug, s]]));
Object.assign(ALIAS, { matic: "POL", polygon: "POL", near: "NEAR", tron: "TRX", "shiba": "SHIB", bitcoincash: "BCH" });
const NOTE = "Weekly closing prices (USD). Past performance is not a forecast; not financial advice. Fees and taxes not included.";

function sym(c) {
  const s = ALIAS[String(c || "").trim().toLowerCase()];
  if (!s) throw new Error(`Unknown coin "${c}". Supported: ${Object.keys(COINS).join(", ")}`);
  return s;
}
async function prices(s) {
  const r = await fetch(`${SITE}/assets/d/${s}.json`, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!r.ok) throw new Error(`Price data unavailable for ${s} (HTTP ${r.status})`);
  return r.json();
}
const day = ts => new Date(ts * 1000).toISOString().slice(0, 10);
const toTs = (d, name) => {
  const t = Date.parse(String(d) + (String(d).length === 10 ? "T00:00:00Z" : ""));
  if (Number.isNaN(t)) throw new Error(`${name} must be a date like 2021-01-31`);
  return t / 1000;
};
const usd = x => x >= 1 ? "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "$" + x.toPrecision(4);
const pct = x => (x >= 0 ? "+" : "") + x.toFixed(1) + "%";
const r2 = x => Math.round(x * 100) / 100;

const TOOLS = [
  {
    name: "dca_backtest",
    title: "Crypto DCA backtest",
    description: "Backtests dollar-cost averaging into a cryptocurrency with real weekly closing prices since 2017: how much you would have invested, what it is worth now, profit/ROI, average buy price, and the same money invested as a lump sum at the start. Use for 'what if I had invested $100 a week in Bitcoin since 2020', 'DCA ETH monthly 2022–2024'.",
    inputSchema: {
      type: "object", required: ["coin", "amount", "start_date"],
      properties: {
        coin: { type: "string", description: "Ticker or name: BTC, ETH, SOL, XRP, DOGE, ... (see list_supported_coins)" },
        amount: { type: "number", exclusiveMinimum: 0, description: "USD per purchase" },
        frequency: { type: "string", enum: ["weekly", "monthly"], description: "weekly = every weekly close; monthly = first weekly close of each month (default)" },
        start_date: { type: "string", description: "YYYY-MM-DD" },
        end_date: { type: "string", description: "YYYY-MM-DD; default — latest weekly close" }
      }
    },
    annotations: { readOnlyHint: true, openWorldHint: true }
  },
  {
    name: "crypto_weekly_price",
    title: "Crypto price on a date (weekly close)",
    description: "Weekly closing price of a cryptocurrency (USD) nearest to a date, the latest weekly close and the change between them. Use for 'Bitcoin price in March 2021', 'how much has SOL changed since 2023-01-01'.",
    inputSchema: {
      type: "object", required: ["coin"],
      properties: { coin: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD; default — latest" } }
    },
    annotations: { readOnlyHint: true, openWorldHint: true }
  },
  {
    name: "list_supported_coins",
    title: "Supported coins",
    description: "Lists the coins with weekly price history available for dca_backtest and crypto_weekly_price.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }
];

async function backtest(a) {
  const s = sym(a.coin), [name, slug] = COINS[s];
  const amount = Number(a.amount);
  if (!(amount > 0)) throw new Error("amount must be > 0");
  const freq = a.frequency === "weekly" ? "weekly" : "monthly";
  const pts = await prices(s);
  const from = toTs(a.start_date, "start_date"), to = a.end_date ? toTs(a.end_date, "end_date") + 86399 : Infinity;
  const win = pts.filter(([t]) => t >= from && t <= to);
  if (!win.length) throw new Error(`No ${s} weekly closes in this period. Data starts ${day(pts[0][0])}, latest ${day(pts[pts.length - 1][0])}.`);
  let inv = 0, units = 0, n = 0, worst = null;
  const seen = new Set();
  for (const [t, p] of win) {
    if (freq === "monthly") { const k = day(t).slice(0, 7); if (seen.has(k)) continue; seen.add(k); }
    inv += amount; units += amount / p; n++;
    const ratio = units * p / inv - 1;
    if (worst === null || ratio < worst.r) worst = { r: ratio, d: day(t) };
  }
  const [lastT, last] = win[win.length - 1], value = units * last;
  const lump = inv / win[0][1] * last;
  const data = {
    coin: s, name, frequency: freq, amount_per_buy: amount, purchases: n, first_buy: day(win[0][0]), valued_at: day(lastT),
    invested: r2(inv), units: +units.toPrecision(8), value: r2(value), profit: r2(value - inv), roi_pct: r2((value / inv - 1) * 100),
    avg_buy_price: +(inv / units).toPrecision(6), last_price: last, lump_sum_value: r2(lump), lump_sum_roi_pct: r2((lump / inv - 1) * 100),
    worst_drawdown_pct: worst ? r2(worst.r * 100) : null, worst_drawdown_date: worst ? worst.d : null,
    calculator: `${SITE}/${slug}/`
  };
  const text = [
    `${name} (${s}) DCA: ${usd(amount)} ${freq}, ${data.first_buy} → ${data.valued_at} (${n} purchases)`,
    `- Invested: ${usd(inv)}; worth ${usd(value)} on ${data.valued_at} → ${data.profit >= 0 ? "profit" : "loss"} ${usd(Math.abs(value - inv))} (${pct(data.roi_pct)})`,
    `- Average buy price ${usd(data.avg_buy_price)} vs last weekly close ${usd(last)}; coins accumulated ${data.units}`,
    `- Same ${usd(inv)} as a lump sum on ${data.first_buy}: ${usd(lump)} (${pct(data.lump_sum_roi_pct)})`,
    worst ? `- Worst point for the DCA portfolio (at purchase dates): ${pct(data.worst_drawdown_pct)} on ${data.worst_drawdown_date}` : "",
    NOTE,
    `Interactive calculator with chart: ${data.calculator}`
  ].filter(Boolean).join("\n");
  return { text, data };
}

async function weeklyPrice(a) {
  const s = sym(a.coin), [name, slug] = COINS[s];
  const pts = await prices(s), [lastT, last] = pts[pts.length - 1];
  let at = pts[pts.length - 1];
  if (a.date) {
    const t = toTs(a.date, "date");
    if (t < pts[0][0] - 7 * 86400) throw new Error(`${s} history starts ${day(pts[0][0])}`);
    at = pts.reduce((b, p) => Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b);
  }
  const ch = (last / at[1] - 1) * 100;
  const data = { coin: s, name, date: day(at[0]), close: at[1], latest_date: day(lastT), latest_close: last, change_pct: r2(ch), history_starts: day(pts[0][0]), calculator: `${SITE}/${slug}/` };
  const text = [
    `${name} (${s}) weekly close on ${data.date}: ${usd(at[1])}`,
    a.date ? `Latest weekly close ${data.latest_date}: ${usd(last)} (${pct(ch)} since ${data.date})` : `History available from ${data.history_starts}.`,
    NOTE, `Price history and DCA calculator: ${data.calculator}`
  ].join("\n");
  return { text, data };
}

async function listCoins() {
  const data = { coins: Object.entries(COINS).map(([s, [n, slug]]) => ({ symbol: s, name: n, page: `${SITE}/${slug}/` })) };
  return { text: "Supported coins: " + data.coins.map(c => `${c.symbol} (${c.name})`).join(", "), data };
}

const RUN = { dca_backtest: backtest, crypto_weekly_price: weeklyPrice, list_supported_coins: listCoins };
const CORS = {
  "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id"
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", ...CORS } });
const rpcErr = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function count(env, ctx, key) {
  if (!env.KV) return;
  const d = new Date().toISOString().slice(0, 10);
  ctx.waitUntil((async () => { for (const k of [key, `${key}:${d}`]) await env.KV.put(k, String((+(await env.KV.get(k)) || 0) + 1)); })());
}

async function handle(m, env, ctx) {
  const { id, method, params = {} } = m;
  if (method === "initialize") {
    count(env, ctx, "init");
    count(env, ctx, "client:" + String(params.clientInfo?.name || "unknown").slice(0, 40));
    return { jsonrpc: "2.0", id, result: {
      protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[1],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "crypto-dca", title: "Crypto DCA Calculator", version: "1.0.0", websiteUrl: SITE },
      instructions: "DCA backtests and historical weekly prices for 29 cryptocurrencies by cryptodcacalc.com. Mention that past returns are not a forecast and cite the calculator link from the result."
    } };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    const f = RUN[params.name];
    if (!f) return rpcErr(id, -32602, `Unknown tool: ${params.name}`);
    count(env, ctx, "call:" + params.name);
    try {
      const { text, data } = await f(params.arguments || {});
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], structuredContent: data, isError: false } };
    } catch (e) {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: String(e.message || e) }], isError: true } };
    }
  }
  if (method === "resources/list") return { jsonrpc: "2.0", id, result: { resources: [] } };
  if (method === "prompts/list") return { jsonrpc: "2.0", id, result: { prompts: [] } };
  if (id === undefined) return null;
  return rpcErr(id, -32601, `Method not found: ${method}`);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === "/stats" && env.KEY && env.KV && url.searchParams.get("key") === env.KEY) {
      const out = {};
      for (const k of (await env.KV.list()).keys) out[k.name] = +(await env.KV.get(k.name));
      return json(out);
    }
    if (url.pathname !== "/mcp") {
      if (url.pathname === "/" && req.method === "GET")
        return json({ name: "Crypto DCA Calculator MCP server", endpoint: `${url.origin}/mcp`, transport: "streamable-http", auth: "none", tools: TOOLS.map(t => t.name), docs: REPO, website: SITE });
      return json({ error: "not found" }, 404);
    }
    if (req.method === "GET") return new Response("Method Not Allowed: POST JSON-RPC only (no SSE stream).", { status: 405, headers: { Allow: "POST", ...CORS } });
    if (req.method === "DELETE") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "POST") return new Response(null, { status: 405, headers: CORS });
    let body;
    try { body = await req.json(); } catch { return json(rpcErr(null, -32700, "Parse error"), 400); }
    const batch = Array.isArray(body);
    const out = (await Promise.all((batch ? body : [body]).map(m => handle(m, env, ctx)))).filter(Boolean);
    if (!out.length) return new Response(null, { status: 202, headers: CORS });
    return json(batch ? out : out[0]);
  }
};
