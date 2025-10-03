/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const bifkn314FactoryProxyAddress =
    "0x10d11Eb1d5aB87E65518458F990311480b321061";

  const bifkn314Factory = await ethers.getContractFactory("BIFKN314FactoryV2");
  const bifkn314FactoryUpgrade = await hre.upgrades.upgradeProxy(
    bifkn314FactoryProxyAddress,
    bifkn314Factory
  );
  await bifkn314FactoryUpgrade.waitForDeployment();
  await delay(60000);

  // Verify BurstFactory implementation contract
  const bifkn314FactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      bifkn314FactoryProxyAddress
    );
  await hre.run("verify:verify", {
    address: bifkn314FactoryImplAddress,
    constructorArguments: [],
  });
  await delay(5000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
