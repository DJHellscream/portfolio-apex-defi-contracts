import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKNChefV2,
  BIFKNChefV2__factory,
  BurstDistributorV2,
  BurstDistributorV2__factory,
  BurstFactoryV3,
  BurstFactoryV3__factory,
  BurstFactoryV4,
  BurstFactoryV4__factory,
} from "../../../typechain-types";
import { calculateForAllLists } from "../helpers/curveHelper";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();
  const bifkn314FactoryV2ProxyAddress =
    "0xDc82335F80085458bf25c6cd186d32089CE3533B";
  const bifknChefAddress = "0x57DDF60982a7168eF8D34Bd940375ec555F52aD0";

  const distributorAddress = "0x0Da2e3E1EA7efFce7C763dF273906DB8845060B5";
  console.log(`Distributor deployed at: ${distributorAddress}`);

  const BURSTFACTORY_CONTRACT = await hre.ethers.getContractFactory(
    "BurstFactory"
  );
  // Deploy BurstFactory (UUPS)
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_CONTRACT,
    [
      bifkn314FactoryV2ProxyAddress,
      bifknChefAddress,
      "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901",
      "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901",
      "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901",
    ],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await burstFactoryProxy.waitForDeployment();
  const burstFactoryProxyAddress = await burstFactoryProxy.getAddress();
  console.log(`BurstFactoryProxy deployed at: ${burstFactoryProxyAddress}`);
  await delay(3000);

  const burstFactoryV3 = await hre.ethers.getContractFactory("BurstFactoryV3");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV3
  );
  await burstFactoryUpgrade.waitForDeployment();
  const burstFactoryV3Address = await burstFactoryUpgrade.getAddress();
  console.log(`BurstFactoryV3 deployed at: ${burstFactoryV3Address}`);
  await delay(3000);

  await hre.run("verify:verify", {
    address: burstFactoryV3Address,
    constructorArguments: [],
  });
  await delay(3000);

  const burstFactoryV3Typed = BurstFactoryV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV3;

  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  const BIFKNChefV2Typed = BIFKNChefV2__factory.connect(
    bifknChefAddress,
    owner
  ) as BIFKNChefV2;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(3000);
  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  await BIFKNChefV2Typed.grantRole(
    await BIFKNChefV2Typed.MANAGER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(3000);
  console.log(
    `BIFKNCHEF MANAGER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  await burstFactoryV3Typed.setDistributorImplementation(distributorAddress);
  await delay(3000);

  await burstFactoryV3Typed.reinitialize([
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
  ]);
  await delay(3000);

  // Upgrade to V4
  const burstFactoryV4 = await hre.ethers.getContractFactory("BurstFactoryV4");
  const burstFactoryUpgradeV4 = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV4
  );
  await burstFactoryUpgradeV4.waitForDeployment();
  const burstFactoryV4Address = await burstFactoryUpgradeV4.getAddress();
  console.log(`BurstFactoryV4 deployed at: ${burstFactoryV4Address}`);
  await delay(3000);

  // Verify BIFKN314
  await hre.run("verify:verify", {
    address: burstFactoryV4Address,
    constructorArguments: [],
  });
  await delay(3000);

  const burstFactoryTypedV4 = BurstFactoryV4__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV4;

  await burstFactoryTypedV4.reinitialize();
  console.log(`BurstFactory reinitialized`);
  await delay(3000);
  await burstFactoryTypedV4.setFeeTos(owner.address, owner.address);
  console.log(`FeeTo set to owner`);
  await delay(3000);

  await burstFactoryTypedV4.unpause();
  console.log(`BurstFactory unpaused`);
  await delay(3000);

  // Done all 50-2000 Avax
  const targetAmounts = [
    0.1475, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275,
  ];

  let results = [];
  for (const amount of targetAmounts) {
    const curveCalculationResult = calculateForAllLists(amount);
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
        await burstFactoryTypedV4.createCurve(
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

  const curves = await burstFactoryTypedV4.getAllCurves();
  for (const curve of curves) {
    console.log("-----------------------------------");
    console.log(`Curve Details ${curve}`);
  }
  console.log("-----------------------------------");

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
