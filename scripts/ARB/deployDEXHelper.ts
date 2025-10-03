import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { DEXHelper, DEXHelper__factory } from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  // Deploy BIFKN314
  const DEXHelper = (await new DEXHelper__factory(owner).deploy()) as DEXHelper;
  DEXHelper.waitForDeployment();
  const DEXHelperAddress = await DEXHelper.getAddress();
  console.log(`DEXHelper deployed at: ${DEXHelperAddress}`);
  await delay(5000);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
