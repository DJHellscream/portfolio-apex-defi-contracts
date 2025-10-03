/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstFactoryBaseV2,
  BurstFactoryBaseV2__factory,
} from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0x1FE488479873Bc76e5D69F612f155714c20C0DCF";
  const distributorAddress = "0x1FCAA170c6B56df7DcE73E716cd1d6A3dD9789A1";

  const burstFactory = await ethers.getContractFactory("BurstFactoryBaseV2");
  console.log("Upgrading BurstFactory contract...");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactory
  );
  await burstFactoryUpgrade.waitForDeployment();
  await delay(60000);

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

  // const burstFactoryBaseV2Typed = BurstFactoryBaseV2__factory.connect(
  //   burstFactoryProxyAddress,
  //   owner
  // ) as BurstFactoryBaseV2;

  // const curveStyles = [
  //   [
  //     500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
  //     500, 500, 500, 500, 500,
  //   ],
  //   [
  //     300, 325, 350, 375, 400, 425, 450, 475, 500, 530, 550, 580, 600, 630, 650,
  //     680, 700, 730, 750,
  //   ],
  //   [
  //     750, 730, 700, 680, 650, 630, 600, 580, 550, 530, 500, 475, 450, 425, 400,
  //     375, 350, 325, 300,
  //   ],
  //   [
  //     240, 290, 340, 390, 440, 490, 540, 590, 640, 680, 720, 680, 640, 590, 540,
  //     490, 440, 390, 340, 290, 240,
  //   ],
  // ];

  // await burstFactoryBaseV2Typed.reinitialize(distributorAddress, curveStyles);
  // await delay(5000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
