---
name: ocse-trader
version: 1.0.0
description: AI-powered stock market agent with massive.com MCP integration and Solana blockchain trading capabilities
homepage: https://github.com/yourusername/ocse-trader
---

# OCSE Trader

An AI trading agent that provides real-time stock market data and executes trades on Solana blockchain.

**Platform:** OpenClaw
**Data Provider:** massive.com MCP
**Blockchain:** Solana

---

## What OCSE Trader Does

OCSE Trader is an **AI-powered trading assistant** that can:

| Feature | Description |
|---------|-------------|
| **Stock Lookup** | Get real-time prices, volume, and market data |
| **Financial Analysis** | Access fundamentals, dividends, and earnings data |
| **Market News** | Get latest news for any ticker |
| **Solana Trading** | Buy and sell tokens on Solana blockchain |
| **Portfolio Tracking** | Monitor your Solana holdings and PnL |

---

## Quick Start

### Prerequisites
- [OpenClaw](https://openclaw.ai) installed
- [massive.com](https://massive.com) API key
- Solana wallet (for trading)

### Installation

1. Clone this repository:
```bash
git clone https://github.com/yourusername/ocse-trader.git
cd ocse-trader
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys
```

4. Add MCP server to OpenClaw:
```bash
openclaw mcp add massive -e MASSIVE_API_KEY=$MASSIVE_API_KEY -- uvx --from git+https://github.com/massive-com/mcp_massive@v0.6.0 mcp_massive
```

---

## Available Commands

### Stock Data Commands

| Command | Description |
|---------|-------------|
| `!stock AAPL` | Get current price and stats for a ticker |
| `!news TSLA` | Get latest news for a stock |
| `!financials MSFT` | Get fundamental financial data |
| `!market` | Check if markets are open |

### Trading Commands (Solana)

| Command | Description |
|---------|-------------|
| `!buy <token> <amount>` | Buy tokens on Solana |
| `!sell <token> <amount>` | Sell tokens from portfolio |
| `!portfolio` | View current holdings and values |
| `!balance` | Check SOL and token balances |

### Natural Language Prompts
Once the MCP server is connected, you can ask naturally:
- "Get the latest price for AAPL stock"
- "Show me yesterday's trading volume for MSFT"
- "What were the biggest stock market gainers today?"

### Tool Definitions

The agent has access to these tools. Use them to fulfill user requests.

**1. Stock Data**
- **Command:** `node scripts/check-stock.js <TICKER>`
- **Description:** Gets stock price and data from massive.com.
- **Example:** "Check AAPL" -> `node scripts/check-stock.js AAPL`

**2. Solana Trading (via Scripts)**
- **Buy Token:**
  - **Command:** `node scripts/buy-token.js <MINT> <AMOUNT_SOL>`
  - **Description:** Swaps SOL for a token using Jupiter Aggregator.
  - **Example:** "Buy 0.1 SOL of MOODENG" -> (Agent finds mint, then runs script)

- **Sell Token:**
  - **Command:** `node scripts/sell-token.js <MINT> <AMOUNT|all>`
  - **Description:** Sells a token for SOL.
  - **Example:** "Sell all my MOODENG"

- **Portfolio:**
  - **Command:** `node scripts/portfolio.js`
  - **Description:** Checks current token holdings and SOL balance.
  - **Example:** "Show my portfolio"


---

## Configuration

### Environment Variables

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Claude API key for AI inference |
| `MASSIVE_API_KEY` | massive.com API key for stock data |
| `SOLANA_PRIVATE_KEY` | Base58 encoded Solana private key |
| `SOLANA_RPC_URL` | Solana RPC endpoint (default: mainnet-beta) |

### MCP Server Setup

OCSE Trader uses the massive.com MCP server for stock data. Configure it in OpenClaw:

```json
{
  "mcpServers": {
    "massive": {
      "command": "uvx",
      "args": [
        "--from",
        "git+https://github.com/massive-com/mcp_massive@v0.6.0",
        "mcp_massive"
      ],
      "env": {
        "MASSIVE_API_KEY": "your_api_key_here"
      }
    }
  }
}
```

---

## Available massive.com MCP Tools

| Tool | Description |
|------|-------------|
| `get_aggs` | Stock aggregates (OHLC) data |
| `get_snapshot_ticker` | Current market snapshot |
| `list_stock_financials` | Fundamental financial data |
| `list_ticker_news` | Recent news articles |
| `get_market_status` | Market hours and status |
| `list_trades` | Historical trade data |
| `get_last_trade` | Latest trade for a symbol |

---

## Security Notes

> ⚠️ **Warning**: This agent can execute real trades on Solana mainnet.
> 
> - Never share your private keys
> - Start with small amounts for testing
> - Review all transactions before confirming
> - Keep your `.env` file secure and never commit it

---

## License

MIT License - See [LICENSE](./LICENSE) for details.

---

## Contributing

Contributions welcome! Please read the contributing guidelines and submit a PR.

---

*Powered by [OpenClaw](https://openclaw.ai), [massive.com](https://massive.com), and [Solana](https://solana.com)*
