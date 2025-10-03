import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { RBTCbOracle } from "../../../typechain-types";
import { RBTCbOracle__factory } from "../../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Oracle configuration - Update these for your specific deployment
const ORACLE_CONFIG = {
  // Avalanche Mainnet addresses
  USD_ORACLE: "0x2779D32d5166BAaa2B2b658333bA7e6Ec0C65743", // sAVAX/USD Chainlink feed
  YAK_MILK_TOKEN: "0x4CDF59d0ed892AF5eBdbF5fBD73A3D1406098FF4", // rBTCb token contract
  DESCRIPTION: "rBTC.b / USD", // Oracle description
  OWNER: "0x395fAD634D6Ada5E00f2424D9deB3f8602943510", // Oracle owner address
};

async function main() {
  const [deployer]: SignerWithAddress[] = await hre.ethers.getSigners();

  console.log("Deploying YakMilkOracle with the account:", deployer.address);
  console.log(
    "Account balance:",
    hre.ethers.formatEther(
      await hre.ethers.provider.getBalance(deployer.address)
    )
  );

  // Validate addresses
  if (!hre.ethers.isAddress(ORACLE_CONFIG.USD_ORACLE)) {
    throw new Error("Invalid underlying oracle address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.YAK_MILK_TOKEN)) {
    throw new Error("Invalid Yak Milk token address");
  }
  if (!hre.ethers.isAddress(ORACLE_CONFIG.OWNER)) {
    throw new Error("Invalid owner address");
  }

  console.log("\nDeployment Configuration:");
  console.log("- Underlying Oracle:", ORACLE_CONFIG.USD_ORACLE);
  console.log("- Yak Milk Token:", ORACLE_CONFIG.YAK_MILK_TOKEN);
  console.log("- Description:", ORACLE_CONFIG.DESCRIPTION);
  console.log("- Owner:", ORACLE_CONFIG.OWNER);

  // Deploy RBTCbOracle
  console.log("\nDeploying RBTCbOracle...");
  const rbtcbOracle = (await new RBTCbOracle__factory(deployer).deploy(
    ORACLE_CONFIG.USD_ORACLE,
    ORACLE_CONFIG.YAK_MILK_TOKEN,
    ORACLE_CONFIG.DESCRIPTION,
    ORACLE_CONFIG.OWNER
  )) as RBTCbOracle;

  await rbtcbOracle.waitForDeployment();
  const rbtcbOracleAddress = await rbtcbOracle.getAddress();

  console.log(`✅ RBTCbOracle deployed at: ${rbtcbOracleAddress}`);

  // Wait for block confirmations before verification
  console.log("⏳ Waiting for block confirmations...");
  await delay(15000);

  // Verify the contract
  console.log("🔍 Verifying contract on explorer...");
  try {
    await hre.run("verify:verify", {
      address: rbtcbOracleAddress,
      constructorArguments: [
        ORACLE_CONFIG.USD_ORACLE,
        ORACLE_CONFIG.YAK_MILK_TOKEN,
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
    const decimals = await rbtcbOracle.decimals();
    const description = await rbtcbOracle.description();
    const version = await rbtcbOracle.version();
    const currentRate = await rbtcbOracle.getCurrentRate();

    console.log("- Decimals:", decimals.toString());
    console.log("- Description:", description);
    console.log("- Version:", version.toString());
    console.log("- Current Rate:", hre.ethers.formatEther(currentRate));

    // Get latest price
    const latestRoundData = await rbtcbOracle.latestRoundData();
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
  console.log(`Contract Address: ${rbtcbOracleAddress}`);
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
