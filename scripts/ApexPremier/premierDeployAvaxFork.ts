/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  ApexPremier,
  ApexPremier__factory,
  ApexPremierAccess,
  ApexPremierAccess__factory,
  ApexPremierDistributor,
  ApexPremierDistributor__factory,
  ApexPremierFactory,
  ApexPremierFactory__factory,
  ApexPremierLiquidityManager,
  ApexPremierLiquidityManager__factory,
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
} from "../../typechain-types";
import {
  apexFactoryAddress,
  xApexStakingAddress,
  apexTreasuryWallet,
  bifknChefAddress,
  pangolinRouter,
  pharaohRouter,
  traderJoeRouter,
  wrapperFactoryAddress,
} from "../apexAvaxConstants";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  let deadAddress = "0x000000000000000000000000000000000000dEaD";
  let zeroAddress = "0x0000000000000000000000000000000000000000";
  let tradingFees = 100; // 1%
  let maxWalletPercent = 0;
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const chainId = await hre.ethers.provider.getNetwork().then((n) => n.chainId);
  console.log("Chain ID:", chainId);
  console.log("Deploying contracts with the account:", owner.address);

  const initialBlock = await hre.ethers.provider.getBlockNumber();
  console.log("Initial Block:", initialBlock);

  //================================================================
  // Deploy ApexPremierAccess
  const adminAccess = (await new ApexPremierAccess__factory(
    owner
  ).deploy()) as ApexPremierAccess;
  await adminAccess.waitForDeployment();
  const adminAccessAddress = await adminAccess.getAddress();
  console.log(`ApexPremierAccess deployed at: ${adminAccessAddress}`);
  await delay(2000);

  // Deploy ApexPremierDistributor
  const distributorImplementation = (await new ApexPremierDistributor__factory(
    owner
  ).deploy()) as ApexPremierDistributor;
  await distributorImplementation.waitForDeployment();
  const distributorImplementationAddress =
    await distributorImplementation.getAddress();
  console.log(
    `ApexPremierDistributor deployed at: ${distributorImplementationAddress}`
  );
  await delay(2000);

  // Deploy ApexPremierLiquidityManager
  const liquidityManager = (await new ApexPremierLiquidityManager__factory(
    owner
  ).deploy(
    adminAccess,
    bifknChefAddress,
    wrapperFactoryAddress,
    distributorImplementation,
    traderJoeRouter,
    pharaohRouter,
    pangolinRouter
  )) as ApexPremierLiquidityManager;
  await liquidityManager.waitForDeployment();
  const liquidityManagerAddress = await liquidityManager.getAddress();
  console.log(
    `ApexPremierLiquidityManager deployed at: ${liquidityManagerAddress}`
  );
  await delay(2000);

  // Deploy ApexPremier
  const apexPremier = (await new ApexPremier__factory(
    owner
  ).deploy()) as ApexPremier;
  await apexPremier.waitForDeployment();
  const apexPremierAddress = await apexPremier.getAddress();
  console.log(`ApexPremier deployed at: ${apexPremierAddress}`);
  await delay(2000);

  // Deploy ApexPremierFactory (UUPS)
  const APEXPREMIERFACTORY_CONTRACT = await hre.ethers.getContractFactory(
    "ApexPremierFactory"
  );
  const apexPremierFactoryProxy = await hre.upgrades.deployProxy(
    APEXPREMIERFACTORY_CONTRACT,
    [
      xApexStakingAddress,
      apexTreasuryWallet,
      apexPremierAddress,
      adminAccessAddress,
    ],
    { kind: "uups", initializer: "initialize" }
  );
  await apexPremierFactoryProxy.waitForDeployment();
  const apexPremierFactoryProxyAddress =
    await apexPremierFactoryProxy.getAddress();
  console.log(
    `ApexPremierFactoryProxy deployed at: ${apexPremierFactoryProxyAddress}`
  );
  await delay(2000);

  // Cast the deployed proxy to the correct type
  const apexPremierFactoryTyped = ApexPremierFactory__factory.connect(
    apexPremierFactoryProxyAddress,
    owner
  ) as ApexPremierFactory;

  const bifkn314FactoryTyped = BIFKN314FactoryV2__factory.connect(
    apexFactoryAddress,
    owner
  ) as BIFKN314FactoryV2;

  console.log("Deploying BIFKN314");
  await bifkn314FactoryTyped.deployBIFKN314(
    "Apex Premier Token",
    "APPT",
    hre.ethers.parseEther("1000000"),
    owner.address,
    tradingFees,
    maxWalletPercent,
    "",
    { value: hre.ethers.parseEther("1") }
  );

  console.log("Getting BIFKN314 address");
  await delay(2000);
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
    owner
  ) as BIFKN314;
  await appToken.addLiquidity(
    hre.ethers.parseEther("500000"),
    owner.address,
    deadline,
    { value: hre.ethers.parseEther("100") }
  );
  console.log("Added liquidity to BIFKN314");
  await delay(3000);

  await apexPremierFactoryTyped.deployApexPremier(
    apexPremierTokenAddress,
    "Sample Premier",
    owner.address
  );
  console.log("Deployed Apex Premier");
  await delay(2000);

  const premierAddress = await apexPremierFactoryTyped.allApexPremier(
    (await apexPremierFactoryTyped.getAllPremierLength()) - 1n
  );
  console.log(`Apex Premier deployed at: ${premierAddress}`);
  await delay(2000);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
