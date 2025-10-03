import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  ApexPremier__factory,
  ApexPremierFactory,
  ApexPremierFactory__factory,
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
} from "../../typechain-types";
import {
  apexFactoryAddress,
  apexPremierFactoryAddress,
} from "../apexFujiConstants";
import {
  bigIntToString,
  daysFromNowInSeconds,
  daysToSeconds,
  percentToBasisPoints,
  tokensToWei,
} from "../helpers";
import {
  PhaseParametersStruct,
  PremierParametersStruct,
  VestingStruct,
} from "../../typechain-types/contracts/ApexPremier/ApexPremier";

const premierName = "Jackish9";
const premierSymbol = "JACK9";
const setParameters = true;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [admin, moderator]: SignerWithAddress[] = await hre.ethers.getSigners();

  const premierTeamWallet = "0x5568938Bf4188Bb868Dbf31614091062C4a44B1E";

  const chainId = await hre.ethers.provider.getNetwork().then((n) => n.chainId);
  console.log("Chain ID:", chainId);
  console.log("Deploying contracts with the account:", admin.address);

  const initialBlock = await hre.ethers.provider.getBlockNumber();
  console.log("Initial Block:", initialBlock);

  // Cast the deployed proxy to the correct type
  const apexPremierFactoryTyped = ApexPremierFactory__factory.connect(
    apexPremierFactoryAddress,
    admin
  ) as ApexPremierFactory;

  const bifkn314FactoryTyped = BIFKN314FactoryV2__factory.connect(
    apexFactoryAddress,
    admin
  ) as BIFKN314FactoryV2;

  console.log("Deploying BIFKN314");
  await bifkn314FactoryTyped.deployBIFKN314(
    premierName,
    premierSymbol,
    hre.ethers.parseEther("1000000"),
    moderator.address,
    0,
    0,
    ""
  );

  console.log("Getting BIFKN314 address");
  await delay(5000);
  // call to get the last bifkn314 address from the factory contract via the all314s array
  const apexPremierTokenAddress = await bifkn314FactoryTyped.allTokens(
    (await bifkn314FactoryTyped.allTokensLength()) - 1n
  );
  console.log(`Apex Premier Token deployed at: ${apexPremierTokenAddress}`);

  const wassupBlock = await hre.ethers.provider.getBlock(initialBlock);
  const wassupTimestamp = wassupBlock?.timestamp;
  const deadline = wassupTimestamp ? wassupTimestamp + 100 : 0;

  const appToken = BIFKN314__factory.connect(
    apexPremierTokenAddress,
    moderator
  ) as BIFKN314;
  await appToken.addLiquidity(
    hre.ethers.parseEther("500000"),
    moderator.address,
    deadline,
    { value: hre.ethers.parseEther("0.1") }
  );
  console.log("Added liquidity to BIFKN314");
  await delay(3000);

  await apexPremierFactoryTyped.deployApexPremier(
    apexPremierTokenAddress,
    premierName,
    moderator
  );

  console.log("Deployed Apex Premier");
  await delay(4000);

  // If setting parameters, we need to get the address of the premier
  if (setParameters) {
    const premierAddresses = await apexPremierFactoryTyped.getAllPremier();
    console.log(`All premier addresses: ${premierAddresses}`);
    const premierAddress = premierAddresses[premierAddresses.length - 1];
    console.log(`Apex Premier deployed at: ${premierAddress}`);
    await delay(2000);

    const premier = ApexPremier__factory.connect(premierAddress, moderator);
    const premierParameters = {} as PremierParametersStruct;
    const vestingParameters = {} as VestingStruct;

    premierParameters.token = apexPremierTokenAddress;
    premierParameters.name = premierName;
    premierParameters.teamWallet = premierTeamWallet;
    premierParameters.startTime = await daysFromNowInSeconds(1); // 2 day
    premierParameters.duration = daysToSeconds(2); // 4 days
    premierParameters.tokenPriceInAvax = tokensToWei(0.00001);
    premierParameters.amountOfTokensToSell = tokensToWei(2000);

    vestingParameters.hasVesting = true;
    vestingParameters.totalDuration = daysToSeconds(1); // 14 days
    vestingParameters.cliffDuration = daysToSeconds(1); // 7 days
    vestingParameters.tgePercentage = percentToBasisPoints(0); // 10%
    vestingParameters.cliffAccumulates = true;

    console.log(
      `Vesting parameters: ${JSON.stringify(bigIntToString(vestingParameters))}`
    );

    const whitelistPhaseParameters = {} as PhaseParametersStruct;
    whitelistPhaseParameters.minAvax = tokensToWei(0.01);
    whitelistPhaseParameters.maxAvax = tokensToWei(0.05);

    const stakingPhaseParameters = {} as PhaseParametersStruct;
    stakingPhaseParameters.minAvax = tokensToWei(0.01);
    stakingPhaseParameters.maxAvax = tokensToWei(0.03);

    const publicPhaseParameters = {} as PhaseParametersStruct;
    publicPhaseParameters.minAvax = tokensToWei(0.01);
    publicPhaseParameters.maxAvax = tokensToWei(0.04);

    await premier
      .connect(moderator)
      .setPremierParameters(
        premierParameters,
        vestingParameters,
        whitelistPhaseParameters,
        publicPhaseParameters
      );
    await delay(2000);

    // await premier
    //   .connect(admin)
    //   .setStakingPhaseParameters(stakingPhaseParameters);
    // await delay(2000);

    // await premier
    //   .connect(moderator)
    //   .addWhitelistedAddresses([admin.address, moderator.address]);
    // await delay(2000);

    // await premier.connect(admin).addStakingAddresses([admin.address]);
    // await delay(2000);

    console.log(
      `Premier created at: ${JSON.stringify(
        bigIntToString(premierParameters)
      )} - ${JSON.stringify(bigIntToString(vestingParameters))}`
    );

    await delay(2000);
    const premierInfo = await premier.connect(moderator).getPremierInfo();
    console.log(`Premier info: ${JSON.stringify(bigIntToString(premierInfo))}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
