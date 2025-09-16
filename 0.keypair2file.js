import bs58 from "bs58";
import dotenv from "dotenv";
import fs from "fs";
import { Keypair } from "@solana/web3.js";
dotenv.config();

// Get private key from environment variables
const privateKeyString = process.env.CREATOR_PRIVATE_KEY;
if (!privateKeyString) {
  console.error("Error: CREATOR_PRIVATE_KEY not found in .env file");
  process.exit(1);
}

// Decode the private key from base58
const secretKey = bs58.decode(privateKeyString);

// Convert Uint8Array to regular array and save directly
fs.writeFileSync("keypair.json", JSON.stringify(Array.from(secretKey)));
