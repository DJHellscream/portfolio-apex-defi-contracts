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

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0x6591a0a8b69597dFC371e4EAE863c5b17aDd0cBb";

  // const distributor = (await new BurstDistributorV2__factory(
  //   owner
  // ).deploy()) as BurstDistributorV2;
  // await distributor.waitForDeployment();
  // const distributorAddress = await distributor.getAddress();
  // console.log(`Distributor deployed at: ${distributorAddress}`);
  // // Verify BurstDistributor implementation contract
  // await hre.run("verify:verify", {
  //   address: distributorAddress,
  //   constructorArguments: [],
  // });
  // await delay(5000);

  const burstFactory = await ethers.getContractFactory("BurstFactoryV3Fuji");
  console.log("Upgrading BurstFactory contract...");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactory
  );
  await burstFactoryUpgrade.waitForDeployment();
  await delay(5000);

  const burstFactoryTyped = BurstFactoryV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV3;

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
