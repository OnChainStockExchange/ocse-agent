/**
 * OCSE Trader - Portfolio Script
 * 
 * Shows all token holdings and their values
 * 
 * Usage: node portfolio.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const {
    Connection,
    Keypair,
    PublicKey,
    LAMPORTS_PER_SOL
} = require('@solana/web3.js');

const SOLANA_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const PRIVATE_KEY = process.env.SOLANA_PRIVATE_KEY;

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

async function getPortfolio() {
    console.log('\n📊 OCSE Trader Portfolio\n');

    try {
        const wallet = await getWallet();
        const connection = new Connection(SOLANA_RPC, 'confirmed');

        console.log('═══════════════════════════════════════════════════════');
        console.log(`  Wallet: ${wallet.publicKey.toBase58()}`);
        console.log('═══════════════════════════════════════════════════════\n');

        // Get SOL balance
        const solBalance = await connection.getBalance(wallet.publicKey);
        console.log(`  💰 SOL Balance: ${(solBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL\n`);

        // Get all token accounts
        console.log('  📦 Token Holdings:\n');

        const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
            wallet.publicKey,
            { programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') }
        );

        // Also check Token-2022
        const token2022Accounts = await connection.getParsedTokenAccountsByOwner(
            wallet.publicKey,
            { programId: new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb') }
        );

        const allAccounts = [...tokenAccounts.value, ...token2022Accounts.value];

        if (allAccounts.length === 0) {
            console.log('     No tokens found.\n');
        } else {
            let tokenCount = 0;

            for (const account of allAccounts) {
                const parsed = account.account.data.parsed;
                const info = parsed.info;
                const tokenAmount = info.tokenAmount;

                // Skip zero balances
                if (tokenAmount.uiAmount === 0) continue;

                tokenCount++;
                console.log(`     ${tokenCount}. Mint: ${info.mint}`);
                console.log(`        Balance: ${tokenAmount.uiAmountString}`);
                console.log(`        Decimals: ${tokenAmount.decimals}`);
                console.log('');
            }

            if (tokenCount === 0) {
                console.log('     No tokens with balance found.\n');
            }
        }

        console.log('═══════════════════════════════════════════════════════\n');

    } catch (error) {
        console.error(`❌ Error: ${error.message}`);
        process.exit(1);
    }
}

// Main execution
getPortfolio();
