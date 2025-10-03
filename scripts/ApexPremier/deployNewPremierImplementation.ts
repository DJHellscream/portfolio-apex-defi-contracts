import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  ApexPremier,
  ApexPremierFactory,
  ApexPremierFactory__factory,
} from "../../typechain-types";
import { ApexPremier__factory } from "../../typechain-types";
import { apexPremierFactoryAddress } from "../apexAvaxConstants";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  // Deploy ApexPremier
  const apexPremier = (await new ApexPremier__factory(
    owner
  ).deploy()) as ApexPremier;
  await apexPremier.waitForDeployment();
  const apexPremierAddress = await apexPremier.getAddress();
  console.log(`ApexPremier deployed at: ${apexPremierAddress}`);
  await delay(15000);

  await hre.run("verify:verify", {
    address: apexPremierAddress,
    constructorArguments: [],
  });
  await delay(5000);

  const apexPremierFactory = ApexPremierFactory__factory.connect(
    apexPremierFactoryAddress,
    owner
  ) as ApexPremierFactory;

  await apexPremierFactory.updateApexPremier(apexPremierAddress);
  console.log(`ApexPremierFactory updated to new implementation`);
  await delay(3000);

  // // get all premier addresses and remove them from the factory
  // const premierAddresses = await apexPremierFactory.getAllPremier();
  // for (const premierAddress of premierAddresses) {
  //   await apexPremierFactory.removePremier(premierAddress);
  //   await delay(3000);
  // }
  // console.log(`All premier addresses removed from the factory`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
