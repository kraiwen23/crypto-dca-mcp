# Crypto DCA Calculator MCP server

Free public [MCP](https://modelcontextprotocol.io) server that lets AI assistants **backtest dollar-cost averaging (DCA) into crypto with real weekly closing prices since 2017** and look up historical prices for 29 coins (BTC, ETH, SOL, XRP, DOGE, ADA, TON, …). No sign-up, no API key, read-only.

**Endpoint:** `https://crypto-dca-mcp.kraiw.workers.dev/mcp` (Streamable HTTP, JSON responses, no auth)

## Connect

**Claude Desktop / claude.ai** — Settings → Connectors → *Add custom connector* → paste the endpoint URL.

**Claude Code**
```
claude mcp add --transport http crypto-dca https://crypto-dca-mcp.kraiw.workers.dev/mcp
```

**Cursor / VS Code / other clients** (`mcp.json`)
```json
{ "mcpServers": { "crypto-dca": { "url": "https://crypto-dca-mcp.kraiw.workers.dev/mcp" } } }
```

**Clients without remote-server support** — via [mcp-remote](https://www.npmjs.com/package/mcp-remote):
```json
{ "mcpServers": { "crypto-dca": { "command": "npx", "args": ["-y", "mcp-remote", "https://crypto-dca-mcp.kraiw.workers.dev/mcp"] } } }
```

## Tools

| Tool | What it answers |
|---|---|
| `dca_backtest` | "What if I had invested $100 every week in Bitcoin since 2020?" — invested, current value, profit/ROI, average buy price, worst drawdown, and the same money as a lump sum. Weekly or monthly buys, any start/end date |
| `crypto_weekly_price` | Weekly close of a coin nearest to a date and the change to the latest close |
| `list_supported_coins` | The 29 coins with history |

Each result has a short text answer, structured data (`structuredContent`) and a link to the interactive calculator with a chart on [cryptodcacalc.com](https://cryptodcacalc.com/).

Example prompts: "If I had bought $50 of Solana every month in 2022–2023, how much would I have?", "DCA vs lump sum for ETH since 2021", "What was the Bitcoin price in March 2020?"

## Data and limits

Weekly closing prices in USD, the same series that powers [cryptodcacalc.com](https://cryptodcacalc.com/) (updated weekly; open dataset: [crypto-weekly-prices](https://github.com/kraiwen23/crypto-weekly-prices)). Monthly DCA buys on the first weekly close of each month. Fees, spreads and taxes are not included. Past performance is not a forecast; not financial advice.

## Privacy

No accounts, no personal data. The server keeps only anonymous counters (calls per tool and client name per day).

## License

MIT. Source: [`worker.js`](worker.js) (Cloudflare Worker, no dependencies).
