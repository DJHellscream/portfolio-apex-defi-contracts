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
  BurstDistributor__factory,
  BurstDistributor,
  BIFKN314LP__factory,
  BurstFactoryV3,
  BurstFactoryV3__factory,
  BurstFactoryV4,
  BurstFactoryV4__factory,
  BurstDistributorV2__factory,
  BurstDistributorV2,
  ERC20__factory,
} from "../../typechain-types/index";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { calculateForAllLists } from "./helpers/curveHelper";

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);

  // Deploy BurstToken
  const burstToken = (await new BurstToken__factory(
    owner
  ).deploy()) as BurstToken;
  burstToken.waitForDeployment();
  const burstTokenAddress = await burstToken.getAddress();
  console.log(`BurstToken deployed at: ${burstTokenAddress}`);

  // Deploy BIFKN314FactoryV2 (UUPS)
  const BIFKN314FactoryV2_CONTRACT = await hre.ethers.getContractFactory(
    "BIFKN314FactoryV2"
  );
  const bifkn314FactoryV2 = await hre.upgrades.deployProxy(
    BIFKN314FactoryV2_CONTRACT,
    [bifkn314Address, burstTokenAddress],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await bifkn314FactoryV2.waitForDeployment();
  const bifkn314FactoryV2Address = await bifkn314FactoryV2.getAddress();
  console.log(`BIFKN314FactoryV2 deployed at: ${bifkn314FactoryV2Address}`);

  // Verify BIFKN314FactoryV2 implementation contract
  const bifkn314FactoryV2ImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      bifkn314FactoryV2Address
    );

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2Address,
    owner
  ) as BIFKN314FactoryV2;
  await bifkn314FactoryV2Typed.unpause();

  await bifkn314FactoryV2Typed.setFeeTo(owner.address);

  // Deploy BIFKN314 token (APEX)
  try {
    await bifkn314FactoryV2Typed.connect(owner).deployBIFKN314(
      "APEX",
      "APEX",
      hre.ethers.parseEther("314000000"),
      owner.address,
      0, // trading fees
      0, // max wallet percent
      "",
      { gasLimit: 5000000 }
    );
  } catch (e) {
    console.log(e);
  }

  const apexAddress = await bifkn314FactoryV2.allTokens(
    (await bifkn314FactoryV2.allTokensLength()) - 1n
  );
  console.log(`APEX deployed at: ${apexAddress}`);

  // Deploy BIFKNChefV2
  const block = await hre.ethers.provider.getBlock("latest");
  const currentTimestamp = block?.timestamp;
  const futureTimestamp = currentTimestamp ? currentTimestamp + 10 : 0;

  const bifknChef = (await new BIFKNChefV2__factory(owner).deploy(
    owner.address,
    apexAddress,
    hre.ethers.parseEther("1"), // one token per second
    futureTimestamp
  )) as BIFKNChefV2;
  bifknChef.waitForDeployment();
  const bifknChefAddress = await bifknChef.getAddress();
  console.log(`BIFKNChefV2 deployed at: ${bifknChefAddress}`);

  const BIFKNChefV2Typed = BIFKNChefV2__factory.connect(
    bifknChefAddress,
    owner
  ) as BIFKNChefV2;

  const BURSTFACTORY_CONTRACT = await hre.ethers.getContractFactory(
    "BurstFactory"
  );
  // Deploy BurstFactory (UUPS)
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_CONTRACT,
    [
      bifkn314FactoryV2Address,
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
  console.log(`BurstFactory deployed at: ${burstFactoryProxyAddress}`);

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );

  await BIFKNChefV2Typed.grantRole(
    await BIFKNChefV2Typed.MANAGER_ROLE(),
    burstFactoryProxyAddress
  );

  // UPGRADE TO V3
  const burstFactoryV3 = await hre.ethers.getContractFactory("BurstFactoryV3");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV3
  );
  await burstFactoryUpgrade.waitForDeployment();
  const burstFactoryV3Address = await burstFactoryUpgrade.getAddress();
  console.log(`BurstFactoryV3 deployed at: ${burstFactoryV3Address}`);

  const burstFactoryTyped = BurstFactoryV3__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV3;

  await burstFactoryTyped.reinitialize([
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
  //================================================================================================

  // Upgrade to V4
  const burstFactoryV4 = await hre.ethers.getContractFactory("BurstFactoryV4");
  const burstFactoryUpgradeV4 = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV4
  );
  await burstFactoryUpgradeV4.waitForDeployment();
  const burstFactoryV4Address = await burstFactoryUpgradeV4.getAddress();
  console.log(`BurstFactoryV4 deployed at: ${burstFactoryV4Address}`);

  const burstFactoryTypedV4 = BurstFactoryV4__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV4;

  await burstFactoryTypedV4.reinitialize();
  await burstFactoryTypedV4.setFeeTos(owner.address, owner.address);
  //================================================================================================

  await burstFactoryTypedV4.unpause();
  console.log(`BurstFactory unpaused`);

  const targetAmounts = [
    50, 75, 100, 125, 150, 175, 200, 225, 250, 300, 325, 350, 375, 400, 425,
    450, 475, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 2000,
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
      } else {
        console.log("Curve parameters not found");
      }
    }
  }

  const token1Allocations = [
    {
      dex: 0,
      allocation: 4000,
      isReward: true,
    },
    {
      dex: 1,
      allocation: 2000,
      isReward: false,
    },
    {
      dex: 2,
      allocation: 2000,
      isReward: false,
    },
    {
      dex: 3,
      allocation: 2000,
      isReward: false,
    },
  ];

  const token2Allocations = [
    {
      dex: 0,
      allocation: 2500,
      isReward: false,
    },
    {
      dex: 1,
      allocation: 1,
      isReward: true,
    },
    {
      dex: 2,
      allocation: 5499,
      isReward: false,
    },
    {
      dex: 3,
      allocation: 2000,
      isReward: false,
    },
  ];

  const token3Allocations = [
    {
      dex: 0,
      allocation: 10000,
      isReward: true,
    },
    {
      dex: 1,
      allocation: 0,
      isReward: false,
    },
    {
      dex: 2,
      allocation: 0,
      isReward: false,
    },
    {
      dex: 3,
      allocation: 0,
      isReward: false,
    },
  ];

  const token4Allocations = [
    {
      dex: 0,
      allocation: 2500,
      isReward: false,
    },
    {
      dex: 1,
      allocation: 0,
      isReward: false,
    },
    {
      dex: 2,
      allocation: 0,
      isReward: false,
    },
    {
      dex: 3,
      allocation: 7500,
      isReward: true,
    },
  ];

  const dexAllocations = [
    token1Allocations,
    token2Allocations,
    token3Allocations,
    token4Allocations,
  ];

  const curves = await burstFactoryTypedV4.getAllCurves();
  for (const curve of curves) {
    console.log(`Curve Details ${curve}`);
  }
  console.log("-----------------------------------");
  console.log("-----------------------------------");
  for (const curve of curves) {
    console.log("+++++++++++++++++++++++++++++++++++");
    console.log("+++++++++++++++++++++++++++++++++++");
    console.log(
      `Deploying Burst Token for Curve Index: ${
        curve.index
      } - ${hre.ethers.formatEther(curve.curveData.avaxAtLaunch)}`
    );

    // This should rotate through the dex allocations 1-4
    const indexForAllocations = (Number(curve.index) - 1) % 4;
    const allocations = dexAllocations[indexForAllocations];

    await burstFactoryTypedV4.burstToken(
      `BURST-${curve.index}`, // Unique name for each token
      `BURST${curve.index}`, // Unique symbol
      hre.ethers.parseEther("100000"), // Total supply
      0, // No trading fee
      "", // No metadata URI
      curve.index,
      allocations
    );

    const burstAddress = await burstFactoryTypedV4.allTokens(
      (await burstFactoryTypedV4.allTokensLength()) - 1n
    );

    console.log(`Burst Token deployed at: ${burstAddress}`);

    const balanceOfLaunchFeeTo = await hre.ethers.provider.getBalance(
      owner.address
    );
    console.log(
      `Launch fee balance: ${hre.ethers.formatEther(balanceOfLaunchFeeTo)}`
    );

    const balanceOfCreator = await hre.ethers.provider.getBalance(owner);
    console.log(
      `Creator balance: ${hre.ethers.formatEther(
        balanceOfCreator - hre.ethers.parseEther("290")
      )}`
    );

    const amountToBuy = hre.ethers.parseEther(
      (Number(curve.index) * 5).toString()
    );

    console.log("Test updating metadata uri");
    await burstFactoryTypedV4.setMetadataURI(
      burstAddress,
      "https://burst.is/metadata"
    );
    console.log("Metadata URI updated");

    console.log("Allocations: ", allocations);
    // Perform a buy operation with 1 AVAX
    await burstFactoryTypedV4.connect(owner).buy(burstAddress, 0, {
      value: amountToBuy,
    });

    const balanceOfLaunchFeeToAfterBuy = await hre.ethers.provider.getBalance(
      owner.address
    );
    console.log(
      `Launch fee balance after buy: ${hre.ethers.formatEther(
        balanceOfLaunchFeeToAfterBuy
      )}`
    );

    const balanceOfCreatorAfterBuy = await hre.ethers.provider.getBalance(
      owner
    );
    console.log(
      `Creator balance after buy: ${hre.ethers.formatEther(
        balanceOfCreatorAfterBuy
      )}`
    );

    if ((await burstFactoryTypedV4.tokens(burstAddress)).hasLaunched) {
      // Deposit tokens into the Burst Distributor
      const burstDistributorAddress = await burstFactoryTypedV4.tokenToNursery(
        burstAddress
      );
      console.log(`Burst Distributor deployed at: ${burstDistributorAddress}`);

      const burstDistributorTyped = BurstDistributorV2__factory.connect(
        burstDistributorAddress,
        owner
      ) as BurstDistributorV2;
      const distributorRewardAddress = await burstDistributorTyped.burstLP();
      const distributorRewardsAmount =
        await burstDistributorTyped.totalBurstLPRewards();
      const rewardTokenERC20 = ERC20__factory.connect(
        distributorRewardAddress,
        owner
      );
      const distributorRewardBalance = await rewardTokenERC20.balanceOf(
        distributorRewardAddress
      );
      console.log(
        `Distributor reward: ${distributorRewardAddress} for token: ${burstAddress}`
      );
      console.log(
        `Distributor reward amount: ${hre.ethers.formatEther(
          distributorRewardsAmount
        )}`
      );
      console.log(
        `Distributor reward balance: ${hre.ethers.formatEther(
          distributorRewardBalance
        )}`
      );
    }

    // Check the balance of the owner and the factory
    const burst = BurstToken__factory.connect(burstAddress, owner);
    const balance = await burst.balanceOf(owner.address);
    const balanceFactory = await burst.balanceOf(burstFactoryProxyAddress);

    console.log(`Burst (Owner) balance of: ${hre.ethers.formatEther(balance)}`);
    console.log(
      `Burst Factory balance: ${hre.ethers.formatEther(balanceFactory)}`
    );

    const total = balance + balanceFactory;
    console.log(`Total balance: ${hre.ethers.formatEther(total)}`);
    console.log(
      `Total Supply: ${hre.ethers.formatEther(await burst.totalSupply())}`
    );

    // Get bin details for the token
    const binDetailsBuy = await burstFactoryTypedV4.getBinDetails(burstAddress);

    let total1 = 0n;
    for (let i = 0; i < binDetailsBuy.binAVAX.length; i++) {
      total1 += binDetailsBuy.binAVAX[i];
    }
    console.log(`Bin AVAX Total: ${hre.ethers.formatEther(total1)}`);

    console.log(`Bin Tokens: ${binDetailsBuy.binTokens}`);
    console.log(`Bin Avax: ${binDetailsBuy.binAVAX}`);
    // console.log(`Price: ${priceInAvax}`);
    console.log("-----------------------------------");
    console.log("-----------------------------------");
  }

  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
