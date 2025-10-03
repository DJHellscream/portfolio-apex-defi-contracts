/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  apexFactoryAddress,
  wAVAXAddress,
  wrapperFactoryAddress,
} from "../apexAvaxConstants";
import {
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKN314FeeHook,
  BIFKN314FeeHook__factory,
  BIFKN314RouterV2,
  BIFKN314RouterV2__factory,
  BIFKN314WrapperFactory,
  BIFKN314WrapperFactory__factory,
  BIFKN314WrapperFactoryV2,
  BIFKN314WrapperFactoryV2__factory,
} from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log(
    "========================= SCRIPT START ========================="
  );
  // Deploy BIFKN314 and BIFKN314FeeHook
  // const bifkn314Deploy = (await new BIFKN314__factory(
  //   owner
  // ).deploy()) as BIFKN314;
  // await bifkn314Deploy.waitForDeployment();
  // await delay(2000);
  const bifkn314Address = "0xa0DE70C1240f12a15ADA66d408738b21C1Ce0A82"; //await bifkn314Deploy.getAddress();
  console.log(`bifkn314Address deployed at: ${bifkn314Address}`);
  // await hre.run("verify:verify", {
  //   address: bifkn314Address,
  //   constructorArguments: [],
  //   force: true,
  // });
  // await delay(2000);

  // const bifkn314FeeHookDeploy = (await new BIFKN314FeeHook__factory(
  //   owner
  // ).deploy()) as BIFKN314FeeHook;
  // await bifkn314FeeHookDeploy.waitForDeployment();
  // await delay(2000);
  const bifkn314FeeHookAddress = "0xA56b59Edcf91BB5A42E14CBB98b95b83858aC70c"; // await bifkn314FeeHookDeploy.getAddress();
  console.log(`bifkn314FeeHookAddress deployed at: ${bifkn314FeeHookAddress}`);
  // await hre.run("verify:verify", {
  //   address: bifkn314FeeHookAddress,
  //   constructorArguments: [],
  //   force: true,
  // });
  // await delay(2000);

  const bifkn314FactoryV2 = BIFKN314FactoryV2__factory.connect(
    apexFactoryAddress,
    owner
  ) as BIFKN314FactoryV2;

  // Register the new fee hook implementation
  console.log("registering bifkn314FeeHook implementation...");
  await bifkn314FactoryV2.registerFeeHookImplementation(
    0,
    bifkn314FeeHookAddress
  );
  await delay(2000);

  // Register the new bifkn314 implementation
  console.log("registering bifkn314 implementation...");
  await bifkn314FactoryV2.updateImplementation(bifkn314Address);
  await delay(2000);

  const bifkn314WrapperFactory_old = BIFKN314WrapperFactory__factory.connect(
    wrapperFactoryAddress,
    owner
  ) as BIFKN314WrapperFactory;

  const wrapperImplementationAddress =
    await bifkn314WrapperFactory_old.wrapperImplementation();
  console.log(
    `wrapperImplementationAddress deployed at: ${wrapperImplementationAddress}`
  );
  await delay(2000);

  // Deploy the new BIFKN314WrapperFactoryV2
  const BIFKN314WRAPPERFACTORYV2_CONTRACT = await hre.ethers.getContractFactory(
    "BIFKN314WrapperFactoryV2"
  );
  const proxyWrapperFactoryV2 = await hre.upgrades.deployProxy(
    BIFKN314WRAPPERFACTORYV2_CONTRACT,
    [apexFactoryAddress, wrapperImplementationAddress],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await proxyWrapperFactoryV2.waitForDeployment();
  await delay(2000);
  const bifkn314WrapperFactoryV2Address =
    await proxyWrapperFactoryV2.getAddress();
  console.log(
    `BIFKN314WrapperFactoryV2 deployed at: ${bifkn314WrapperFactoryV2Address}`
  );
  // Verify implementation contract
  const bifkn314WrapperFactoryV2ImplAddress =
    await hre.upgrades.erc1967.getImplementationAddress(
      bifkn314WrapperFactoryV2Address
    );
  try {
    await hre.run("verify:verify", {
      address: bifkn314WrapperFactoryV2ImplAddress,
      constructorArguments: [],
      force: true,
    });
    await delay(2000);
  } catch (error) {
    console.error(
      "Verification failed for BIFKN314WrapperFactoryV2 implementation:",
      error
    );
  }

  // Initialize the new BIFKN314WrapperFactoryV2 with the old factory's wrappers
  const bifkn314WrapperFactoryV2 = BIFKN314WrapperFactoryV2__factory.connect(
    bifkn314WrapperFactoryV2Address,
    owner
  ) as BIFKN314WrapperFactoryV2;

  const wrapperAddresses_old =
    await bifkn314WrapperFactory_old.getAllWrappers();
  const wrappersLength_old =
    await bifkn314WrapperFactory_old.allWrappersLength();
  console.log(`wrapperAddresses_old: ${wrapperAddresses_old}`);
  console.log(`wrappersLength_old: ${wrappersLength_old}`);

  await bifkn314WrapperFactoryV2.initializeFromPreviousFactory(
    wrapperFactoryAddress,
    0,
    wrappersLength_old - 1n
  );
  await delay(2000);

  const wrapperAddresses_new = await bifkn314WrapperFactoryV2.getAllWrappers();
  const wrappersLength_new = await bifkn314WrapperFactoryV2.allWrappersLength();
  console.log(`wrapperAddresses_new: ${wrapperAddresses_new}`);
  console.log(`wrappersLength_new: ${wrappersLength_new}`);

  await bifkn314WrapperFactoryV2.unpause();
  await delay(2000);

  // Deploy the new BIFKN314RouterV2
  const bifkn314RouterV2 = (await new BIFKN314RouterV2__factory(owner).deploy(
    wAVAXAddress,
    bifkn314WrapperFactoryV2Address,
    apexFactoryAddress
  )) as BIFKN314RouterV2;
  await bifkn314RouterV2.waitForDeployment();
  const bifkn314RouterV2Address = await bifkn314RouterV2.getAddress();
  console.log(`BIFKN314RouterV2 deployed at: ${bifkn314RouterV2Address}`);
  try {
    await hre.run("verify:verify", {
      address: bifkn314RouterV2Address,
      constructorArguments: [
        wAVAXAddress,
        bifkn314WrapperFactoryV2Address,
        apexFactoryAddress,
      ],
      force: true,
    });
    await delay(2000);
  } catch (error) {
    console.error("Verification failed for BIFKN314RouterV2:", error);
  }

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
