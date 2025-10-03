/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { BurstFactory__factory, BurstFactory } from "../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0xD49d18FE6Cfa45396e2d4c27B216cCEe6dbfb6e7";
  const bifkn314factoryProxyAddress =
    "0x0d8db5209ac4994B8CB78B5d777eA854d7E18A15";

  const bifkn314FactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      bifkn314factoryProxyAddress
    );
  console.log(
    "BIFKN314Factory implementation address: ",
    bifkn314FactoryImplAddress
  );

  // Verify BurstFactory implementation contract
  const burstFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      burstFactoryProxyAddress
    );
  console.log("BurstFactory implementation address: ", burstFactoryImplAddress);
  const burstFactoryTyped = BurstFactory__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactory;
  const bifkn314FactoryTyped = BurstFactory__factory.connect(
    bifkn314factoryProxyAddress,
    owner
  ) as BurstFactory;

  // await bifkn314FactoryTyped.unpause();
  // await burstFactoryTyped.unpause();

  //   const hasRole = await burstFactoryTyped.hasRole(
  //     await burstFactoryTyped.MANAGER_ROLE(),
  //     "0x395fad634d6ada5e00f2424d9deb3f8602943510"
  //   );
  //   console.log("Has role: ", hasRole);

  //   await burstFactoryTyped.grantRole(
  //     await burstFactoryTyped.MANAGER_ROLE(),
  //     "0x395fad634d6ada5e00f2424d9deb3f8602943510"
  //   );
  //   await delay(5000);

  // await burstFactoryTyped.upgradeToAndCall(
  //   "0x03D9bb3d75B88c076d115Df0366e7656CD91dD3d",
  //   "0x",
  //   {}
  // );

  // await burstFactoryTyped.updatePharaohRouter(
  //   "0xaaa45c8f5ef92a000a121d102f4e89278a711faa"
  // );
  try {
    await burstFactoryTyped.buy(
      "0xE0Cae0535c2281688F0D15d5f0f924Fb9e75fA26",
      0,
      {
        value: hre.ethers.parseEther("0.15"),
      }
    );
  } catch (error) {
    console.error(error);
  }
  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
