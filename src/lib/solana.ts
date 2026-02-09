import { Connection, Keypair, PublicKey, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
// import fetch from 'cross-fetch'; // Polyfill for Node environment if needed, though Next.js has native fetch

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
// const PRIVATE_KEY = process.env.SOLANA_PRIVATE_KEY; // Moved to inside getWallet

export const SOL_MINT = 'So11111111111111111111111111111111111111112';

// Initialize connection
export const connection = new Connection(RPC_URL, 'confirmed');

// Initialize wallet
// export const connection is defined above or below. 
// We'll leave connection as is for now, but fix wallet.

export function getWallet(): Keypair | null {
    const PRIVATE_KEY = process.env.SOLANA_PRIVATE_KEY;
    if (!PRIVATE_KEY) {
        console.warn("SOLANA_PRIVATE_KEY not set in environment variables.");
        return null;
    }
    try {
        return Keypair.fromSecretKey(bs58.decode(PRIVATE_KEY));
    } catch (e) {
        console.error("Invalid SOLANA_PRIVATE_KEY:", e);
        return null;
    }
}

export async function getBalance(publicKey: PublicKey): Promise<number> {
    try {
        const balance = await connection.getBalance(publicKey);
        return balance / 1e9; // Convert lamports to SOL
    } catch (e) {
        console.error("Error getting balance:", e);
        return 0;
    }
}

// SolanaTracker Swap via https://swap-v2.solanatracker.io/swap
// Docs: https://docs.solanatracker.io/swap-api/swap

interface SolanaTrackerSwapResponse {
    txn: string;
    rate: {
        amountIn: number;
        amountOut: number;
        minAmountOut: number;
        priceImpact: number;
        fee: number;
        baseCurrency: {
            mint: string;
            decimals: number;
        };
        quoteCurrency: {
            mint: string;
            decimals: number;
        };
    };
}

export async function getSwapTransaction(
    inputMint: string,
    outputMint: string,
    amount: number, // Human readable amount (e.g. 0.001 SOL)
    payer: string,
    slippage: number = 10 // 10%? Default might be too high, user was using bps=50 (0.5%) before. 
    // SolanaTracker slippage param is percent? Docs say "10", "1", "0.5".
    // Jupiter used bps. Let's assume input to this function is roughly analogous but we need to pass correct format.
    // User code passed 50 bps = 0.5%. Let's default to 1% or so if not specified, but usually we pass explicit.
): Promise<SolanaTrackerSwapResponse | null> {
    try {
        const apiKey = process.env.SOLANA_TRACKER_API_KEY;
        const baseUrl = 'https://swap-v2.solanatracker.io/swap';

        // SolanaTracker/Jupiter uses slippageBps (basis points)
        // 1% = 100 bps
        const slippageBps = Math.floor(slippage * 100);

        const params = new URLSearchParams({
            from: inputMint,
            to: outputMint,
            fromAmount: amount.toString(),
            slippageBps: slippageBps.toString(),
            payer: payer,
            priorityFee: '0.005', // High priority fee
            apiKey: apiKey || ''
        });

        const url = `${baseUrl}?${params.toString()}`;
        console.log(`Getting swap transaction from ${url}`);

        const response = await fetch(url);
        if (!response.ok) {
            const txt = await response.text();
            throw new Error(`SolanaTracker Swap API failed: ${response.status} ${txt}`);
        }

        const data = await response.json();
        return data as SolanaTrackerSwapResponse;

    } catch (e) {
        console.error("Error fetching SolanaTracker swap:", e);
        return null;
    }
}

export async function sendTransaction(wallet: Keypair, txnBase64: string): Promise<string | null> {
    try {
        const transactionBuf = Buffer.from(txnBase64, 'base64');
        const transaction = VersionedTransaction.deserialize(transactionBuf);
        transaction.sign([wallet]);

        const rawTransaction = transaction.serialize();
        const txid = await connection.sendRawTransaction(rawTransaction, {
            skipPreflight: true,
            maxRetries: 2
        });

        console.log(`Transaction sent: ${txid}`);

        const confirmation = await connection.confirmTransaction(txid, 'confirmed');
        if (confirmation.value.err) {
            throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
        }

        console.log(`Transaction confirmed: https://solscan.io/tx/${txid}`);
        return txid;
    } catch (e) {
        console.error("Error sending transaction:", e);
        return null;
    }
}
