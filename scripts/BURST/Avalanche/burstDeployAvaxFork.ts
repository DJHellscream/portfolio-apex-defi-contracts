/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314,
  BurstToken,
  BIFKNChefV2,
  BIFKN314FactoryV2,
  BurstFactory,
  BIFKN314__factory,
  BurstToken__factory,
  BIFKNChefV2__factory,
  BIFKN314FactoryV2__factory,
  BurstFactory__factory,
  BIFKN314Factory__factory,
  BIFKN314Factory,
} from "../../../typechain-types/index";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const bifkn314Factory_old = "0x3D193de151F8e4e3cE1C4CB2977F806663106A87";
  console.log(`BIFKN314Factory old: ${bifkn314Factory_old}`);

  const apexBuyBackAndBurnWallet = "0x305e00C6C4e7FfDe0c72ce7A95A22eb025f1feBE";
  console.log(`APEX BuyBackAndBurn Wallet: ${apexBuyBackAndBurnWallet}`);

  const apexAddress = "0x98B172A09102869adD73116FC92A0A60BFF4778F";
  console.log(`APEX deployed at: ${apexAddress}`);

  const bifknChefAddress = hre.ethers.ZeroAddress;
  console.log(`BIFKNChefV2 deployed at: ${bifknChefAddress}`);

  const traderJoeRouter = "0x60aE616a2155Ee3d9A68541Ba4544862310933d4";
  console.log(`TraderJoe Router: ${traderJoeRouter}`);

  const pharaohRouter = "0xAAA45c8F5ef92a000a121d102F4e89278a711Faa";
  console.log(`Pharaoh Router: ${pharaohRouter}`);

  const pangolinRouter = "0xE54Ca86531e17Ef3616d22Ca28b0D458b6C89106";
  console.log(`Pangolin Router: ${pangolinRouter}`);

  //================================================================
  // Deploy BurstToken
  console.log("==============================================");
  console.log("Deploying Contracts");
  console.log("==============================================");
  const burstToken = (await new BurstToken__factory(
    owner
  ).deploy()) as BurstToken;
  burstToken.waitForDeployment();
  const burstTokenAddress = await burstToken.getAddress();
  console.log(`BurstToken deployed at: ${burstTokenAddress}`);
  await delay(2000);

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  await delay(2000);

  // Deploy BIFKN314FactoryV2 (UUPS)
  const BIFKN314FACTORYV2_CONTRACT = await hre.ethers.getContractFactory(
    "BIFKN314FactoryV2"
  );
  const bifkn314FactoryV2Proxy = await hre.upgrades.deployProxy(
    BIFKN314FACTORYV2_CONTRACT,
    [bifkn314Address, burstTokenAddress],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await bifkn314FactoryV2Proxy.waitForDeployment();
  const bifkn314FactoryV2ProxyAddress =
    await bifkn314FactoryV2Proxy.getAddress();
  console.log(
    `BIFKN314FactoryV2Proxy deployed at: ${bifkn314FactoryV2ProxyAddress}`
  );
  await delay(2000);

  // Deploy BurstFactory (UUPS)
  const BURSTFACTORY_CONTRACT = await hre.ethers.getContractFactory(
    "BurstFactory"
  );
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_CONTRACT,
    [
      bifkn314FactoryV2ProxyAddress,
      bifknChefAddress,
      traderJoeRouter,
      pharaohRouter,
      pangolinRouter,
    ],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await burstFactoryProxy.waitForDeployment();
  const burstFactoryProxyAddress = await burstFactoryProxy.getAddress();
  console.log(`BurstFactoryProxy deployed at: ${burstFactoryProxyAddress}`);
  await delay(2000);

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  // const BIFKNChefV2Typed = BIFKNChefV2__factory.connect(
  //   bifknChefAddress,
  //   owner
  // ) as BIFKNChefV2;

  const burstFactoryTyped = BurstFactory__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactory;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );

  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );
  await delay(2000);

  // console.log(
  //   await BIFKNChefV2Typed.hasRole(
  //     await BIFKNChefV2Typed.MANAGER_ROLE(),
  //     "0x395fAD634D6Ada5E00f2424D9deB3f8602943510"
  //   )
  // );

  // await BIFKNChefV2Typed.grantRole(
  //   await BIFKNChefV2Typed.MANAGER_ROLE(),
  //   burstFactoryProxyAddress
  // );

  // console.log(
  //   `BIFKNCHEF MANAGER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  // );

  // const bifkn314FactoryTyped = BIFKN314Factory__factory.connect(
  //   bifkn314Factory_old,
  //   owner
  // ) as BIFKN314Factory;

  // const tokenLength: number = Number(
  //   await bifkn314FactoryTyped.allTokensLength()
  // );
  // const batchSize = 50;

  // console.log(`Token length: ${tokenLength}`);
  // // Iterate through tokens in batches of 50
  // for (let i = 0; i < tokenLength; i += batchSize) {
  //   const end = Math.min(i + batchSize, tokenLength); // Calculate end correctly

  //   console.log(`Processing tokens from index ${i} to ${end - 1}`);

  //   // Initialize BIFKN314Factory for the current batch
  //   await bifkn314FactoryV2Typed.initializeFromPreviousFactory(
  //     bifkn314Factory_old,
  //     i,
  //     end - 1 // Use `end - 1` to avoid duplication of indexes
  //   );

  //   console.log(
  //     `BIFKN314Factory initialized from previous factory for tokens ${i} to ${
  //       end - 1
  //     }`
  //   );
  // }

  // Set feeTo
  await bifkn314FactoryV2Typed.setFeeTo(apexFeeWallet);
  await delay(2000);
  console.log(`BIFKN314Factory FeeTo set to: ${apexFeeWallet}`);

  // Set feeTo
  await burstFactoryTyped.setFeeTo(apexFeeWallet);
  await delay(2000);
  console.log(`BurstFactory FeeTo set to: ${apexFeeWallet}`);

  // Set launchFeeTo
  await burstFactoryTyped.setLaunchFeeTo(apexBuyBackAndBurnWallet);
  await delay(2000);
  console.log(`BurstFactory LaunchFeeTo set to: ${apexBuyBackAndBurnWallet}`);

  // Set liquidity allocations
  const burstAllocation = 4000;
  const joeAllocation = 2000;
  const pharaohAllocation = 2000;
  const pangolinAllocation = 2000;
  await burstFactoryTyped.setLiquidityAllocations(
    burstAllocation,
    joeAllocation,
    pharaohAllocation,
    pangolinAllocation
  );
  await delay(2000);
  console.log(
    `Liquidity allocations set: ${burstAllocation}, ${joeAllocation}, ${pharaohAllocation}, ${pangolinAllocation}`
  );

  const creatorRewards = hre.ethers.parseEther("10");
  await burstFactoryTyped.setCreatorRewards(creatorRewards);
  await delay(2000);
  console.log(
    `Creator rewards set to ${hre.ethers.formatEther(creatorRewards)}`
  );

  const launchFee = hre.ethers.parseEther("5");
  await burstFactoryTyped.setLaunchFee(launchFee);
  await delay(2000);
  console.log(`Launch fee set to ${hre.ethers.formatEther(launchFee)}`);

  const curve1 = {
    index: 1,
    basePriceInAvax: 949, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve2 = {
    index: 2,
    basePriceInAvax: 892, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve3 = {
    index: 3,
    basePriceInAvax: 1095, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve4 = {
    index: 4,
    basePriceInAvax: 918, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  await burstFactoryTyped.createCurve(
    curve1.index,
    [
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
    ],
    curve1.basePriceInAvax,
    curve1.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 1 created`);

  await burstFactoryTyped.createCurve(
    curve2.index,
    [
      "300",
      "325",
      "350",
      "375",
      "400",
      "425",
      "450",
      "475",
      "500",
      "530",
      "550",
      "580",
      "600",
      "630",
      "650",
      "680",
      "700",
      "730",
      "750",
    ],
    curve2.basePriceInAvax,
    curve2.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 2 created`);

  await burstFactoryTyped.createCurve(
    curve3.index,
    [
      "750",
      "730",
      "700",
      "680",
      "650",
      "630",
      "600",
      "580",
      "550",
      "530",
      "500",
      "475",
      "450",
      "425",
      "400",
      "375",
      "350",
      "325",
      "300",
    ],
    curve3.basePriceInAvax,
    curve3.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 3 created`);

  await burstFactoryTyped.createCurve(
    curve4.index,
    [
      "240",
      "290",
      "340",
      "390",
      "440",
      "490",
      "540",
      "590",
      "640",
      "680",
      "720",
      "680",
      "640",
      "590",
      "540",
      "490",
      "440",
      "390",
      "340",
      "290",
      "240",
    ],
    curve4.basePriceInAvax,
    curve4.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 4 created`);

  await bifkn314FactoryV2Typed.unpause();
  await delay(2000);
  console.log(`BIFKN314Factory unpaused`);
  await burstFactoryTyped.unpause();
  await delay(2000);
  console.log(`BurstFactory unpaused`);

  await burstFactoryTyped.burstToken(
    "FORK",
    "FORK",
    hre.ethers.parseEther("100000000"),
    "0",
    "",
    curve1.index
  );
  await delay(2000);

  const lastTokenIndex =
    Number(await bifkn314FactoryV2Typed.allTokensLength()) - 1;
  await delay(2000);

  const tokenAddress = await burstFactoryTyped.allTokens(lastTokenIndex);
  console.log(`Token deployed at: ${tokenAddress}`);
  await delay(2000);

  const balanceOfLaunchFeeTo = await hre.ethers.provider.getBalance(
    apexBuyBackAndBurnWallet
  );
  console.log(
    `Launch fee balance: ${hre.ethers.formatEther(balanceOfLaunchFeeTo)}`
  );
  await delay(2000);

  const balanceOfCreator = await hre.ethers.provider.getBalance(owner);
  console.log(
    `Creator balance: ${hre.ethers.formatEther(
      balanceOfCreator - hre.ethers.parseEther("290")
    )}`
  );
  await delay(2000);

  await burstFactoryTyped.buy(tokenAddress, 0, {
    value: hre.ethers.parseEther("290"),
  });
  await delay(2000);

  const balanceOfLaunchFeeToAfterBuy = await hre.ethers.provider.getBalance(
    apexBuyBackAndBurnWallet
  );
  console.log(
    `Launch fee balance after buy: ${hre.ethers.formatEther(
      balanceOfLaunchFeeToAfterBuy
    )}`
  );
  await delay(2000);

  const balanceOfCreatorAfterBuy = await hre.ethers.provider.getBalance(owner);
  console.log(
    `Creator balance after buy: ${hre.ethers.formatEther(
      balanceOfCreatorAfterBuy
    )}`
  );
  await delay(2000);

  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
