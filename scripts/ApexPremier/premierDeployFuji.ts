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
  ApexPremierLiquidityManager,
  ApexPremierLiquidityManager__factory,
} from "../../typechain-types";
import {
  apexLaunchFeeWallet,
  apexRevenueWallet,
  bifknChefAddress,
  pangolinRouter,
  pharaohRouter,
  traderJoeRouter,
  wrapperFactoryAddress,
} from "../apexFujiConstants";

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
  await hre.run("verify:verify", {
    address: adminAccessAddress,
    constructorArguments: [],
  });
  await delay(15000);

  // // Deploy ApexPremierDistributor
  // const distributorImplementation = (await new ApexPremierDistributor__factory(
  //   owner
  // ).deploy()) as ApexPremierDistributor;
  // await distributorImplementation.waitForDeployment();
  // const distributorImplementationAddress =
  //   await distributorImplementation.getAddress();
  // console.log(
  //   `ApexPremierDistributor deployed at: ${distributorImplementationAddress}`
  // );
  // await delay(2000);
  // await hre.run("verify:verify", {
  //   address: distributorImplementationAddress,
  //   constructorArguments: [],
  // });
  // await delay(5000);

  // // Deploy ApexPremierLiquidityManager
  // const liquidityManager = (await new ApexPremierLiquidityManager__factory(
  //   owner
  // ).deploy(
  //   adminAccess,
  //   bifknChefAddress,
  //   wrapperFactoryAddress,
  //   distributorImplementation,
  //   traderJoeRouter,
  //   pharaohRouter,
  //   pangolinRouter
  // )) as ApexPremierLiquidityManager;
  // await liquidityManager.waitForDeployment();
  // const liquidityManagerAddress = await liquidityManager.getAddress();
  // console.log(
  //   `ApexPremierLiquidityManager deployed at: ${liquidityManagerAddress}`
  // );
  // await delay(2000);
  // await hre.run("verify:verify", {
  //   address: liquidityManagerAddress,
  //   constructorArguments: [
  //     adminAccessAddress,
  //     bifknChefAddress,
  //     wrapperFactoryAddress,
  //     distributorImplementationAddress,
  //     traderJoeRouter,
  //     pharaohRouter,
  //     pangolinRouter,
  //   ],
  // });
  // await delay(5000);

  // Deploy ApexPremier
  const apexPremier = (await new ApexPremier__factory(
    owner
  ).deploy()) as ApexPremier;
  await apexPremier.waitForDeployment();
  const apexPremierAddress = await apexPremier.getAddress();
  console.log(`ApexPremier deployed at: ${apexPremierAddress}`);
  await delay(2000);
  await hre.run("verify:verify", {
    address: apexPremierAddress,
    constructorArguments: [],
  });
  await delay(15000);

  // Deploy ApexPremierFactory (UUPS)
  const APEXPREMIERFACTORY_CONTRACT = await hre.ethers.getContractFactory(
    "ApexPremierFactory"
  );
  const apexPremierFactoryProxy = await hre.upgrades.deployProxy(
    APEXPREMIERFACTORY_CONTRACT,
    [
      apexRevenueWallet,
      apexLaunchFeeWallet,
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
  // Verify BIFKN314FactoryV2 implementation contract
  const apexPremierFactoryImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      apexPremierFactoryProxyAddress
    );
  await hre.run("verify:verify", {
    address: apexPremierFactoryImplAddress,
    constructorArguments: [],
  });
  await delay(15000);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
