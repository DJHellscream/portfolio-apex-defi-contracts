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
  BurstDistributorV2__factory,
  BurstDistributorV2,
  BurstFactoryUni__factory,
  BurstFactoryUni,
} from "../../../typechain-types/index";
import { calculateForAllLists } from "../helpers/curveHelper";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const apexBuyBackAndBurnWallet = "0xab01aBd446C76774d370e3e4Cac1735eFede7297";
  console.log(`APEX BuyBackAndBurn Wallet: ${apexBuyBackAndBurnWallet}`);

  const uniswapRouter = "0x920b806E40A00E02E7D2b94fFc89860fDaEd3640";
  console.log(`TraderJoe Router: ${uniswapRouter}`);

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

  // Deploy DistributorV2
  const distributor = (await new BurstDistributorV2__factory(
    owner
  ).deploy()) as BurstDistributorV2;
  distributor.waitForDeployment();
  const distributorAddress = await distributor.getAddress();
  console.log(`Distributor deployed at: ${distributorAddress}`);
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
    "BurstFactoryUni"
  );
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_CONTRACT,
    [bifkn314FactoryV2ProxyAddress, distributorAddress, uniswapRouter],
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

  const burstFactoryUniTyped = BurstFactoryUni__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryUni;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );

  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );
  await delay(2000);

  // Set feeTo
  await bifkn314FactoryV2Typed.setFeeTo(apexFeeWallet);
  await delay(2000);
  console.log(`BIFKN314Factory FeeTo set to: ${apexFeeWallet}`);

  const curveStyles = [
    [
      500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
      500, 500, 500, 500, 500,
    ],
    [
      300, 325, 350, 375, 400, 425, 450, 475, 500, 530, 550, 580, 600, 630, 650,
      680, 700, 730, 750,
    ],
    [
      750, 730, 700, 680, 650, 630, 600, 580, 550, 530, 500, 475, 450, 425, 400,
      375, 350, 325, 300,
    ],
    [
      240, 290, 340, 390, 440, 490, 540, 590, 640, 680, 720, 680, 640, 590, 540,
      490, 440, 390, 340, 290, 240,
    ],
  ];

  await burstFactoryUniTyped.addCurveStyle(1, curveStyles[0]);
  await delay(2000);
  console.log(`Curve style 1 added`);
  await burstFactoryUniTyped.addCurveStyle(2, curveStyles[1]);
  await delay(2000);
  console.log(`Curve style 2 added`);
  await burstFactoryUniTyped.addCurveStyle(3, curveStyles[2]);
  await delay(2000);
  console.log(`Curve style 3 added`);
  await burstFactoryUniTyped.addCurveStyle(4, curveStyles[3]);
  await delay(2000);
  console.log(`Curve style 4 added`);

  // Set feeTo
  await burstFactoryUniTyped.setFeeTos(apexFeeWallet, apexBuyBackAndBurnWallet);
  await delay(2000);
  console.log(
    `BurstFactory FeeTos set to: ${apexFeeWallet} and ${apexBuyBackAndBurnWallet}`
  );

  const targetAmounts = [
    0.11, 2, 3, 4,
    // 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 35, 40, 45, 50,
    // 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
  ];

  let results = [];
  for (const amount of targetAmounts) {
    const curveCalculationResult = calculateForAllLists(amount, 1);
    console.log("Calculation results for target amount: ", amount);
    console.log(curveCalculationResult);
    console.log("==========================================================");
    results.push(curveCalculationResult);
  }

  let newIndex = 1;
  for (const result of results) {
    for (const curve of result) {
      console.log(
        `New Curve Index: ${newIndex} Curve style: ${curve.curveStyle}, Base price: ${curve.bestBasePrice}, Increment factor: ${curve.bestIncrementFactor}, Cumulative value: ${curve.cumulativeValue}`
      );

      if (
        curve.bestBasePrice &&
        curve.bestIncrementFactor &&
        curve.curveStyle
      ) {
        await burstFactoryUniTyped.createCurve(
          newIndex++,
          curve.curveStyle,
          curve.bestBasePrice,
          curve.bestIncrementFactor
        );
        await delay(3000);
      } else {
        console.log("Curve parameters not found");
      }
    }
  }

  await bifkn314FactoryV2Typed.unpause();
  await delay(2000);
  console.log(`BIFKN314Factory unpaused`);
  await burstFactoryUniTyped.unpause();
  await delay(2000);
  console.log(`BurstFactory unpaused`);

  const curves = await burstFactoryUniTyped.getAllCurves();
  for (const curve of curves) {
    console.log(`Curve Details ${curve}`);
  }
  console.log("-----------------------------------");
  console.log("-----------------------------------");
  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
