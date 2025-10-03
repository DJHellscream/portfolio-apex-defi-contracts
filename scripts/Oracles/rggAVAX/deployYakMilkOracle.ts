import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { RggAvaxOracle } from "../../../typechain-types";
import { RggAvaxOracle__factory } from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Oracle configuration - Update these for your specific deployment
const ORACLE_CONFIG = {
  // Avalanche Mainnet addresses
  AVAX_USD_ORACLE: "0x0A77230d17318075983913bC2145DB16C7366156", // AVAX/USD Chainlink feed
  RGG_AVAX_TOKEN: "0x46520834D24FBF4e556576a8BB29eB8500378561", // rggAVAX token contract address
  GG_AVAX_VAULT: "0xA25EaF2906FA1a3a13EdAc9B9657108Af7B703e3", // ggAVAX vault contract address
  DESCRIPTION: "rggAVAX / USD", // Oracle description
  OWNER: "0x395fAD634D6Ada5E00f2424D9deB3f8602943510", // Oracle owner address
};

async function main() {
  const [deployer]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying rggAvaxOracle with the account:", deployer.address);
  console.log(
    "Account balance:",
    hre.ethers.formatEther(
      await hre.ethers.provider.getBalance(deployer.address)
    )
  );

  // Validate addresses
  if (!hre.ethers.isAddress(ORACLE_CONFIG.AVAX_USD_ORACLE)) {
    throw new Error("Invalid AVAX/USD oracle address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.RGG_AVAX_TOKEN)) {
    throw new Error("Invalid rggAVAX token address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.GG_AVAX_VAULT)) {
    throw new Error("Invalid ggAVAX vault address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.OWNER)) {
    throw new Error("Invalid owner address");
  }

  console.log("\nDeployment Configuration:");
  console.log("- AVAX/USD Oracle:", ORACLE_CONFIG.AVAX_USD_ORACLE);
  console.log("- rggAVAX Token:", ORACLE_CONFIG.RGG_AVAX_TOKEN);
  console.log("- ggAVAX Vault:", ORACLE_CONFIG.GG_AVAX_VAULT);
  console.log("- Description:", ORACLE_CONFIG.DESCRIPTION);
  console.log("- Owner:", ORACLE_CONFIG.OWNER);
  console.log(
    "- Calculation: (ggAVAX/AVAX rate) × (rggAVAX/ggAVAX rate) × (AVAX/USD price)"
  );

  // Deploy rggAvaxOracle
  console.log("\nDeploying rggAvaxOracle...");
  const rggAvaxOracle = (await new RggAvaxOracle__factory(deployer).deploy(
    ORACLE_CONFIG.AVAX_USD_ORACLE,
    ORACLE_CONFIG.RGG_AVAX_TOKEN,
    ORACLE_CONFIG.GG_AVAX_VAULT,
    ORACLE_CONFIG.DESCRIPTION,
    ORACLE_CONFIG.OWNER
  )) as RggAvaxOracle;

  await rggAvaxOracle.waitForDeployment();
  const rggAvaxOracleAddress = await rggAvaxOracle.getAddress();

  console.log(`✅ rggAvaxOracle deployed at: ${rggAvaxOracleAddress}`);

  // Wait for block confirmations before verification
  console.log("⏳ Waiting for block confirmations...");
  await delay(15000);

  // Verify the contract
  console.log("🔍 Verifying contract on explorer...");
  try {
    await hre.run("verify:verify", {
      address: rggAvaxOracleAddress,
      constructorArguments: [
        ORACLE_CONFIG.AVAX_USD_ORACLE,
        ORACLE_CONFIG.RGG_AVAX_TOKEN,
        ORACLE_CONFIG.GG_AVAX_VAULT,
        ORACLE_CONFIG.DESCRIPTION,
        ORACLE_CONFIG.OWNER,
      ],
    });
    console.log("✅ Contract verified successfully!");
  } catch (error) {
    console.log("❌ Verification failed:", error);
  }

  await delay(5000);

  // Test the oracle
  console.log("\n🧪 Testing oracle functionality...");
  try {
    const decimals = await rggAvaxOracle.decimals();
    const description = await rggAvaxOracle.description();
    const version = await rggAvaxOracle.version();
    const currentRate = await rggAvaxOracle.getCurrentRate();
    const ggAvaxRate = await rggAvaxOracle.getGgAvaxRate();

    console.log("- Decimals:", decimals.toString());
    console.log("- Description:", description);
    console.log("- Version:", version.toString());
    console.log("- rggAVAX/ggAVAX Rate:", hre.ethers.formatEther(currentRate));
    console.log("- ggAVAX/AVAX Rate:", hre.ethers.formatEther(ggAvaxRate));

    // Get latest price
    const latestRoundData = await rggAvaxOracle.latestRoundData();
    console.log(
      "- Latest Price:",
      hre.ethers.formatUnits(latestRoundData.answer, decimals),
      "USD"
    );
    console.log(
      "- Last Updated:",
      new Date(Number(latestRoundData.updatedAt) * 1000).toISOString()
    );

    console.log("✅ Oracle is functioning correctly!");
  } catch (error) {
    console.log("❌ Oracle test failed:", error);
  }

  // Summary
  console.log("\n📋 Deployment Summary:");
  console.log("=====================================");
  console.log(`Contract Address: ${rggAvaxOracleAddress}`);
  console.log(`Network: ${hre.network.name}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Description: ${ORACLE_CONFIG.DESCRIPTION}`);
  console.log(`Owner: ${ORACLE_CONFIG.OWNER}`);
  console.log(`Token Type: Multi-Rate (ggAVAX vault + rggAVAX token)`);
  console.log("=====================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
