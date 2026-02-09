/**
 * OCSE Trader - Buy Token Script
 * 
 * Buys tokens on Solana using Jupiter aggregator
 * 
 * Usage: node buy-token.js <TOKEN_MINT> <AMOUNT_SOL>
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

    // Try to parse as base58 or JSON array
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

async function getQuote(inputMint, outputMint, amountLamports) {
    const params = new URLSearchParams({
        inputMint,
        outputMint,
        amount: amountLamports.toString(),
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

    // Deserialize and sign
    const transactionBuf = Buffer.from(swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(transactionBuf);
    transaction.sign([wallet]);

    // Send transaction
    const connection = new Connection(SOLANA_RPC, 'confirmed');
    const rawTransaction = transaction.serialize();
    const txid = await connection.sendRawTransaction(rawTransaction, {
        skipPreflight: true,
        maxRetries: 3
    });

    // Confirm
    await connection.confirmTransaction(txid, 'confirmed');

    return txid;
}

async function buyToken(tokenMint, amountSol) {
    console.log(`\n🛒 Buying tokens...`);
    console.log(`   Token: ${tokenMint}`);
    console.log(`   Amount: ${amountSol} SOL\n`);

    try {
        const wallet = await getWallet();
        console.log(`   Wallet: ${wallet.publicKey.toBase58()}`);

        const connection = new Connection(SOLANA_RPC, 'confirmed');
        const balance = await connection.getBalance(wallet.publicKey);
        console.log(`   Balance: ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);

        const amountLamports = Math.floor(amountSol * LAMPORTS_PER_SOL);

        if (balance < amountLamports) {
            throw new Error(`Insufficient balance. Need ${amountSol} SOL but have ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
        }

        console.log('\n   Getting quote from Jupiter...');
        const quote = await getQuote(SOL_MINT, tokenMint, amountLamports);

        const outAmount = parseInt(quote.outAmount);
        console.log(`   Expected output: ${outAmount} tokens`);
        console.log(`   Price impact: ${quote.priceImpactPct}%`);

        console.log('\n   Executing swap...');
        const txid = await executeSwap(wallet, quote);

        console.log('\n═══════════════════════════════════════');
        console.log('   ✅ Buy order executed!');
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
const amountSol = parseFloat(args[1]);

if (!tokenMint || isNaN(amountSol)) {
    console.log(`
OCSE Trader - Buy Token

Usage: node buy-token.js <TOKEN_MINT> <AMOUNT_SOL>

Example:
  node buy-token.js EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v 0.1
  (Buys 0.1 SOL worth of USDC)
`);
    process.exit(0);
}

buyToken(tokenMint, amountSol);
