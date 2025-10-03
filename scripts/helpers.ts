import hre from "hardhat";

const BASIS_POINTS_DIVISOR = 10000;

const currentTimestamp = async () => {
  // Date.now() returns milliseconds, so divide by 1000 to get seconds
  return Math.floor(Date.now() / 1000);
};

const daysToSeconds = (days: number) => Math.round(days * 86400);

const daysFromNowInSeconds = async (days: number) =>
  (await currentTimestamp()) + daysToSeconds(days);

const tokensToWei = (tokens: number) =>
  hre.ethers.parseEther(tokens.toString());

const weiToTokens = (wei: bigint) => hre.ethers.formatEther(wei);

const weiToTokensNumber = (wei: bigint) => Number(hre.ethers.formatEther(wei));

// input of 10 should be the same as 1000
const percentToBasisPoints = (percent: number) => {
  if (percent === 0) {
    return 0;
  }
  return BASIS_POINTS_DIVISOR / percent;
};

// Add this helper function
const bigIntToString = (obj: any): any => {
  if (typeof obj === "bigint") {
    return weiToTokens(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(bigIntToString);
  }

  if (typeof obj === "object" && obj !== null) {
    const newObj: any = {};
    for (const key in obj) {
      newObj[key] = bigIntToString(obj[key]);
    }
    return newObj;
  }

  return obj;
};

export {
  BASIS_POINTS_DIVISOR,
  currentTimestamp,
  daysToSeconds,
  daysFromNowInSeconds,
  tokensToWei,
  weiToTokens,
  weiToTokensNumber,
  percentToBasisPoints,
  bigIntToString,
};
