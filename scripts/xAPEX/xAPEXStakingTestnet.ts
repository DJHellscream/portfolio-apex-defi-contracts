import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await ethers.getSigners();
  console.log("Deploying contracts with the account: ", owner.address);

  const xApex = "0xaEdD329555782f5b13332148B800BDc1d8D67E1F";

  // Deploy BurstFactory (UUPS)
  const APEX_VAULT_STAKING_CONTRACT = await hre.ethers.getContractFactory(
    "xAPEXStaking"
  );
  const apexVaultStakingProxy = await hre.upgrades.deployProxy(
    APEX_VAULT_STAKING_CONTRACT,
    [xApex],
    {
      kind: "uups",
      initializer: "initialize",
    }
  );
  await apexVaultStakingProxy.waitForDeployment();
  const apexVaultStakingProxyAddress = await apexVaultStakingProxy.getAddress();
  console.log(
    `ApexVaultStakingProxy deployed at: ${apexVaultStakingProxyAddress}`
  );
  await delay(5000);

  // Verify BIFKN314
  console.log('Verifying xAPEXStaking contract...');
  await hre.run("verify:verify", {
    address: apexVaultStakingProxyAddress,
    constructorArguments: [],
  });
  await delay(5000);

  console.log('Deployment completed!');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
