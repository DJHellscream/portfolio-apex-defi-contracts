/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314FactoryV2,
  BurstFactoryBase,
  BurstFactoryBase__factory,
  BIFKN314FactoryV2__factory,
} from "../../../typechain-types/index";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const bifkn314FactoryV2ProxyAddress =
    "0x10d11Eb1d5aB87E65518458F990311480b321061";
  console.log(
    `bifkn314FactoryV2ProxyAddress: ${bifkn314FactoryV2ProxyAddress}`
  );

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
  // const burstToken = (await new BurstToken__factory(
  //   owner
  // ).deploy()) as BurstToken;
  // burstToken.waitForDeployment();
  // const burstTokenAddress = await burstToken.getAddress();
  // console.log(`BurstToken deployed at: ${burstTokenAddress}`);

  // await delay(60000); // This is a wait of 60 seconds

  // // Verify BurstToken
  // await hre.run("verify:verify", {
  //   address: burstTokenAddress,
  //   constructorArguments: [],
  // });
  // await delay(5000);

  // // Deploy BIFKN314
  // const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  // bifkn314.waitForDeployment();
  // const bifkn314Address = await bifkn314.getAddress();
  // console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  // await delay(60000); // This is a wait of 60 seconds

  // // Verify BIFKN314
  // await hre.run("verify:verify", {
  //   address: bifkn314Address,
  //   constructorArguments: [],
  // });

  // // Deploy BIFKN314FactoryV2 (UUPS)
  // const BIFKN314FACTORYV2_CONTRACT = await hre.ethers.getContractFactory(
  //   "BIFKN314FactoryV2"
  // );
  // const bifkn314FactoryV2Proxy = await hre.upgrades.deployProxy(
  //   BIFKN314FACTORYV2_CONTRACT,
  //   [bifkn314Address, burstTokenAddress],
  //   {
  //     kind: "uups",
  //     initializer: "initialize",
  //   }
  // );
  // await bifkn314FactoryV2Proxy.waitForDeployment();
  // const bifkn314FactoryV2ProxyAddress =
  //   await bifkn314FactoryV2Proxy.getAddress();
  // console.log(
  //   `BIFKN314FactoryV2Proxy deployed at: ${bifkn314FactoryV2ProxyAddress}`
  // );
  // await delay(60000); // This is a wait of 60 seconds

  // // Verify BIFKN314FactoryV2 implementation contract
  // const bifkn314FactoryV2ImplAddress =
  //   await hre.upgrades.erc1967.getImplementationAddress(
  //     bifkn314FactoryV2ProxyAddress
  //   );
  // await hre.run("verify:verify", {
  //   address: bifkn314FactoryV2ImplAddress,
  //   constructorArguments: [],
  // });

  // Deploy BurstFactory (UUPS)
  const BURST_FACTORY_BASE_CONTRACT = await hre.ethers.getContractFactory(
    "BurstFactoryBase"
  );
  const burstFactoryBaseProxy = await hre.upgrades.deployProxy(
    BURST_FACTORY_BASE_CONTRACT,
    [bifkn314FactoryV2ProxyAddress, aeroRouter, uniswapRouter],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await burstFactoryBaseProxy.waitForDeployment();
  const burstFactoryBaseProxyAddress = await burstFactoryBaseProxy.getAddress();
  console.log(`BurstFactoryProxy deployed at: ${burstFactoryBaseProxyAddress}`);
  await delay(60000); // This is a wait of 60 seconds

  // Verify BurstFactory implementation contract
  const burstFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      burstFactoryBaseProxyAddress
    );
  await hre.run("verify:verify", {
    address: burstFactoryImplAddress,
    constructorArguments: [],
  });
  await delay(5000);
  //==========================================================

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  const burstFactoryBaseTyped = BurstFactoryBase__factory.connect(
    burstFactoryBaseProxyAddress,
    owner
  ) as BurstFactoryBase;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryBaseProxyAddress
  );
  await delay(5000);
  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactoryBase: ${burstFactoryBaseProxyAddress}`
  );

  // Set feeTo
  console.log(`BurstFactory FeeTo set to: ${apexFeeWallet}`);
  await burstFactoryBaseTyped.setFeeTo(apexFeeWallet);

  await delay(5000);

  // Set launchFeeTo
  console.log(`BurstFactory LaunchFeeTo set to: ${apexBuyBackAndBurnWallet}`);
  await burstFactoryBaseTyped.setLaunchFeeTo(apexBuyBackAndBurnWallet);
  await delay(5000);

  // // Set liquidity allocations
  // const burstAllocation = 4000;
  // const sushiswap = 2000;
  // const uniswap = 2000;
  // const pangolinAllocation = 0;
  // await burstFactoryTyped.setLiquidityAllocations(
  //   burstAllocation,
  //   sushiswap,
  //   uniswap,
  //   pangolinAllocation
  // );
  // console.log(
  //   `Liquidity allocations set: ${burstAllocation}, ${sushiswap}, ${uniswap}, ${pangolinAllocation}`
  // );
  // await delay(5000);

  const creatorRewards = hre.ethers.parseEther("0.5");
  console.log(
    `Creator rewards set to ${hre.ethers.formatEther(creatorRewards)}`
  );
  await burstFactoryBaseTyped.setCreatorRewards(creatorRewards);
  await delay(1000);

  const launchFee = hre.ethers.parseEther("0.25");
  console.log(`Launch fee set to ${hre.ethers.formatEther(launchFee)}`);
  await burstFactoryBaseTyped.setLaunchFee(launchFee);
  await delay(1000);

  const curve1 = {
    index: 1,
    basePriceInAvax: 1550, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve2 = {
    index: 2,
    basePriceInAvax: 1450, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve3 = {
    index: 3,
    basePriceInAvax: 1800, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve4 = {
    index: 4,
    basePriceInAvax: 1500, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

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

  await burstFactoryBaseTyped.unpause();
  await delay(2000);
  console.log(`BurstFactory unpaused`);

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

  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
