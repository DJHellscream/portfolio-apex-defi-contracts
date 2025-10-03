/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstFactory__factory,
  BurstFactory,
  BurstFactoryV2,
  BurstFactoryV2__factory,
} from "../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const burstFactoryProxyAddress = "0x6591a0a8b69597dFC371e4EAE863c5b17aDd0cBb";
  const burstFactoryTyped = BurstFactoryV2__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV2;

  const tokens = [
    "0x4eb6d911b5bf5db48822857d568b6bf22d4c0c31",
    "0x4eb6d911b5bf5db48822857d568b6bf22d4c0c31",
  ];
  const allocations = [
    {
      dex: 0,
      isReward: true,
      allocation: 4000,
    },
    {
      dex: 1,
      isReward: false,
      allocation: 2000,
    },
    {
      dex: 2,
      isReward: false,
      allocation: 2000,
    },
    {
      dex: 3,
      isReward: false,
      allocation: 2000,
    },
  ];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    await burstFactoryTyped.setTokenDexAllocations(token, allocations);
  }

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
