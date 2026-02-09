/**
 * OCSE Trader - Sell Token Script
 * 
 * Sells tokens on Solana using Jupiter aggregator
 * 
 * Usage: node sell-token.js <TOKEN_MINT> <AMOUNT|all>
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const {
    Connection,
    Keypair,
    PublicKey,
    VersionedTransaction,
    LAMPORTS_PER_SOL
} = require('@solana/web3.js');
const axios = require('axios');

const SOLANA_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const PRIVATE_KEY = process.env.SOLANA_PRIVATE_KEY;

// Jupiter API endpoints
const JUPITER_QUOTE_API = 'https://quote-api.jup.ag/v6/quote';
const JUPITER_SWAP_API = 'https://quote-api.jup.ag/v6/swap';

// SOL mint address
const SOL_MINT = 'So11111111111111111111111111111111111111112';

async function getWallet() {
    if (!PRIVATE_KEY) {
        throw new Error('SOLANA_PRIVATE_KEY not set in .env file');
    }

    try {
        const bs58 = require('bs58');
        const secretKey = bs58.decode(PRIVATE_KEY);
        return Keypair.fromSecretKey(secretKey);
    } catch (e) {
        try {
            const secretKey = Uint8Array.from(JSON.parse(PRIVATE_KEY));
            return Keypair.fromSecretKey(secretKey);
        } catch (e2) {
            throw new Error('Invalid SOLANA_PRIVATE_KEY format. Use base58 or JSON array.');
        }
    }
}

async function getTokenBalance(connection, wallet, tokenMint) {
    try {
        const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
            wallet.publicKey,
            { mint: new PublicKey(tokenMint) }
        );

        if (tokenAccounts.value.length > 0) {
            const balance = tokenAccounts.value[0].account.data.parsed.info.tokenAmount;
            return {
                amount: parseInt(balance.amount),
                decimals: balance.decimals,
                uiAmount: balance.uiAmount
            };
        }
        return { amount: 0, decimals: 0, uiAmount: 0 };
    } catch (error) {
        return { amount: 0, decimals: 0, uiAmount: 0 };
    }
}

async function getQuote(inputMint, outputMint, amount) {
    const params = new URLSearchParams({
        inputMint,
        outputMint,
        amount: amount.toString(),
        slippageBps: '100' // 1% slippage
    });

    const response = await axios.get(`${JUPITER_QUOTE_API}?${params}`);
    return response.data;
}

async function executeSwap(wallet, quote) {
    const swapResponse = await axios.post(JUPITER_SWAP_API, {
        quoteResponse: quote,
        userPublicKey: wallet.publicKey.toBase58(),
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto'
    });

    const { swapTransaction } = swapResponse.data;

    const transactionBuf = Buffer.from(swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(transactionBuf);
    transaction.sign([wallet]);

    const connection = new Connection(SOLANA_RPC, 'confirmed');
    const rawTransaction = transaction.serialize();
    const txid = await connection.sendRawTransaction(rawTransaction, {
        skipPreflight: true,
        maxRetries: 3
    });

    await connection.confirmTransaction(txid, 'confirmed');

    return txid;
}

async function sellToken(tokenMint, amount) {
    console.log(`\n💰 Selling tokens...`);
    console.log(`   Token: ${tokenMint}`);
    console.log(`   Amount: ${amount === 'all' ? 'ALL' : amount}\n`);

    try {
        const wallet = await getWallet();
        const connection = new Connection(SOLANA_RPC, 'confirmed');

        console.log(`   Wallet: ${wallet.publicKey.toBase58()}`);

        const balance = await getTokenBalance(connection, wallet, tokenMint);
        console.log(`   Token Balance: ${balance.uiAmount} tokens`);

        if (balance.amount === 0) {
            throw new Error('No tokens to sell');
        }

        let sellAmount;
        if (amount === 'all') {
            sellAmount = balance.amount;
        } else {
            const parsed = parseFloat(amount);
            sellAmount = Math.floor(parsed * Math.pow(10, balance.decimals));

            if (sellAmount > balance.amount) {
                throw new Error(`Insufficient tokens. Have ${balance.uiAmount}, trying to sell ${parsed}`);
            }
        }

        console.log(`   Selling: ${sellAmount / Math.pow(10, balance.decimals)} tokens`);

        console.log('\n   Getting quote from Jupiter...');
        const quote = await getQuote(tokenMint, SOL_MINT, sellAmount);

        const outAmountSol = parseInt(quote.outAmount) / LAMPORTS_PER_SOL;
        console.log(`   Expected output: ${outAmountSol.toFixed(4)} SOL`);
        console.log(`   Price impact: ${quote.priceImpactPct}%`);

        console.log('\n   Executing swap...');
        const txid = await executeSwap(wallet, quote);

        console.log('\n═══════════════════════════════════════');
        console.log('   ✅ Sell order executed!');
        console.log(`   TX: https://solscan.io/tx/${txid}`);
        console.log('═══════════════════════════════════════\n');

        return txid;
    } catch (error) {
        console.error(`\n❌ Error: ${error.message}`);
        if (error.response?.data) {
            console.error(error.response.data);
        }
        process.exit(1);
    }
}

// Main execution
const args = process.argv.slice(2);
const tokenMint = args[0];
const amount = args[1];

if (!tokenMint || !amount) {
    console.log(`
OCSE Trader - Sell Token

Usage: node sell-token.js <TOKEN_MINT> <AMOUNT|all>

Examples:
  node sell-token.js EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v 100
  node sell-token.js EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v all
`);
    process.exit(0);
}

sellToken(tokenMint, amount);
