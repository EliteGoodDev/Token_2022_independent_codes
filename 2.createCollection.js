import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  Transaction,
} from "@solana/web3.js";
import { Program, AnchorProvider, Wallet } from "@coral-xyz/anchor";
import {
  TOKEN_PROGRAM_ID,
  createInitializeMintInstruction,
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
  MINT_SIZE,
} from "@solana/spl-token";
import bs58 from "bs58";
import dotenv from "dotenv";
import { idl } from "./universe.js";

dotenv.config();

const METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

// Add this after dotenv.config()
if (!process.env.CREATOR_PRIVATE_KEY) {
  console.error("CREATOR_PRIVATE_KEY not found in environment variables");
  process.exit(1);
}

async function createCollection() {
  // Initialize connection to devnet (or mainnet-beta as needed)
  const connection = new Connection(
    process.env.RPC_URL || "https://api.devnet.solana.com",
    "confirmed"
  );

  // Create wallet from private key
  const creatorKeypair = Keypair.fromSecretKey(
    bs58.decode(process.env.CREATOR_PRIVATE_KEY)
  );
  console.log("Creator public key:", creatorKeypair.publicKey.toString());

  // Create provider
  const provider = new AnchorProvider(connection, new Wallet(creatorKeypair), {
    commitment: "confirmed",
  });

  const program = new Program(idl, provider);

  // Generate a new keypair for the collection mint
  const mintKeypair = Keypair.generate();
  console.log("Collection mint:", mintKeypair.publicKey.toString());

  // Derive PDA for collection authority
  const [collectionAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from("auth")],
    program.programId
  );
  console.log("Collection authority:", collectionAuthority.toString());

  // Get associated token account
  const associatedTokenAccount = await getAssociatedTokenAddress(
    mintKeypair.publicKey,
    collectionAuthority,
    true // allowOwnerOffCurve since it's a PDA
  );

  // Get minimum lamports for rent exemption
  const lamports = await provider.connection.getMinimumBalanceForRentExemption(
    MINT_SIZE
  );

  // Create mint transaction
  const mintTx = new Transaction().add(
    SystemProgram.createAccount({
      fromPubkey: creatorKeypair.publicKey,
      newAccountPubkey: mintKeypair.publicKey,
      space: MINT_SIZE,
      programId: TOKEN_PROGRAM_ID,
      lamports,
    }),
    createInitializeMintInstruction(
      mintKeypair.publicKey,
      0,
      collectionAuthority,
      collectionAuthority
    ),
    createAssociatedTokenAccountInstruction(
      creatorKeypair.publicKey,
      associatedTokenAccount,
      collectionAuthority,
      mintKeypair.publicKey
    )
  );

  // Send and confirm mint transaction
  const mintSignature = await provider.connection.sendTransaction(mintTx, [
    creatorKeypair,
    mintKeypair,
  ]);
  await provider.connection.confirmTransaction(mintSignature);
  console.log("Mint initialized");

  // Derive PDA for metadata account
  const [metadataAccount] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      METADATA_PROGRAM_ID.toBuffer(),
      mintKeypair.publicKey.toBuffer(),
    ],
    METADATA_PROGRAM_ID
  );

  // Derive PDA for master edition account
  const [masterEditionAccount] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      METADATA_PROGRAM_ID.toBuffer(),
      mintKeypair.publicKey.toBuffer(),
      Buffer.from("edition"),
    ],
    METADATA_PROGRAM_ID
  );

  try {
    // Create collection
    const tx = await program.methods
      .createCollection(
        "UNIVERSE GENESIS", // name
        "UNIV_NFT", // symbol
        "https://ipfs.io/ipfs/bafkreibgi6r54cmvwaswctspz26fevd3pkp2xax7wd5jtfjae4famy5wiu", // uri
        creatorKeypair.publicKey // creator
      )
      .accounts({
        collectionAuthority: collectionAuthority,
        mint: mintKeypair.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        metadata: metadataAccount,
        tokenAccount: associatedTokenAccount,
        tokenMetadataProgram: METADATA_PROGRAM_ID,
        payer: creatorKeypair.publicKey,
        masterEditionAccount: masterEditionAccount,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
        creator: creatorKeypair.publicKey,
      })
      .signers([creatorKeypair])
      .rpc();

    console.log("Collection created. Transaction signature:", tx);
    console.log("Collection Mint address:", mintKeypair.publicKey.toString());
    console.log("Collection Metadata address:", metadataAccount.toString());
    console.log(
      "Collection Master Edition address:",
      masterEditionAccount.toString()
    );
  } catch (error) {
    console.error("Error details:", {
      message: error.message,
      logs: error.logs,
      stack: error.stack,
    });
  }
}

// Run the create collection function
createCollection();
