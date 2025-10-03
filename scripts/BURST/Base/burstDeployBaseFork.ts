/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314,
  BurstToken,
  BIFKN314FactoryV2,
  BIFKN314__factory,
  BurstToken__factory,
  BIFKN314FactoryV2__factory,
  BurstFactoryBase__factory,
  BIFKN314Factory,
  BIFKN314Factory__factory,
  BurstFactoryBase,
} from "../../../typechain-types/index";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const bifkn314Factory_old = "0x4ccf7aa5736c5e8b6da5234d1014b5019f50cb56";
  console.log(`BIFKN314Factory old: ${bifkn314Factory_old}`);

  const apexBuyBackAndBurnWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX BuyBackAndBurn Wallet: ${apexBuyBackAndBurnWallet}`);

  const aeroRouter = "0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43";
  console.log(`Aerodrome Router: ${aeroRouter}`);

  const uniswapRouter = "0x4752ba5dbc23f44d87826276bf6fd6b1c372ad24";
  console.log(`Uniswap Router: ${uniswapRouter}`);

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

  await delay(2000); // This is a wait of 60 seconds

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  await delay(2000); // This is a wait of 60 seconds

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
  const BURSTFACTORY_BASE_CONTRACT = await hre.ethers.getContractFactory(
    "BurstFactoryBase"
  );
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_BASE_CONTRACT,
    [bifkn314FactoryV2ProxyAddress, aeroRouter, uniswapRouter],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await burstFactoryProxy.waitForDeployment();
  const burstFactoryProxyAddress = await burstFactoryProxy.getAddress();
  console.log(`BurstFactoryProxy deployed at: ${burstFactoryProxyAddress}`);
  await delay(5000);
  //==========================================================

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  const burstFactoryBaseTyped = BurstFactoryBase__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryBase;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(5000);
  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  const bifkn314FactoryTyped = BIFKN314Factory__factory.connect(
    bifkn314Factory_old,
    owner
  ) as BIFKN314Factory;

  const tokenLength: number = Number(
    await bifkn314FactoryTyped.allTokensLength()
  );
  const batchSize = 50;

  console.log(`Token length: ${tokenLength}`);
  // Iterate through tokens in batches of 50
  for (let i = 0; i < tokenLength; i += batchSize) {
    const end = Math.min(i + batchSize, tokenLength); // Calculate end correctly

    console.log(`Processing tokens from index ${i} to ${end - 1}`);

    // Initialize BIFKN314Factory for the current batch
    await bifkn314FactoryV2Typed.initializeFromPreviousFactory(
      bifkn314Factory_old,
      i,
      end - 1 // Use `end - 1` to avoid duplication of indexes
    );

    console.log(
      `BIFKN314Factory initialized from previous factory for tokens ${i} to ${
        end - 1
      }`
    );

    await delay(5000); // Optional delay between batches
  }

  // Set feeTo
  console.log(`BIFKN314Factory FeeTo set to: ${apexFeeWallet}`);
  await bifkn314FactoryV2Typed.setFeeTo(apexFeeWallet);
  await delay(5000);

  // Set feeTo
  console.log(`BurstFactory FeeTo set to: ${apexFeeWallet}`);
  await burstFactoryBaseTyped.setFeeTo(apexFeeWallet);

  await delay(5000);

  // Set launchFeeTo
  console.log(`BurstFactory LaunchFeeTo set to: ${apexBuyBackAndBurnWallet}`);
  await burstFactoryBaseTyped.setLaunchFeeTo(apexBuyBackAndBurnWallet);
  await delay(5000);

  // // Set liquidity allocations
  // const burstAllocation = 3400;
  // const sushiswap = 3300;
  // const uniswap = 3300;
  // await burstFactoryTyped.setLiquidityAllocations(
  //   burstAllocation,
  //   sushiswap,
  //   uniswap
  // );
  // console.log(
  //   `Liquidity allocations set: ${burstAllocation}, ${sushiswap}, ${uniswap}`
  // );
  // await delay(5000);

  const creatorRewards = hre.ethers.parseEther("0");
  console.log(
    `Creator rewards set to ${hre.ethers.formatEther(creatorRewards)}`
  );
  await burstFactoryBaseTyped.setCreatorRewards(creatorRewards);
  await delay(1000);

  const launchFee = hre.ethers.parseEther("0");
  console.log(`Launch fee set to ${hre.ethers.formatEther(launchFee)}`);
  await burstFactoryBaseTyped.setLaunchFee(launchFee);
  await delay(1000);

  const curve1 = {
    index: 1,
    basePriceInAvax: 8700, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve2 = {
    index: 2,
    basePriceInAvax: 8100, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve3 = {
    index: 3,
    basePriceInAvax: 10100, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve4 = {
    index: 4,
    basePriceInAvax: 8400, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  // const curve1 = {
  //   index: 1,
  //   basePriceInAvax: 1, // 1000 = 1 AVAX
  //   incrementFactor: 20, // 20 = 20%
  // };

  // const curve2 = {
  //   index: 2,
  //   basePriceInAvax: 1, // 1000 = 1 AVAX
  //   incrementFactor: 20, // 20 = 20%
  // };

  // const curve3 = {
  //   index: 3,
  //   basePriceInAvax: 1, // 1000 = 1 AVAX
  //   incrementFactor: 20, // 20 = 20%
  // };

  // const curve4 = {
  //   index: 4,
  //   basePriceInAvax: 1, // 1000 = 1 AVAX
  //   incrementFactor: 20, // 20 = 20%
  // };

  await burstFactoryBaseTyped.createCurve(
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
  await delay(5000);
  console.log(`Curve 1 created`);

  await burstFactoryBaseTyped.createCurve(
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
  await delay(5000);
  console.log(`Curve 2 created`);

  await burstFactoryBaseTyped.createCurve(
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
  await delay(5000);
  console.log(`Curve 3 created`);

  await burstFactoryBaseTyped.createCurve(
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
  await delay(5000);
  console.log(`Curve 4 created`);

  console.log("+++++++++++++++++++++++++++++++++++++");

  const curves = [1, 2, 3, 4]; // Curve indexes
  for (const curveIndex of curves) {
    const curve1Avax = await burstFactoryBaseTyped.curves(curveIndex);
    console.log(
      `Curve ${curveIndex}: ${hre.ethers.formatEther(curve1Avax.avaxAtLaunch)}`
    );
    console.log(
      `Curve Details ${curveIndex}: ${
        (await burstFactoryBaseTyped.getCurve(curveIndex)).binStepScaleFactor
      }`
    );
  }
  console.log("-----------------------------------");
  console.log("-----------------------------------");

  await bifkn314FactoryV2Typed.unpause();
  await delay(2000);
  console.log(`BIFKN314Factory unpaused`);
  await burstFactoryBaseTyped.unpause();
  await delay(2000);
  console.log(`BurstFactory unpaused`);

  await burstFactoryBaseTyped.burstToken(
    "FORK",
    "FORK",
    hre.ethers.parseEther("100000000"),
    "0",
    "",
    curve1.index
  );
  await delay(2000);
  console.log(`BurstToken deployed`);

  const lastTokenIndex =
    Number(await burstFactoryBaseTyped.allTokensLength()) - 1;
  await delay(2000);

  const tokenAddress = await burstFactoryBaseTyped.allTokens(lastTokenIndex);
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
      balanceOfCreator - hre.ethers.parseEther("30")
    )}`
  );
  await delay(2000);

  await burstFactoryBaseTyped.buy(tokenAddress, 0, {
    value: hre.ethers.parseEther("30"),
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
