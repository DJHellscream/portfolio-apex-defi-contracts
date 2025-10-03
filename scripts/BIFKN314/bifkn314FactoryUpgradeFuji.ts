/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
} from "../../typechain-types";
import { apexFactoryAddress } from "../apexFujiConstants";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const bifkn314Factory = await ethers.getContractFactory("BIFKN314FactoryV2");
  const bifkn314FactoryUpgrade = await hre.upgrades.upgradeProxy(
    apexFactoryAddress,
    bifkn314Factory
  );
  await bifkn314FactoryUpgrade.waitForDeployment();
  await delay(2000);

  // Verify implementation contract
  const bifkn314FactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(apexFactoryAddress);
  await hre.run("verify:verify", {
    address: bifkn314FactoryImplAddress,
    constructorArguments: [],
    force: true,
  });
  await delay(10000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
