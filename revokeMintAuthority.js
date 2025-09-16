import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  getMint,
  createSetAuthorityInstruction,
  AuthorityType,
} from "@solana/spl-token";
import base58 from "bs58";
import dotenv from "dotenv";
dotenv.config();

async function revokeTokenMintAuthority() {
  try {
    // Load wallet from private key in .env
    if (!process.env.CREATOR_PRIVATE_KEY) {
      throw new Error("CREATOR_PRIVATE_KEY is not defined in .env file");
    }
    const payer = Keypair.fromSecretKey(
      base58.decode(process.env.CREATOR_PRIVATE_KEY)
    );

    // Initialize connection to Solana mainnet
    const connection = new Connection(
      process.env.RPC_URL || "https://api.mainnet-beta.solana.com",
      "confirmed"
    );

    // Replace this with your token's mint address
    if (!process.env.TOKEN_MINT_ADDRESS) {
      throw new Error("TOKEN_MINT_ADDRESS is not defined in .env file");
    }
    const mintAddress = new PublicKey(process.env.TOKEN_MINT_ADDRESS);

    console.log("Revoking minting authority...");
    
    // Get the mint info to verify mint authority
    const mintInfo = await getMint(connection, mintAddress, undefined, TOKEN_2022_PROGRAM_ID);
    if (!mintInfo.mintAuthority) {
      console.log("Mint authority is already revoked!");
      return;
    }

    // Create the instruction to revoke mint authority
    const revokeInstruction = createSetAuthorityInstruction(
      mintAddress,
      payer.publicKey,
      AuthorityType.MintTokens,
      null,
      [],
      TOKEN_2022_PROGRAM_ID
    );

    // Send the transaction
    const signature = await connection.sendTransaction(
      new Transaction().add(revokeInstruction),
      [payer]
    );

    console.log("Minting authority revoked successfully!");
    console.log("Transaction signature:", signature);

  } catch (error) {
    console.error("Error revoking minting authority:", error);
    throw error;
  }
}

revokeTokenMintAuthority().catch((error) => {
  console.error(error);
  process.exit(1);
}); 