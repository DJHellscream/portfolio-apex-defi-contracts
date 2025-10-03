import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BurstFactoryBaseV2,
  BurstFactoryBaseV2__factory,
} from "../typechain-types";
import { calculateForAllLists } from "./BURST/helpers/curveHelper";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();
  const burstFactoryProxyAddress = "0x1FE488479873Bc76e5D69F612f155714c20C0DCF";

  const burstFactoryTyped = BurstFactoryBaseV2__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryBaseV2;

  const targetAmounts = [
    2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 35,
    40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
  ];

  let results = [];
  for (const amount of targetAmounts) {
    const curveCalculationResult = calculateForAllLists(amount, 20, 100000);
    console.log("Calculation results for target amount: ", amount);
    console.log(curveCalculationResult);
    console.log("==========================================================");
    results.push(curveCalculationResult);
  }

  let newIndex = 5;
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
