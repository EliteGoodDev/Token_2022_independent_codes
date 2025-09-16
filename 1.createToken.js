import {
  sendAndConfirmTransaction,
  Connection,
  Keypair,
  SystemProgram,
  Transaction,
  PublicKey as Web3PublicKey,
} from "@solana/web3.js";

import {
  ExtensionType,
  createInitializeMintInstruction,
  mintTo,
  getMintLen,
  TOKEN_2022_PROGRAM_ID,
  createInitializeTransferFeeConfigInstruction,
  createAssociatedTokenAccountIdempotent,
} from "@solana/spl-token";

import {
  createV1,
  TokenStandard,
} from "@metaplex-foundation/mpl-token-metadata";

import {
  createSignerFromKeypair,
  none,
  percentAmount,
  publicKey,
  signerIdentity,
} from "@metaplex-foundation/umi";

import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import {
  fromWeb3JsKeypair,
  fromWeb3JsPublicKey,
} from "@metaplex-foundation/umi-web3js-adapters";

import base58 from "bs58";
import dotenv from "dotenv";
dotenv.config();

// Initialize connection to Solana
const connection = new Connection(
  process.env.RPC_URL || "https://api.devnet.solana.com",
  "confirmed"
);

// Token 2022 Program ID for Metaplex
const SPL_TOKEN_2022_PROGRAM_ID = publicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);

// Helper function to sleep for a specified number of milliseconds
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createTokenWithFee() {
  try {
    // Load wallet from private key in .env
    if (!process.env.CREATOR_PRIVATE_KEY) {
      throw new Error("CREATOR_PRIVATE_KEY is not defined in .env file");
    }
    const payer = Keypair.fromSecretKey(
      base58.decode(process.env.CREATOR_PRIVATE_KEY)
    );
    const mintAuthority = payer;
    const mintOwner = payer.publicKey;
    const mintKeypair = Keypair.generate();
    const mint = mintKeypair.publicKey;

    // Configure fee settings
    const decimals = 9;
    const feeBasisPoints = 400; // 4% fee (400 = 4%)
    const maxFee = BigInt(1_000_000 * Math.pow(10, decimals)); // Maximum fee: 1M tokens

    // Configure initial supply
    const initialSupply = BigInt(1_000_000_000 * Math.pow(10, decimals)); // 1B tokens

    // Step 1: Create Token with Fee Config
    console.log("Creating token with fee configuration...");
    const mintLen = getMintLen([ExtensionType.TransferFeeConfig]);
    const mintLamports = await connection.getMinimumBalanceForRentExemption(
      mintLen
    );

    const createTokenTx = new Transaction().add(
      SystemProgram.createAccount({
        fromPubkey: payer.publicKey,
        newAccountPubkey: mint,
        space: mintLen,
        lamports: mintLamports,
        programId: TOKEN_2022_PROGRAM_ID,
      }),
      createInitializeTransferFeeConfigInstruction(
        mint,
        mintOwner, // fee config authority
        mintOwner, // withdraw authority
        feeBasisPoints,
        maxFee,
        TOKEN_2022_PROGRAM_ID
      ),
      createInitializeMintInstruction(
        mint,
        decimals,
        mintAuthority.publicKey,
        null,
        TOKEN_2022_PROGRAM_ID
      )
    );

    const tokenTx = await sendAndConfirmTransaction(connection, createTokenTx, [
      payer,
      mintKeypair,
    ]);
    console.log("Mint address:", mint.toString());

    // Step 2: Create Token Account and Mint Initial Supply
    console.log("\nMinting initial supply...");
    const sourceAccount = await createAssociatedTokenAccountIdempotent(
      connection,
      payer,
      mint,
      payer.publicKey,
      {},
      TOKEN_2022_PROGRAM_ID
    );

    const mintTx = await mintTo(
      connection,
      payer,
      mint,
      sourceAccount,
      mintAuthority,
      initialSupply,
      [],
      undefined,
      TOKEN_2022_PROGRAM_ID
    );

    return {
      mint: mint.toString(),
      sourceAccount: sourceAccount.toString(),
      tokenTx,
      mintTx,
      payer,
    };
  } catch (error) {
    console.error("Error creating token:", error);
    throw error;
  }
}

async function createMetadata(mintAddress, payer) {
  try {
    console.log("Creating token metadata...");

    if (
      !process.env.TOKEN_NAME ||
      !process.env.TOKEN_SYMBOL ||
      !process.env.TOKEN_URI
    ) {
      throw new Error("Required environment variables are missing");
    }

    const mintPublicKey = new Web3PublicKey(mintAddress);

    // Initialize UMI
    const umi = createUmi(
      process.env.RPC_URL || "https://api.devnet.solana.com"
    );
    const signer = createSignerFromKeypair(umi, fromWeb3JsKeypair(payer));
    umi.use(signerIdentity(signer, true));

    // Prepare metadata
    const onChainData = {
      name: process.env.TOKEN_NAME,
      symbol: process.env.TOKEN_SYMBOL,
      uri: process.env.TOKEN_URI,
      sellerFeeBasisPoints: percentAmount(0, 2),
      creators: none(),
      collection: none(),
      uses: none(),
    };

    // Create metadata
    const txid = await createV1(umi, {
      mint: fromWeb3JsPublicKey(mintPublicKey),
      splTokenProgram: SPL_TOKEN_2022_PROGRAM_ID,
      ...onChainData,
      isMutable: true,
      discriminator: 0,
      tokenStandard: TokenStandard.Fungible,
      collectionDetails: none(),
      ruleSet: none(),
      createV1Discriminator: 0,
      primarySaleHappened: true,
      decimals: none(),
      printSupply: none(),
    }).sendAndConfirm(umi);

    console.log("Metadata created successfully!");
    console.log("Transaction signature:", base58.encode(txid.signature));

    return {
      metadataTx: base58.encode(txid.signature),
    };
  } catch (error) {
    console.error("Error creating metadata:", error);
    throw error;
  }
}

async function main() {
  try {
    // Step 1: Create token with transfer fees
    console.log("Step 1: Creating token with transfer fees...");
    const { mint, sourceAccount, payer } = await createTokenWithFee();

    await sleep(10000);
    // Step 2: Create metadata for the token
    console.log("\nStep 2: Creating metadata for the token...");
    await createMetadata(mint, payer);

    console.log("\nToken creation and metadata setup completed!");
    console.log("Mint address:", mint);
    console.log("Source account:", sourceAccount);
  } catch (error) {
    console.error("Program failed:", error);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
