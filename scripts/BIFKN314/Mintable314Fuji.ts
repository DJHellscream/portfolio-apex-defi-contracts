/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  apexAddress,
  apexFactoryAddress,
  wAVAXAddress,
  wrapperFactoryAddress,
} from "../apexFujiConstants";
import {
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKN314FeeHook,
  BIFKN314FeeHook__factory,
  BIFKN314Mintable,
  BIFKN314Mintable__factory,
  BIFKN314RouterV2,
  BIFKN314RouterV2__factory,
  BIFKN314WrapperFactory,
  BIFKN314WrapperFactory__factory,
  BIFKN314WrapperFactoryV2,
  BIFKN314WrapperFactoryV2__factory,
  BIFKN314WrapperMintable,
  BIFKN314WrapperMintable__factory,
} from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log(
    "========================= SCRIPT START ========================="
  );
  // Deploy BIFKN314Mintable
  const bifkn314Mintable = (await new BIFKN314Mintable__factory(
    owner
  ).deploy()) as BIFKN314Mintable;
  await bifkn314Mintable.waitForDeployment();
  await delay(2000);
  const bifkn314MintableAddress = await bifkn314Mintable.getAddress();
  console.log(
    `bifkn314MintableAddress deployed at: ${bifkn314MintableAddress}`
  );
  // await hre.run("verify:verify", {
  //   address: bifkn314MintableAddress,
  //   constructorArguments: [],
  // });
  // await delay(2000);

  console.log("initializing bifkn314Mintable...");
  await bifkn314Mintable.initializeMintable(
    apexFactoryAddress,
    "Mintable314",
    "M314",
    0,
    0,
    owner.address,
    0,
    0,
    ""
  );
  await delay(2000);

  const bifkn314FactoryV2 = BIFKN314FactoryV2__factory.connect(
    apexFactoryAddress,
    owner
  ) as BIFKN314FactoryV2;

  console.log("adding BIFKN314Mintable to bifkn314FactoryV2...");
  await bifkn314FactoryV2.addBIFKN314(bifkn314MintableAddress);
  await delay(2000);

  console.log("creating fee hook...");
  await bifkn314FactoryV2.createFeeHook(
    bifkn314MintableAddress,
    0,
    30,
    2000,
    8000
  );
  await delay(2000);

  // deploy BIFKN314WrapperMintable
  const bifkn314WrapperMintable = (await new BIFKN314WrapperMintable__factory(
    owner
  ).deploy()) as BIFKN314WrapperMintable;
  await bifkn314WrapperMintable.waitForDeployment();
  await delay(2000);
  const bifkn314WrapperMintableAddress =
    await bifkn314WrapperMintable.getAddress();
  console.log(
    `bifkn314WrapperMintableAddress deployed at: ${bifkn314WrapperMintableAddress}`
  );
  // await hre.run("verify:verify", {
  //   address: bifkn314WrapperMintableAddress,
  //   constructorArguments: [],
  //   force: true,
  // });
  // await delay(2000);

  console.log("setting wrapper factory...");
  await bifkn314WrapperMintable.setWrapperFactory(owner, owner);
  await delay(2000);

  console.log("setting tokens...");
  await bifkn314WrapperMintable.setTokens(apexAddress, bifkn314MintableAddress);
  await delay(2000);

  console.log("updating wrapper factory...");
  await bifkn314WrapperMintable.updateWrapperFactory(wrapperFactoryAddress);
  await delay(2000);

  const bifkn314WrapperFactoryV2 = BIFKN314WrapperFactoryV2__factory.connect(
    apexFactoryAddress,
    owner
  ) as BIFKN314WrapperFactoryV2;

  console.log("changing the minter address to wrapper...");
  await bifkn314Mintable.changeMinter(bifkn314WrapperMintableAddress);
  await delay(2000);

  console.log("adding wrapper...");
  await bifkn314WrapperFactoryV2.addWrapper(bifkn314WrapperMintableAddress);
  await delay(2000);

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
