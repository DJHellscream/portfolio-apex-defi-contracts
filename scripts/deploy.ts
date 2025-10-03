import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import hre from "hardhat";
import { expect } from "chai";
import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314LP,
  BIFKN314,
  BIFKN314Factory__factory,
  BIFKN314Factory,
  BIFKN314__factory,
  BIFKN314LP__factory,
  BIFKN314WrapperFactory__factory,
  BIFKN314Wrapper__factory,
  BIFKNChefV1,
  BIFKNChefV1__factory,
  BIFKNChefV2,
  BIFKNChefV2__factory,
  BIFKNRewarder,
  BIFKNRewarder__factory,
} from "../typechain-types/index";

async function main() {
  let bifkn314Factory: BIFKN314Factory;
  let bifkn314FactoryAddress: string;
  let apex: BIFKN314;
  let apexLP: BIFKN314LP;
  let apexAddress: string;
  let apexLPAddress: string;
  let hefe: BIFKN314;
  let hefeAddress: string;
  let hefeLP: BIFKN314LP;
  let hefeLPAddress: string;
  let deadAddress = "0x000000000000000000000000000000000000dEaD";
  let tradingFees = 0; // 1%
  let maxWalletPercent = 0;

  const [
    owner,
    treasuryAddress,
    depositor1,
    depositor2,
    depositor3,
    depositor4,
    depositor5,
  ]: SignerWithAddress[] = await hre.ethers.getSigners();

  // Deploy BifknPair
  apex = await new BIFKN314__factory(owner).deploy();

  bifkn314Factory = await new BIFKN314Factory__factory(owner).deploy(
    hre.ethers.parseEther("1"),
    await apex.getAddress(),
    deadAddress
  );
  bifkn314FactoryAddress = await bifkn314Factory.getAddress();

  await bifkn314Factory.setFeeTo(owner.address);

  apex = BIFKN314__factory.connect(
    await bifkn314Factory.bifkn314Implementation(),
    owner
  );

  await bifkn314Factory
    .connect(owner)
    .deployBIFKN314(
      "APEX",
      "APEX",
      hre.ethers.parseEther("314000000"),
      owner.address,
      tradingFees,
      maxWalletPercent,
      "",
      { value: hre.ethers.parseEther("1") }
    );

  // call to get the last bifkn314 address from the factory contract via the all314s array
  apexAddress = await bifkn314Factory.allTokens(
    (await bifkn314Factory.allTokensLength()) - 1n
  );

  await bifkn314Factory
    .connect(owner)
    .deployBIFKN314(
      "HEFE",
      "HEFE",
      hre.ethers.parseEther("69420000"),
      owner.address,
      tradingFees,
      maxWalletPercent,
      "",
      { value: hre.ethers.parseEther("1") }
    );

  hefeAddress = await bifkn314Factory.allTokens(
    (await bifkn314Factory.allTokensLength()) - 1n
  );

  apex = BIFKN314__factory.connect(apexAddress, owner);
  apexLPAddress = await apex.liquidityToken();
  apexLP = BIFKN314LP__factory.connect(apexLPAddress, owner);
  await BIFKN314__factory.connect(apexAddress, owner).setTradingEnabled();

  hefe = BIFKN314__factory.connect(hefeAddress, owner);
  hefeLPAddress = await hefe.liquidityToken();
  hefeLP = BIFKN314LP__factory.connect(hefeLPAddress, owner);
  await BIFKN314__factory.connect(hefeAddress, owner).setTradingEnabled();

  //   console.log(`BIFKN314 Implementation Deployed at ${apexAddress}`);
  //   console.log(`BIFKN314 Factory Deployed at ${bifkn314FactoryAddress}`);
  console.log(`APEX Deployed at ${apexAddress}`);
  console.log(`HEFE Deployed at ${hefeAddress}`);

  const block = await hre.ethers.provider.getBlock("latest");
  const currentTimestamp = block?.timestamp;
  const futureTimestamp = currentTimestamp ? currentTimestamp + 10 : 0;

  // deploy bifkncv2 contract
  const bifknChef = await new BIFKNChefV2__factory(owner).deploy(
    owner.address,
    apexAddress,
    hre.ethers.parseEther("1"), // one token per second
    futureTimestamp
  );

  const bifknChefAddress = await bifknChef.getAddress();

  const bifknRewarder = await new BIFKNRewarder__factory(owner).deploy(
    bifknChefAddress,
    apexAddress, // stake token
    hefeAddress, // reward token
    hre.ethers.parseEther("0.5"),
    futureTimestamp
  );

  const bifknRewarderAddress = await bifknRewarder.getAddress();

  await bifknChef.updatePoolSettings(0n, 1000n, 1n, bifknRewarderAddress, true);

  const hefeSupply = await hefe.totalSupply();
  const apexSupply = await apex.totalSupply();
  const rewardSupply = apexSupply / 2n;
  const stakeSupply = apexSupply / 2n;
  // approve tokens for spending
  await hefe.connect(owner).approve(bifknRewarder, hefeSupply);

  // deposit the reward token
  await bifknRewarder.depositRewardToken(hefeSupply);
  await apex.transfer(bifknChefAddress, rewardSupply);

  console.log(`BIFKNChefV2 Deployed at ${bifknChefAddress}`);
  console.log(`BIFKNRewarder Deployed at ${bifknRewarderAddress}`);
  console.log(
    `Chef Balance of APEX: ${await apex.balanceOf(bifknChefAddress)}`
  );
  console.log(
    `Rewarder Balance of HEFE: ${await hefe.balanceOf(bifknRewarderAddress)}`
  );

  // stake the tokens
  await apex.connect(owner).approve(bifknChefAddress, stakeSupply);
  await bifknChef.connect(owner).stake(0, stakeSupply);

  // advance time by 20 seconds
  await time.increase(time.duration.seconds(20));

  console.log(`Staked ${stakeSupply} APEX tokens`);
  console.log(
    `Verified amount ${await bifknChef
      .connect(owner)
      .userInfo(0, owner.address)} staked`
  );
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
