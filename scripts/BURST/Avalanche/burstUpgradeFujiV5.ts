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

  const burstFactoryProxyAddress = "0x2356c411E48BFEfEd9cbD26d8D6BB43c37Dad6bD";
  const bifkn314FactoryV2ProxyAddress =
    "0xDc82335F80085458bf25c6cd186d32089CE3533B";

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
