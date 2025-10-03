/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstDistributorV2,
  BurstDistributorV2__factory,
  BurstFactoryV2,
  BurstFactoryV2__factory,
} from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0xb83AD9bF9Ae8841ff1e0ec37cBf83D4C5d13a903";

  const distributor = (await new BurstDistributorV2__factory(
    owner
  ).deploy()) as BurstDistributorV2;
  await distributor.waitForDeployment();
  await delay(60000);
  const distributorAddress = await distributor.getAddress();
  console.log(`Distributor deployed at: ${distributorAddress}`);
  // Verify BurstDistributor implementation contract
  await hre.run("verify:verify", {
    address: distributorAddress,
    constructorArguments: [],
  });
  await delay(5000);

  const burstFactory = await ethers.getContractFactory("BurstFactoryV2");
  console.log("Upgrading BurstFactory contract...");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactory
  );
  await burstFactoryUpgrade.waitForDeployment();
  await delay(60000);

  const burstFactoryTyped = BurstFactoryV2__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV2;

  console.log("Calling reinitialize() on BurstFactory contract...");
  await burstFactoryTyped.reinitialize(distributorAddress);
  await delay(3000);
  console.log("BurstFactory contract reinitialized");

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
  await delay(5000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
