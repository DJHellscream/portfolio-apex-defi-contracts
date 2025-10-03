/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BurstFactoryBaseV3,
  BurstFactoryBaseV3__factory,
  BurstToken,
  BurstToken__factory,
} from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0x1FE488479873Bc76e5D69F612f155714c20C0DCF";
  const bifkn314FactoryV2ProxyAddress =
    "0x10d11Eb1d5aB87E65518458F990311480b321061";

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  await delay(60000);

  // Verify BIFKN314
  await hre.run("verify:verify", {
    address: bifkn314Address,
    constructorArguments: [],
  });
  await delay(5000);

  const burstToken = (await new BurstToken__factory(
    owner
  ).deploy()) as BurstToken;
  burstToken.waitForDeployment();
  const burstTokenAddress = await burstToken.getAddress();
  console.log(`BurstToken deployed at: ${burstTokenAddress}`);
  await delay(60000);

  // Verify BurstToken
  await hre.run("verify:verify", {
    address: burstTokenAddress,
    constructorArguments: [],
  });
  await delay(5000);

  const burstFactory = await ethers.getContractFactory("BurstFactoryBaseV3");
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

  console.log("Reinitializing BurstFactory...");
  const burstFactoryTyped = BurstFactoryBaseV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryBaseV3;

  await burstFactoryTyped.reinitialize();
  await delay(5000);

  console.log("Updating token addresses in BIFKN314FactoryV2...");
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  // Update burstTokenAddress in BIFKN314FactoryV2
  await bifkn314FactoryV2Typed.updateImplementation(bifkn314Address);
  await delay(5000);
  await bifkn314FactoryV2Typed.updateBurstTokenImplementation(
    burstTokenAddress
  );

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
