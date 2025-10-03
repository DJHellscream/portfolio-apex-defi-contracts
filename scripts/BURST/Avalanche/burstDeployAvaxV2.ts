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
  BIFKN314Factory__factory,
  BIFKN314Factory,
  BurstFactoryV2,
  BurstFactoryV2__factory,
  BurstDistributorV2__factory,
  BurstDistributorV2,
  ERC20__factory,
} from "../../../typechain-types/index";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const bifkn314Factory_old = "0x3D193de151F8e4e3cE1C4CB2977F806663106A87";
  console.log(`BIFKN314Factory old: ${bifkn314Factory_old}`);

  const apexSupportWallet = "0xab01aBd446C76774d370e3e4Cac1735eFede7297";
  console.log(`APEX Support Wallet: ${apexSupportWallet}`);

  const bifknChefAddress = "0x5995876c9C6e2C23C1C5fc902661127fF9ed38D3";
  console.log(`BIFKNChefV2 deployed at: ${bifknChefAddress}`);

  const traderJoeRouter = "0x60aE616a2155Ee3d9A68541Ba4544862310933d4";
  console.log(`TraderJoe Router: ${traderJoeRouter}`);

  const pharaohRouter = "0xAAA45c8F5ef92a000a121d102F4e89278a711Faa";
  console.log(`Pharaoh Router: ${pharaohRouter}`);

  const pangolinRouter = "0xE54Ca86531e17Ef3616d22Ca28b0D458b6C89106";
  console.log(`Pangolin Router: ${pangolinRouter}`);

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
    "BurstFactory"
  );
  const burstFactoryProxy = await hre.upgrades.deployProxy(
    BURSTFACTORY_CONTRACT,
    [
      bifkn314FactoryV2ProxyAddress,
      bifknChefAddress,
      traderJoeRouter,
      pharaohRouter,
      pangolinRouter,
    ],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await burstFactoryProxy.waitForDeployment();
  const burstFactoryProxyAddress = await burstFactoryProxy.getAddress();
  console.log(`BurstFactoryProxy deployed at: ${burstFactoryProxyAddress}`);
  await delay(2000);

  const burstFactoryV2 = await hre.ethers.getContractFactory("BurstFactoryV2");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV2
  );
  await burstFactoryUpgrade.waitForDeployment();
  const burstFactoryV2Address = await burstFactoryUpgrade.getAddress();
  console.log(`BurstFactoryV2 deployed at: ${burstFactoryV2Address}`);
  await delay(2000);

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  const BIFKNChefV2Typed = BIFKNChefV2__factory.connect(
    bifknChefAddress,
    owner
  ) as BIFKNChefV2;

  const burstFactoryV2Typed = BurstFactoryV2__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactoryV2;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );

  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );
  await delay(2000);

  await BIFKNChefV2Typed.grantRole(
    await BIFKNChefV2Typed.MANAGER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(5000);
  console.log(
    `BIFKNCHEF MANAGER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  // Set feeTo
  await bifkn314FactoryV2Typed.setFeeTo(apexFeeWallet);
  await delay(2000);
  console.log(`BIFKN314Factory FeeTo set to: ${apexFeeWallet}`);

  console.log("Calling reinitialize() on BurstFactory contract...");
  await burstFactoryV2Typed.reinitialize(distributorAddress);
  await delay(5000);
  console.log(`Distributor implementation set to: ${distributorAddress}`);
  console.log("BurstFactory contract reinitialized");

  // Set feeTo
  await burstFactoryV2Typed.setFeeTos(apexFeeWallet, apexSupportWallet);
  await delay(2000);
  console.log(`BurstFactory FeeTo set to: ${apexFeeWallet}`);

  const creatorRewards = hre.ethers.parseEther("10");
  const launchFee = hre.ethers.parseEther("5");
  await burstFactoryV2Typed.setLaunchFeeAndCreatorRewards(
    launchFee,
    creatorRewards
  );

  await delay(2000);
  console.log(
    `Creator rewards set to ${hre.ethers.formatEther(creatorRewards)}`
  );
  console.log(`Launch fee set to ${hre.ethers.formatEther(launchFee)}`);

  const curve1 = {
    index: 1,
    basePriceInAvax: 1, // 1000 = 1 AVAX
    incrementFactor: 5, // 20 = 20%
  };

  const curve2 = {
    index: 2,
    basePriceInAvax: 1, // 1000 = 1 AVAX
    incrementFactor: 5, // 20 = 20%
  };

  const curve3 = {
    index: 3,
    basePriceInAvax: 1, // 1000 = 1 AVAX
    incrementFactor: 5, // 20 = 20%
  };

  const curve4 = {
    index: 4,
    basePriceInAvax: 1, // 1000 = 1 AVAX
    incrementFactor: 5, // 20 = 20%
  };

  await burstFactoryV2Typed.createCurve(
    curve1.index,
    [
      500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
      500, 500, 500, 500, 500,
    ],
    curve1.basePriceInAvax,
    curve1.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 1 created`);

  await burstFactoryV2Typed.createCurve(
    curve2.index,
    [
      300, 325, 350, 375, 400, 425, 450, 475, 500, 530, 550, 580, 600, 630, 650,
      680, 700, 730, 750,
    ],
    curve2.basePriceInAvax,
    curve2.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 2 created`);

  await burstFactoryV2Typed.createCurve(
    curve3.index,
    [
      750, 730, 700, 680, 650, 630, 600, 580, 550, 530, 500, 475, 450, 425, 400,
      375, 350, 325, 300,
    ],
    curve3.basePriceInAvax,
    curve3.incrementFactor
  );
  // If wanted to do 20 bins
  //   740, 715, 690, 665, 640, 615, 590, 560, 535, 515, 490, 465, 440, 415, 390,
  // 365, 335, 305, 275, 255,
  await delay(2000);
  console.log(`Curve 3 created`);

  await burstFactoryV2Typed.createCurve(
    curve4.index,
    [
      240, 290, 340, 390, 440, 490, 540, 590, 640, 680, 720, 680, 640, 590, 540,
      490, 440, 390, 340, 290, 240,
    ],
    curve4.basePriceInAvax,
    curve4.incrementFactor
  );
  await delay(2000);
  console.log(`Curve 4 created`);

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
      allocation: 3500,
      isReward: true,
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

  const dexAllocations = [
    token1Allocations,
    token2Allocations,
    token3Allocations,
    token4Allocations,
  ];

  await bifkn314FactoryV2Typed.unpause();
  await delay(2000);
  console.log(`BIFKN314Factory unpaused`);
  await burstFactoryV2Typed.unpause();
  await delay(2000);
  console.log(`BurstFactory unpaused`);

  const curves = [1, 2, 3, 4]; // Curve indexes
  for (const curveIndex of curves) {
    const curve1Avax = await burstFactoryV2Typed.curves(curveIndex);
    console.log(
      `Curve ${curveIndex}: ${hre.ethers.formatEther(curve1Avax.avaxAtLaunch)}`
    );
    console.log(
      `Curve Details ${curveIndex}: ${
        (await burstFactoryV2Typed.getCurve(curveIndex)).binStepScaleFactor
      }`
    );
  }
  console.log("-----------------------------------");
  console.log("-----------------------------------");
  for (const curveIndex of curves) {
    console.log(`Deploying Burst Token for Curve Index: ${curveIndex}`);

    const allocations = dexAllocations[curveIndex - 1];

    await burstFactoryV2Typed.burstToken(
      `BURST-${curveIndex}`, // Unique name for each token
      `BURST${curveIndex}`, // Unique symbol
      hre.ethers.parseEther("100000"), // Total supply
      0, // No trading fee
      "", // No metadata URI
      curveIndex,
      allocations
    );
    await delay(2000);

    const burstAddress = await burstFactoryV2Typed.allTokens(
      (await burstFactoryV2Typed.allTokensLength()) - 1n
    );
    await delay(2000);

    console.log(`Burst Token deployed at: ${burstAddress}`);

    const balanceOfLaunchFeeTo = await hre.ethers.provider.getBalance(
      apexSupportWallet
    );
    console.log(
      `Launch fee balance: ${hre.ethers.formatEther(balanceOfLaunchFeeTo)}`
    );
    await delay(2000);

    const balanceOfCreator = await hre.ethers.provider.getBalance(owner);
    console.log(
      `Creator balance: ${hre.ethers.formatEther(
        balanceOfCreator - hre.ethers.parseEther("0.2")
      )}`
    );
    await delay(2000);

    const amountToBuy = hre.ethers.parseEther("0.2");

    console.log("Test updating metadata uri");
    await burstFactoryV2Typed.setMetadataURI(
      burstAddress,
      "https://burst.is/metadata"
    );
    console.log("Metadata URI updated");

    console.log("Allocations: ", allocations);
    // Perform a buy operation with 1 AVAX
    await burstFactoryV2Typed.connect(owner).buy(burstAddress, 0, {
      value: amountToBuy,
    });
    await delay(2000);

    const balanceOfLaunchFeeToAfterBuy = await hre.ethers.provider.getBalance(
      apexSupportWallet
    );
    console.log(
      `Launch fee balance after buy: ${hre.ethers.formatEther(
        balanceOfLaunchFeeToAfterBuy
      )}`
    );
    await delay(2000);

    const balanceOfCreatorAfterBuy = await hre.ethers.provider.getBalance(
      owner
    );
    console.log(
      `Creator balance after buy: ${hre.ethers.formatEther(
        balanceOfCreatorAfterBuy
      )}`
    );
    await delay(2000);

    if ((await burstFactoryV2Typed.tokens(burstAddress)).hasLaunched) {
      // Deposit tokens into the Burst Distributor
      const burstDistributorAddress = await burstFactoryV2Typed.tokenToNursery(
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
    await delay(2000);

    console.log(`Burst (Owner) balance of: ${hre.ethers.formatEther(balance)}`);
    console.log(
      `Burst Factory balance: ${hre.ethers.formatEther(balanceFactory)}`
    );

    const total = balance + balanceFactory;
    console.log(`Total balance: ${hre.ethers.formatEther(total)}`);
    console.log(
      `Total Supply: ${hre.ethers.formatEther(await burst.totalSupply())}`
    );
    await delay(2000);

    // Get bin details for the token
    const binDetailsBuy = await burstFactoryV2Typed.getBinDetails(burstAddress);
    await delay(2000);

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
