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
  BurstDistributorV2__factory,
  BurstDistributorV2,
} from "../../../typechain-types/index";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  // THESE ARE FUJI TESTNET ADDRESSES CURRENTLY

  console.log("Deploying contracts with the account:", owner.address);

  const apexFeeWallet = "0x78d4bc2aaac565e7b96ab6607563a1403e508b49";
  console.log(`APEX Fee Wallet: ${apexFeeWallet}`);

  const bifkn314Factory_old = "0x4d01261dEB19738D31B733B69372aBeffBa74D1C";
  console.log(`BIFKN314Factory old: ${bifkn314Factory_old}`);

  const apexBuyBackAndBurnWallet = "0x305e00C6C4e7FfDe0c72ce7A95A22eb025f1feBE";
  console.log(`APEX BuyBackAndBurn Wallet: ${apexBuyBackAndBurnWallet}`);

  const apexAddress = "0x22691Afb64614CFc5c4d8D22d2da3460Edb99f25";
  console.log(`APEX deployed at: ${apexAddress}`);

  const bifknChefAddress = "0x57DDF60982a7168eF8D34Bd940375ec555F52aD0";
  console.log(`BIFKNChefV2 deployed at: ${bifknChefAddress}`);

  const traderJoeRouter = "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901";
  console.log(`TraderJoe Router: ${traderJoeRouter}`);

  const pharaohRouter = "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901";
  console.log(`Pharaoh Router: ${pharaohRouter}`);

  const pangolinRouter = "0xd7f655E3376cE2D7A2b08fF01Eb3B1023191A901";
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
  await delay(5000);

  // Verify BurstToken
  await hre.run("verify:verify", {
    address: burstTokenAddress,
    constructorArguments: [],
  });
  await delay(5000);

  // Deploy BIFKN314
  const bifkn314 = (await new BIFKN314__factory(owner).deploy()) as BIFKN314;
  bifkn314.waitForDeployment();
  const bifkn314Address = await bifkn314.getAddress();
  console.log(`BIFKN314 deployed at: ${bifkn314Address}`);
  await delay(5000);

  // Verify BIFKN314
  await hre.run("verify:verify", {
    address: bifkn314Address,
    constructorArguments: [],
  });

  // Deploy DistributorV2
  const distributor = (await new BurstDistributorV2__factory(
    owner
  ).deploy()) as BurstDistributorV2;
  distributor.waitForDeployment();
  const distributorAddress = await distributor.getAddress();
  console.log(`Distributor deployed at: ${distributorAddress}`);

  // Verify BIFKN314
  await hre.run("verify:verify", {
    address: distributorAddress,
    constructorArguments: [],
  });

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
  await delay(5000);

  // Verify BIFKN314FactoryV2 implementation contract
  const bifkn314FactoryV2ImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      bifkn314FactoryV2ProxyAddress
    );
  await hre.run("verify:verify", {
    address: bifkn314FactoryV2ImplAddress,
    constructorArguments: [],
  });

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
  await delay(5000);

  // Verify BurstFactory implementation contract
  const burstFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      burstFactoryProxyAddress
    );
  await hre.run("verify:verify", {
    address: burstFactoryImplAddress,
    constructorArguments: [],
  });
  await delay(5000);
  //==========================================================

  // Cast the deployed proxy to the correct type
  const bifkn314FactoryV2Typed = BIFKN314FactoryV2__factory.connect(
    bifkn314FactoryV2ProxyAddress,
    owner
  ) as BIFKN314FactoryV2;

  const BIFKNChefV2Typed = BIFKNChefV2__factory.connect(
    bifknChefAddress,
    owner
  ) as BIFKNChefV2;

  const burstFactoryTyped = BurstFactory__factory.connect(
    burstFactoryProxyAddress,
    owner
  ) as BurstFactory;

  await bifkn314FactoryV2Typed.grantRole(
    await bifkn314FactoryV2Typed.BURST_DEPLOYER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(5000);
  console.log(
    `BIFKN314Factory BURST_DEPLOYER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  await BIFKNChefV2Typed.grantRole(
    await BIFKNChefV2Typed.MANAGER_ROLE(),
    burstFactoryProxyAddress
  );
  await delay(5000);
  console.log(
    `BIFKNCHEF MANAGER_ROLE granted to BurstFactory: ${burstFactoryProxyAddress}`
  );

  const bifkn314FactoryTyped = BIFKN314Factory__factory.connect(
    bifkn314Factory_old,
    owner
  ) as BIFKN314Factory;

  const tokenLength: number = Number(
    await bifkn314FactoryTyped.allTokensLength()
  );
  const batchSize = 50;

  console.log(`Token length: ${tokenLength}`);
  // Iterate through tokens in batches of 50
  for (let i = 0; i < tokenLength; i += batchSize) {
    const end = Math.min(i + batchSize, tokenLength); // Calculate end correctly

    console.log(`Processing tokens from index ${i} to ${end - 1}`);

    // Initialize BIFKN314Factory for the current batch
    await bifkn314FactoryV2Typed.initializeFromPreviousFactory(
      bifkn314Factory_old,
      i,
      end - 1 // Use `end - 1` to avoid duplication of indexes
    );

    console.log(
      `BIFKN314Factory initialized from previous factory for tokens ${i} to ${
        end - 1
      }`
    );

    await delay(5000); // Optional delay between batches
  }

  // Set feeTo
  await bifkn314FactoryV2Typed.setFeeTo(apexFeeWallet);
  console.log(`BIFKN314Factory FeeTo set to: ${apexFeeWallet}`);
  await delay(5000);

  // Set feeTo
  await burstFactoryTyped.setFeeTo(apexFeeWallet);
  console.log(`BurstFactory FeeTo set to: ${apexFeeWallet}`);
  await delay(5000);

  // Set launchFeeTo
  await burstFactoryTyped.setLaunchFeeTo(apexBuyBackAndBurnWallet);
  console.log(`BurstFactory LaunchFeeTo set to: ${apexBuyBackAndBurnWallet}`);
  await delay(5000);

  await burstFactoryTyped.setCreatorRewards(0);
  console.log(`Creator rewards set to 0`);
  await delay(5000);

  await burstFactoryTyped.setLaunchFee(0);
  console.log(`Launch fee set to 0`);
  await delay(5000);

  await burstFactoryTyped.createCurve(
    1,
    [
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
      "500",
    ],
    1,
    5
  );
  await delay(5000);
  console.log(`Curve 1 created`);

  await burstFactoryTyped.createCurve(
    2,
    [
      "300",
      "325",
      "350",
      "375",
      "400",
      "425",
      "450",
      "475",
      "500",
      "530",
      "550",
      "580",
      "600",
      "630",
      "650",
      "680",
      "700",
      "730",
      "750",
    ],
    1,
    5
  );
  await delay(5000);
  console.log(`Curve 2 created`);

  await burstFactoryTyped.createCurve(
    3,
    [
      "750",
      "730",
      "700",
      "680",
      "650",
      "630",
      "600",
      "580",
      "550",
      "530",
      "500",
      "475",
      "450",
      "425",
      "400",
      "375",
      "350",
      "325",
      "300",
    ],
    1,
    5
  );
  await delay(5000);
  console.log(`Curve 3 created`);

  await burstFactoryTyped.createCurve(
    4,
    [
      "240",
      "290",
      "340",
      "390",
      "440",
      "490",
      "540",
      "590",
      "640",
      "680",
      "720",
      "680",
      "640",
      "590",
      "540",
      "490",
      "440",
      "390",
      "340",
      "290",
      "240",
    ],
    1,
    5
  );
  await delay(5000);
  console.log(`Curve 4 created`);

  //==========================================================
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
