/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstDistributorV2,
  BurstDistributorV2__factory,
  BurstFactory__factory,
  BurstFactoryV3,
  BurstFactoryV3__factory,
} from "../../../typechain-types";
import { calculateForAllLists } from "../helpers/curveHelper";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  // const burstFactoryProxyAddress = "0xb83AD9bF9Ae8841ff1e0ec37cBf83D4C5d13a903"; // Test contract
  const burstFactoryProxyAddress = "0xBc74A3C24d8aA980445ADc889577E29089c07CDD";

  const burstFactoryTyped = BurstFactoryV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV3;

  const burstFactory = await ethers.getContractFactory("BurstFactoryV3");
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
  await burstFactoryTyped.reinitialize([
    [
      500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
      500, 500, 500, 500, 500,
    ],
    [
      300, 325, 350, 375, 400, 425, 450, 475, 500, 530, 550, 580, 600, 630, 650,
      680, 700, 730, 750,
    ],
    [
      750, 730, 700, 680, 650, 630, 600, 580, 550, 530, 500, 475, 450, 425, 400,
      375, 350, 325, 300,
    ],
    [
      240, 290, 340, 390, 440, 490, 540, 590, 640, 680, 720, 680, 640, 590, 540,
      490, 440, 390, 340, 290, 240,
    ],
  ]);
  await delay(5000);
  console.log("BurstFactory contract reinitialized");

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
