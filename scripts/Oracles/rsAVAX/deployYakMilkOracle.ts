import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { RsAvaxOracle } from "../../../typechain-types";
import { RsAvaxOracle__factory } from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Oracle configuration - Update these for your specific deployment
const ORACLE_CONFIG = {
  // Avalanche Mainnet addresses
  SAVAX_USD_ORACLE: "0x2854Ca10a54800e15A2a25cFa52567166434Ff0a", // sAVAX/USD Chainlink feed
  RSAVAX_TOKEN: "0xA8d0c29cF475dD91Fe043D376bEFDDeEC2d2e24A", // rsAVAX token contract
  DESCRIPTION: "rsAVAX / USD", // Oracle description
  OWNER: "0x395fAD634D6Ada5E00f2424D9deB3f8602943510", // Oracle owner address
};

async function main() {
  const [deployer]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying RsAvaxOracle with the account:", deployer.address);
  console.log(
    "Account balance:",
    hre.ethers.formatEther(
      await hre.ethers.provider.getBalance(deployer.address)
    )
  );

  // Validate addresses
  if (!hre.ethers.isAddress(ORACLE_CONFIG.SAVAX_USD_ORACLE)) {
    throw new Error("Invalid underlying oracle address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.RSAVAX_TOKEN)) {
    throw new Error("Invalid RsAvax token address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.OWNER)) {
    throw new Error("Invalid owner address");
  }

  console.log("\nDeployment Configuration:");
  console.log("- Underlying Oracle:", ORACLE_CONFIG.SAVAX_USD_ORACLE);
  console.log("- Yak Milk Token:", ORACLE_CONFIG.RSAVAX_TOKEN);
  console.log("- Description:", ORACLE_CONFIG.DESCRIPTION);
  console.log("- Owner:", ORACLE_CONFIG.OWNER);

  // Deploy RsAvaxOracle
  console.log("\nDeploying RsAvaxOracle...");
  const rsAvaxOracle = (await new RsAvaxOracle__factory(deployer).deploy(
    ORACLE_CONFIG.SAVAX_USD_ORACLE,
    ORACLE_CONFIG.RSAVAX_TOKEN,
    ORACLE_CONFIG.DESCRIPTION,
    ORACLE_CONFIG.OWNER
  )) as RsAvaxOracle;

  await rsAvaxOracle.waitForDeployment();
  const rsAvaxOracleAddress = await rsAvaxOracle.getAddress();

  console.log(`✅ RsAvaxOracle deployed at: ${rsAvaxOracleAddress}`);

  // Wait for block confirmations before verification
  console.log("⏳ Waiting for block confirmations...");
  await delay(15000);

  // Verify the contract
  console.log("🔍 Verifying contract on explorer...");
  try {
    await hre.run("verify:verify", {
      address: rsAvaxOracleAddress,
      constructorArguments: [
        ORACLE_CONFIG.SAVAX_USD_ORACLE,
        ORACLE_CONFIG.RSAVAX_TOKEN,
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
    const decimals = await rsAvaxOracle.decimals();
    const description = await rsAvaxOracle.description();
    const version = await rsAvaxOracle.version();
    const currentRate = await rsAvaxOracle.getCurrentRate();

    console.log("- Decimals:", decimals.toString());
    console.log("- Description:", description);
    console.log("- Version:", version.toString());
    console.log("- Current Rate:", hre.ethers.formatEther(currentRate));

    // Get latest price
    const latestRoundData = await rsAvaxOracle.latestRoundData();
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
  console.log(`Contract Address: ${rsAvaxOracleAddress}`);
  console.log(`Network: ${hre.network.name}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Description: ${ORACLE_CONFIG.DESCRIPTION}`);
  console.log(`Owner: ${ORACLE_CONFIG.OWNER}`);
  console.log("=====================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
