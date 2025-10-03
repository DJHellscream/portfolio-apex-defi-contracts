import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const bifknV2Address = "0xED9E142A9601b023eD1783eFE8653337AeBcF9Ab";
  console.log("Deploying contracts with the account:", owner.address);

  //   const bifknV2 = (await new BIFKNV2__factory(owner).deploy()) as BIFKNV2;
  //   await bifknV2.waitForDeployment();
  //   await delay(60000);
  //   const bifknV2Address = await bifknV2.getAddress();
  //   console.log(`bifknV2 deployed at: ${bifknV2Address}`);
  //   // Verify BurstDistributor implementation contract
  //   await hre.run("verify:verify", {
  //     address: bifknV2Address,
  //     constructorArguments: [],
  //   });
  //   await delay(5000);

  const MASTER_CONTRACT = await hre.ethers.getContractFactory("Master");
  console.log("Deploying Master contract...");
  const masterProxy = await hre.upgrades.deployProxy(MASTER_CONTRACT, [], {
    kind: "uups",
    initializer: "initialize",
  });
  await masterProxy.waitForDeployment();
  const masterProxyAddress = await masterProxy.getAddress();
  console.log(`masterProxy deployed at: ${masterProxyAddress}`);
  await delay(60000); // This is a wait of 60 seconds

  // Verify BurstFactory implementation contract
  const masterImplAddress = await hre.upgrades.erc1967.getImplementationAddress(
    masterProxyAddress
  );
  await hre.run("verify:verify", {
    address: masterImplAddress,
    constructorArguments: [],
  });
  await delay(5000);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
