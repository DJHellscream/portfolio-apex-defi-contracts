/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstFactoryV4,
  BurstFactoryV4__factory,
} from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0xb83AD9bF9Ae8841ff1e0ec37cBf83D4C5d13a903"; // Test contract
  // const burstFactoryProxyAddress = "0xBc74A3C24d8aA980445ADc889577E29089c07CDD";

  const burstFactoryTyped = BurstFactoryV4__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV4;

  const burstFactory = await ethers.getContractFactory("BurstFactoryV4");
  console.log("Upgrading BurstFactory contract...");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactory
  );
  await burstFactoryUpgrade.waitForDeployment();
  await delay(5000);

  // Verify BurstFactory implementation contract
  const burstFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      burstFactoryProxyAddress
    );
  console.log("BurstFactory implementation address: ", burstFactoryImplAddress);
  await hre.run("verify:verify", {
    address: burstFactoryImplAddress,
    constructorArguments: [],
  });
  await delay(60000);

  console.log("Calling reinitialize() on BurstFactory contract...");
  await burstFactoryTyped.reinitialize();
  await delay(5000);
  console.log("BurstFactory contract reinitialized");

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
