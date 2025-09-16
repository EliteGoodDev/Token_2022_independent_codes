import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from "@solana/web3.js";
import { Program, AnchorProvider, Wallet } from "@coral-xyz/anchor";
import {
  getAssociatedTokenAddressSync,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import bs58 from "bs58";
import dotenv from "dotenv";
import { idl } from "./universe.js";

dotenv.config();

// Environment variable checks
if (!process.env.RPC_URL) {
  console.error("RPC_URL not found in environment variables");
  process.exit(1);
}

if (!process.env.CREATOR_PRIVATE_KEY) {
  console.error("CREATOR_PRIVATE_KEY not found in environment variables");
  process.exit(1);
}

if (!process.env.TOKEN_MINT_ADDRESS) {
  console.error("TOKEN_MINT_ADDRESS not found in environment variables");
  process.exit(1);
}

async function initializePool() {
  // Initialize connection
  const connection = new Connection(process.env.RPC_URL, {
    commitment: "confirmed",
    confirmTransactionInitialTimeout: 60000,
  });

  // Create payer wallet from private key
  const creatorKeypair = Keypair.fromSecretKey(
    bs58.decode(process.env.CREATOR_PRIVATE_KEY)
  );
  console.log("Creator public key:", creatorKeypair.publicKey.toString());

  // Create provider
  const provider = new AnchorProvider(connection, new Wallet(creatorKeypair), {
    commitment: "confirmed",
  });

  // Initialize program
  const program = new Program(idl, provider);

  // Get token mint
  const tokenMint = new PublicKey(process.env.TOKEN_MINT_ADDRESS);

  // Derive PDAs
  const [poolAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool_auth"), tokenMint.toBuffer()],
    program.programId
  );

  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool_state"), tokenMint.toBuffer()],
    program.programId
  );

  // Get the associated token account for the pool authority using Token-2022
  const poolTokenAccount = getAssociatedTokenAddressSync(
    tokenMint, // The token mint
    poolAuthority, // The pool authority PDA
    true, // allowOwnerOffCurve - must be true for PDAs
    TOKEN_2022_PROGRAM_ID // Use Token-2022 program ID
  );

  try {
    // Call initialize_pool instruction
    const tx = await program.methods
      .initializePool()
      .accounts({
        payer: creatorKeypair.publicKey,
        tokenMint: tokenMint,
        poolAuthority: poolAuthority,
        poolTokenAccount: poolTokenAccount,
        poolState: poolState,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([creatorKeypair])
      .rpc();

    console.log("Pool initialized successfully!");
    console.log("Transaction signature:", tx);
    console.log("Pool Authority PDA:", poolAuthority.toString());
    console.log("Pool State PDA:", poolState.toString());
    console.log("Pool Token Account:", poolTokenAccount.toString());
  } catch (error) {
    console.error("Error details:", {
      message: error.message,
      logs: error.logs,
      stack: error.stack,
    });
  }
}

// Run the initialize pool function
initializePool();
