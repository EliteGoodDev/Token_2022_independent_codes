import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { Program, AnchorProvider, Wallet } from "@coral-xyz/anchor";
import {
  getAssociatedTokenAddressSync,
  createTransferCheckedInstruction,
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

async function deposit(amount) {
  // Initialize connection
  const connection = new Connection(process.env.RPC_URL, {
    commitment: "confirmed",
    confirmTransactionInitialTimeout: 60000,
  });

  // Create user wallet from private key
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

  // Derive pool authority PDA
  const [poolAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool_auth"), tokenMint.toBuffer()],
    program.programId
  );

  // Get user's token account
  const userTokenAccount = getAssociatedTokenAddressSync(
    tokenMint,
    creatorKeypair.publicKey,
    false, // allowOwnerOffCurve
    TOKEN_2022_PROGRAM_ID
  );

  // Get pool's token account
  const poolTokenAccount = getAssociatedTokenAddressSync(
    tokenMint,
    poolAuthority,
    true, // allowOwnerOffCurve - true for PDA
    TOKEN_2022_PROGRAM_ID
  );

  console.log("User Token Account:", userTokenAccount.toString());
  console.log("Pool Token Account:", poolTokenAccount.toString());

  try {
    const decimals = 9; // Assuming 9 decimals, adjust if different

    // Create transfer instruction
    const transferIx = createTransferCheckedInstruction(
      userTokenAccount, // source
      tokenMint, // mint
      poolTokenAccount, // destination
      creatorKeypair.publicKey, // owner
      amount * 10 ** decimals,
      decimals,
      [], // no signer seeds needed
      TOKEN_2022_PROGRAM_ID
    );

    // Create transaction and add the instruction
    const tx = new Transaction().add(transferIx);

    // Get latest blockhash
    const latestBlockhash = await connection.getLatestBlockhash();
    tx.recentBlockhash = latestBlockhash.blockhash;
    tx.feePayer = creatorKeypair.publicKey;

    // Sign and send transaction
    const signature = await provider.sendAndConfirm(tx, [creatorKeypair]);

    console.log("Deposit successful!");
    console.log("Transaction signature:", signature);

    // Get and log new balances
    const userBalance = await connection.getTokenAccountBalance(
      userTokenAccount
    );
    const poolBalance = await connection.getTokenAccountBalance(
      poolTokenAccount
    );

    console.log("User token balance:", userBalance.value.uiAmount);
    console.log("Pool token balance:", poolBalance.value.uiAmount);
  } catch (error) {
    console.error("Error details:", {
      message: error.message,
      logs: error.logs,
      stack: error.stack,
    });
  }
}

// Run the deposit function
deposit(10000);
