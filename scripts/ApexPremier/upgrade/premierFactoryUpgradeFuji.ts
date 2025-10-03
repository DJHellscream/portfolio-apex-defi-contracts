/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const premierFactoryProxyAddress =
    "0x4DB969a6F070F0Bf84F50437CFBe6487AcECF682";

  const premierFactory = await ethers.getContractFactory("ApexPremierFactory");
  const premierFactoryUpgrade = await hre.upgrades.upgradeProxy(
    premierFactoryProxyAddress,
    premierFactory
  );

  await premierFactoryUpgrade.waitForDeployment();
  await delay(5000);

  // Verify ApexPremier implementation contract
  const premierFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      premierFactoryProxyAddress
    );
  console.log(
    "ApexPremier implementation address: ",
    premierFactoryImplAddress
  );
  await hre.run("verify:verify", {
    address: premierFactoryImplAddress,
    constructorArguments: [],
  });

  await delay(5000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
