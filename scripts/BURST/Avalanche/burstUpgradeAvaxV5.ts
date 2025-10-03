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
  BurstFactoryV5__factory,
  BurstToken,
  BurstToken__factory,
} from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  // const burstFactoryProxyAddress = "0xb83AD9bF9Ae8841ff1e0ec37cBf83D4C5d13a903"; // Test contract
  // const bifkn314FactoryV2ProxyAddress =
  //   "0x759A06a75Fc8c55876d8fB44eD7959e1aFC7A8e5";
  const burstFactoryProxyAddress = "0xBc74A3C24d8aA980445ADc889577E29089c07CDD";
  const bifkn314FactoryV2ProxyAddress =
    "0x754A0c42C35562eE7a41eb824d14bc1259820f01";

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  await delay(5000);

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
  await delay(5000);

  // Verify BurstToken
  await hre.run("verify:verify", {
    address: burstTokenAddress,
    constructorArguments: [],
  });
  await delay(5000);

  const burstFactory = await ethers.getContractFactory("BurstFactoryV5");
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
  await delay(5000);

  const burstFactoryTyped = BurstFactoryV5__factory.connect(
    burstFactoryProxyAddress,
    owner
  );

  console.log("Reinitializing BurstFactory...");
  await burstFactoryTyped.reinitialize();
  await delay(5000);

  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  // Update BurstFactory address in BIFKN314FactoryV2
  console.log("Updating token addresses in BIFKN314FactoryV2...");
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
