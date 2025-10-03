import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { DEXHelper, DEXHelper__factory } from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const bbbbAddress = "0xff600f002beed91fB6885679e76967e71823aa85";
  const profitSpender = "0xB117d00A241738a4EDFE439542C1b292bE3B7141";

  const dexHelper = DEXHelper__factory.connect(bbbbAddress, owner) as DEXHelper;

  // console.log("balance", await hre.ethers.provider.getBalance(bbbbAddress));

  // await dexHelper.withdrawNative(
  //   "0x3b6ff039272C26207efD86044810e92F17540D46",
  //   hre.ethers.parseEther("4.05")
  // );
  // await delay(5000);

  // console.log("balance", await hre.ethers.provider.getBalance(bbbbAddress));

  // await dexHelper.grantRole(await dexHelper.REVENUE_COLLECTOR_ROLE(), profitSpender);
  // await delay(5000);
  console.log(
    "Role granted?:",
    await dexHelper.hasRole(
      await dexHelper.REVENUE_COLLECTOR_ROLE(),
      profitSpender
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
