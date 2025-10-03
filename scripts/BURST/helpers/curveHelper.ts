export type CurveCalculationResult = {
  bestBasePrice: number | null;
  bestIncrementFactor: number | null;
  cumulativeValue: number;
  curveStyle?: number;
};

export function calculateCurveParameters(
  lists: number[],
  target: number,
  baseIncrementFactor = 20,
  scaleFactor: number = 1000
): CurveCalculationResult {
  const targetScaled = target * 1e20; // Target in the same units as Solidity (scaled up by 100)

  let bestBasePrice: number | null = null;
  let bestIncrementFactor: number | null = null;
  let closestCumulativeValue = Infinity;
  const tolerance = 0.01; // Adjust tolerance to fine-tune results

  for (let basePrice = 1; basePrice <= 100000; basePrice += 1) {
    // Broader range and smaller steps
    for (
      let incrementFactor = baseIncrementFactor;
      incrementFactor <= 20;
      incrementFactor++
    ) {
      // Wider range of increment factors
      const basePriceScaled = (basePrice * 1e18) / scaleFactor; // Convert base price to Wei
      let cumulativeValue = 0;

      // Calculate cumulative value with current base price and increment factor
      for (let i = 0; i < lists.length; i++) {
        const percentage = lists[i];
        const price = (basePriceScaled * (100 + i * incrementFactor)) / 100;
        cumulativeValue += percentage * price;
      }

      // Check if we are close to the target and update best values if so
      if (
        Math.abs(cumulativeValue - targetScaled) <
        Math.abs(closestCumulativeValue - targetScaled)
      ) {
        closestCumulativeValue = cumulativeValue;
        bestBasePrice = basePrice;
        bestIncrementFactor = incrementFactor;
      }

      // If the cumulative value is within a close tolerance, return immediately
      if (Math.abs(closestCumulativeValue - targetScaled) < tolerance * 1e18) {
        // Adjust for Wei scale
        return {
          bestBasePrice,
          bestIncrementFactor,
          cumulativeValue: closestCumulativeValue / 1e20, // Convert to AVAX for readability
        };
      }
    }
  }

  return {
    bestBasePrice,
    bestIncrementFactor,
    cumulativeValue: closestCumulativeValue / 1e20, // Convert to AVAX for readability
  };
}

export function calculateForAllLists(
  target: number,
  baseIncrementFactor: number = 20,
  scaleFactor: number = 1000
): CurveCalculationResult[] {
  const listsCollection = [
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

  let curveCalculationResult: CurveCalculationResult[] = [];

  listsCollection.forEach((lists, index) => {
    const result = calculateCurveParameters(
      lists,
      target,
      baseIncrementFactor,
      scaleFactor
    );
    curveCalculationResult.push({ ...result, curveStyle: index + 1 });
  });

  return curveCalculationResult;
}

// const targetAmounts = [
//   2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 35, 40,
//   45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
// ];

// let results = [];
// for (const amount of targetAmounts) {
//   const curveCalculationResult = calculateForAllLists(amount, 20, 100000); // 100000 for ETH chains
//   console.log("Calculation results for target amount: ", amount);
//   console.log(curveCalculationResult);
//   console.log("==========================================================");
//   results.push(curveCalculationResult);
// }

// let newIndex = 1;
// for (const result of results) {
//   for (const curve of result) {
//     console.log(
//       `New Curve Index: ${newIndex++} Curve style: ${
//         curve.curveStyle
//       }, Base price: ${curve.bestBasePrice}, Increment factor: ${
//         curve.bestIncrementFactor
//       }, Cumulative value: ${curve.cumulativeValue}`
//     );
//   }
// }
// This script will calculate the best base price and increment factor for each list of percentages
// with the target amount of AVAX. The result will be displayed in the console.
// The script will run for each target amount in the `targetAmounts25` array.
// The `calculateCurveParameters` function takes a list of percentages and a target amount as input
// and returns the best base price, increment factor, and cumulative value.
