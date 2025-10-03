import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { BurstFactoryV3, BurstFactoryV3__factory } from "../typechain-types";
import { calculateForAllLists } from "./BURST/helpers/curveHelper";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();
  const burstFactoryProxyAddress = "0xBc74A3C24d8aA980445ADc889577E29089c07CDD";

  const burstFactoryTyped = BurstFactoryV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV3;

  // Done all 50-2000 Avax
  const targetAmounts = [
    350, 375, 400, 425, 450, 475, 500, 600, 700, 800, 900, 1000, 1100, 1200,
    1300, 1400, 1500, 2000,
  ];

  let results = [];
  for (const amount of targetAmounts) {
    const curveCalculationResult = calculateForAllLists(amount);
    console.log("Calculation results for target amount: ", amount);
    console.log(curveCalculationResult);
    console.log("==========================================================");
    results.push(curveCalculationResult);
  }

  let newIndex = 121;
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
        await burstFactoryTyped.createCurve(
          newIndex++,
          curve.curveStyle,
          curve.bestBasePrice,
          curve.bestIncrementFactor
        );
        await delay(5000);
      } else {
        console.log("Curve parameters not found");
      }
    }
  }

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
