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
} from "../../typechain-types/index";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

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

  const burstFactoryV3 = await hre.ethers.getContractFactory("BurstFactoryV3");
  const burstFactoryUpgrade = await hre.upgrades.upgradeProxy(
    burstFactoryProxyAddress,
    burstFactoryV3
  );
  await burstFactoryUpgrade.waitForDeployment();
  const burstFactoryV3Address = await burstFactoryUpgrade.getAddress();
  console.log(`BurstFactoryV3 deployed at: ${burstFactoryV3Address}`);

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );

  await BIFKNChefV2Typed.grantRole(
    await BIFKNChefV2Typed.MANAGER_ROLE(),
    burstFactoryProxyAddress
  );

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

  await burstFactoryTyped.unpause();

  const curve1 = {
    index: 1,
    style: 1,
    basePriceInAvax: 949, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve2 = {
    index: 2,
    style: 2,
    basePriceInAvax: 892, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve3 = {
    index: 3,
    style: 3,
    basePriceInAvax: 1095, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve4 = {
    index: 4,
    style: 4,
    basePriceInAvax: 918, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve5 = {
    index: 5,
    style: 1,
    basePriceInAvax: 949, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve6 = {
    index: 6,
    style: 2,
    basePriceInAvax: 892, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve7 = {
    index: 7,
    style: 3,
    basePriceInAvax: 1095, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  const curve8 = {
    index: 8,
    style: 4,
    basePriceInAvax: 918, // 1000 = 1 AVAX
    incrementFactor: 20, // 20 = 20%
  };

  await burstFactoryTyped.createCurve(
    curve1.index,
    curve1.style,
    curve1.basePriceInAvax,
    curve1.incrementFactor
  );
  console.log(`Curve 1 created`);

  await burstFactoryTyped.createCurve(
    curve2.index,
    curve2.style,
    curve2.basePriceInAvax,
    curve2.incrementFactor
  );
  console.log(`Curve 2 created`);

  await burstFactoryTyped.createCurve(
    curve3.index,
    curve3.style,
    curve3.basePriceInAvax,
    curve3.incrementFactor
  );
  console.log(`Curve 3 created`);

  await burstFactoryTyped.createCurve(
    curve4.index,
    curve4.style,
    curve4.basePriceInAvax,
    curve4.incrementFactor
  );
  console.log(`Curve 4 created`);

  await burstFactoryTyped.createCurve(
    curve5.index,
    curve5.style,
    curve5.basePriceInAvax,
    curve5.incrementFactor
  );
  console.log(`Curve 5 created`);
  await burstFactoryTyped.createCurve(
    curve6.index,
    curve6.style,
    curve6.basePriceInAvax,
    curve6.incrementFactor
  );
  console.log(`Curve 6 created`);
  await burstFactoryTyped.createCurve(
    curve7.index,
    curve7.style,
    curve7.basePriceInAvax,
    curve7.incrementFactor
  );
  console.log(`Curve 7 created`);
  await burstFactoryTyped.createCurve(
    curve8.index,
    curve8.style,
    curve8.basePriceInAvax,
    curve8.incrementFactor
  );
  console.log(`Curve 8 created`);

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

  console.log("+++++++++++++++++++++++++++++++++++++");
  await burstFactoryTyped.setLaunchFeeAndCreatorRewards(0, 0);
  console.log("Set creator rewards and launch fee to 0");
  console.log("+++++++++++++++++++++++++++++++++++++");

  const curves = [1, 2, 3, 4, 5, 6, 7, 8]; // Curve indexes
  for (const curveIndex of curves) {
    const curve1Avax = await burstFactoryTyped.curvesV2(curveIndex);
    console.log(
      `Curve ${curveIndex}: ${hre.ethers.formatEther(curve1Avax.avaxAtLaunch)}`
    );
    console.log(
      `Curve Details ${curveIndex}: ${
        (await burstFactoryTyped.getCurve(curveIndex)).binStepScaleFactor
      }`
    );
  }
  console.log("-----------------------------------");
  console.log("-----------------------------------");
  const allCurves = await burstFactoryTyped.getAllCurves();
  console.log("allCurves: ", allCurves);
  return;
  for (const curveIndex of curves) {
    console.log(`Deploying Burst Token for Curve Index: ${curveIndex}`);

    const allocations = dexAllocations[curveIndex - 1];

    await burstFactoryTyped.burstToken(
      `BURST-${curveIndex}`, // Unique name for each token
      `BURST${curveIndex}`, // Unique symbol
      hre.ethers.parseEther("100000"), // Total supply
      0, // No trading fee
      "", // No metadata URI
      curveIndex,
      allocations
    );

    const burstAddress = await burstFactoryTyped.allTokens(
      (await burstFactoryTyped.allTokensLength()) - 1n
    );

    console.log(`Burst Token deployed at: ${burstAddress}`);

    const amountToBuy =
      curveIndex == 1
        ? hre.ethers.parseEther("30")
        : hre.ethers.parseEther("30");

    // Perform a buy operation with 1 AVAX
    await burstFactoryTyped.connect(owner).buy(burstAddress, 0, {
      value: amountToBuy,
    });

    // Check the balance of the owner and the factory
    const burst = BurstToken__factory.connect(burstAddress, owner);
    const balance = await burst.balanceOf(owner.address);
    const balanceFactory = await burst.balanceOf(burstFactoryProxyAddress);

    console.log(`Burst Token balance: ${hre.ethers.formatEther(balance)}`);
    console.log(
      `Burst Factory balance: ${hre.ethers.formatEther(balanceFactory)}`
    );

    const total = balance + balanceFactory;
    console.log(`Total balance: ${hre.ethers.formatEther(total)}`);
    console.log(
      `Total Supply: ${hre.ethers.formatEther(await burst.totalSupply())}`
    );

    // Get bin details for the token
    const binDetailsBuy = await burstFactoryTyped.getBinDetails(burstAddress);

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

  const token0Address = await burstFactoryTyped.allTokens(0);

  if ((await burstFactoryTyped.tokens(token0Address)).hasLaunched) {
    // Deposit tokens into the Burst Distributor
    const burstDistributorAddress = await burstFactoryTyped.tokenToNursery(
      token0Address
    );
    console.log(`Burst Distributor deployed at: ${burstDistributorAddress}`);

    const burstDistributorTyped = BurstDistributor__factory.connect(
      burstDistributorAddress,
      owner
    ) as BurstDistributor;

    const token0 = (await BurstToken__factory.connect(
      token0Address,
      owner
    )) as BurstToken;

    const token0Balance = await token0.balanceOf(owner.address);
    console.log(
      `Owner Token 0 balance: ${hre.ethers.formatEther(token0Balance)}`
    );
    await token0.approve(burstDistributorAddress, token0Balance);
    await burstDistributorTyped.connect(owner).deposit(token0Balance);

    const depositedAmount = await burstDistributorTyped.shares(owner.address);
    console.log(
      `Deposited amount: ${hre.ethers.formatEther(depositedAmount.amount)}`
    );
    const token0BalanceAfterDeposit = await token0.balanceOf(owner.address);
    console.log(
      `Owner Token 0 balance after deposit: ${hre.ethers.formatEther(
        token0BalanceAfterDeposit
      )}`
    );

    console.log(
      "Current epoch:",
      await burstDistributorTyped.getCurrentEpoch()
    );
    // Mine some blocks
    await time.increase(time.duration.days(1));

    console.log(
      "Current epoch:",
      await burstDistributorTyped.getCurrentEpoch()
    );

    console.log(
      "Total LP Rewards:",
      await burstDistributorTyped.totalBurstLPRewards()
    );

    const shares = await burstDistributorTyped.shares(owner.address);
    console.log(`Shares: ${shares.amount}`);
    const pendingRewards = await burstDistributorTyped.getPendingRewards(
      owner.address
    );
    console.log(`Pending rewards: ${hre.ethers.formatEther(pendingRewards)}`);

    // Claim rewards
    await burstDistributorTyped.connect(owner).claimRewards();

    const token0LPAddress = await token0.liquidityToken();
    const token0LP = await BIFKN314LP__factory.connect(token0LPAddress, owner);
    const token0BalanceAfter = await token0LP.balanceOf(owner.address);
    console.log(
      `Owner Token 0 LP balance after claiming: ${hre.ethers.formatEther(
        token0BalanceAfter
      )}`
    );
  }

  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
