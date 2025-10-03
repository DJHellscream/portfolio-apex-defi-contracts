import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  ApexMaker,
  ApexMaker__factory,
  BIFKN314__factory,
} from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await ethers.getSigners();
  console.log("Deploying contracts with the account: ", owner.address);

  const apex = "0x2468a9b0fd297ca7411af891b5c86a212fd2a519";
  const xApex = "0xaedd329555782f5b13332148b800bdc1d8d67e1f";
  const treasury = "0x531d00d3fe0535675b22bb51db3ab1278567ea75";
  const chefV2 = "0xD463DcA1E158ECc70484837c341e2A2103741Da3";

  const ApexMaker = (await new ApexMaker__factory(owner).deploy(
    apex,
    xApex,
    treasury
  )) as ApexMaker;
  ApexMaker.waitForDeployment();
  const ApexMakerAddress = await ApexMaker.getAddress();
  console.log(`ApexMaker deployed at: ${ApexMakerAddress}`);
  await delay(5000);

  // Send 5000 of 0x7Be517775048Bb431C513D17d7039475d9295088 token to ApexMaker
  const token = "0x7Be517775048Bb431C513D17d7039475d9295088";
  const aHEFE = BIFKN314__factory.connect(token, owner);
  const APEX = BIFKN314__factory.connect(apex, owner);
  const ownerBalance = await aHEFE.balanceOf(owner.address);
  console.log(
    `aHEFE Token balance of owner: ${hre.ethers.formatEther(ownerBalance)}`
  );
  const amount = hre.ethers.parseEther("5000");
  await aHEFE.transfer(ApexMakerAddress, amount);
  const currentTimestamp = Math.floor(Date.now() / 1000);
  const ownerNativeBalance = await hre.ethers.provider.getBalance(
    owner.address
  );
  console.log(
    `Native balance of owner before swapping: ${hre.ethers.formatEther(
      ownerNativeBalance
    )}`
  );
  await aHEFE.swapTokenToNative(amount, 0n, currentTimestamp + 1000);
  const ownerNativeBalanceAfter = await hre.ethers.provider.getBalance(
    owner.address
  );
  console.log(
    `Native balance of owner after swapping: ${hre.ethers.formatEther(
      ownerNativeBalanceAfter
    )}`
  );
  const apexMakerBalance = await aHEFE.balanceOf(ApexMakerAddress);

  console.log(
    `aHEFE Token balance of ApexMakerAddress: ${hre.ethers.formatEther(
      apexMakerBalance
    )}`
  );

  const treasuryNativeBalancePre = await hre.ethers.provider.getBalance(
    treasury
  );
  console.log(
    `Native balance of treasury before selling: ${hre.ethers.formatEther(
      treasuryNativeBalancePre
    )}`
  );
  const chefV2BalancePre = await APEX.balanceOf(chefV2);
  console.log(
    `APEX Token balance of chefV2 before selling: ${hre.ethers.formatEther(
      chefV2BalancePre
    )}`
  );

  try {
    await ApexMaker.convert(token, amount);
  } catch (error: any) {
    console.error("Transaction failed:", error);
    if (error.data) {
      console.error("Error data:", error.data);
    }
  }

  const chefV2BalancePost = await APEX.balanceOf(chefV2);
  console.log(
    `APEX Token balance of chefV2 after selling: ${hre.ethers.formatEther(
      chefV2BalancePost
    )}`
  );

  const apexMakerBalanceAfter = await aHEFE.balanceOf(ApexMakerAddress);
  console.log(
    `aHEFE Token balance of ApexMakerAddress after selling: ${hre.ethers.formatEther(
      apexMakerBalanceAfter
    )}`
  );
  const apexMakerNativeBalance = await hre.ethers.provider.getBalance(
    ApexMakerAddress
  );
  const treasuryNativeBalance = await hre.ethers.provider.getBalance(treasury);
  console.log(
    `Native balance of ApexMakerAddress after selling: ${hre.ethers.formatEther(
      apexMakerNativeBalance
    )}`
  );
  console.log(
    `Native balance of treasury after selling: ${hre.ethers.formatEther(
      treasuryNativeBalance
    )}`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
