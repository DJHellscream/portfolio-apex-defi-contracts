/**
 * Updated burstDeploy.ts to include OpenZeppelin Hardhat Upgrades with specified deployment order
 */

import hre, { ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  apexFactoryAddress,
  wrapperFactoryAddress,
} from "../apexAvaxConstants";
import {
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKN314Mintable,
  BIFKN314Mintable__factory,
  BIFKN314WrapperFactoryV2,
  BIFKN314WrapperFactoryV2__factory,
  BIFKN314WrapperMintable,
  BIFKN314WrapperMintable__factory,
} from "../../typechain-types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  // create an array of name/symbol/address pairs
  const tokens = [
    // {
    //   name: "Apex Wrapped PHARAOH",
    //   symbol: "aPHAR",
    //   address: "0xAAAB9D12A30504559b0C5a9A5977fEE4A6081c6b",
    // },
    // {
    //   name: "Apex Wrapped USD Coin",
    //   symbol: "aUSDC",
    //   address: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E",
    // },
    // {
    //   name: "Apex Wrapped TetherToken",
    //   symbol: "aUSDt",
    //   address: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7",
    // },
    // {
    //   name: "Apex Wrapped Ether",
    //   symbol: "aWETH.e",
    //   address: "0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB",
    // },
    // {
    //   name: "Apex Wrapped Staked AVAX",
    //   symbol: "asAVAX",
    //   address: "0x2b2C81e08f1Af8835a78Bb2A90AE924ACE0eA4bE",
    // },
    // {
    //   name: "Apex Wrapped GoGoPool Liquid Staking Token",
    //   symbol: "aggAVAX",
    //   address: "0xA25EaF2906FA1a3a13EdAc9B9657108Af7B703e3",
    // },
    // {
    //   name: "Apex Wrapped Colony Avalanche Index",
    //   symbol: "aCAI",
    //   address: "0x48f88A3fE843ccb0b5003e70B4192c1d7448bEf0",
    // },
    // {
    //   name: "Apex Wrapped AUSD",
    //   symbol: "aAUSD",
    //   address: "0x00000000eFE302BEAA2b3e6e1b18d08D69a9012a",
    // },
    // {
    //   name: "Apex Wrapped Juicy",
    //   symbol: "aJUICY",
    //   address: "0xC654721fBf1F374fd9FfA3385Bba2F4932A6af55",
    // },
    // {
    //   name: "Apex Wrapped GUNZ",
    //   symbol: "aGUN",
    //   address: "0x26deBD39D5eD069770406FCa10A0E4f8d2c743eB",
    // },
    // {
    //   name: "Apex Wrapped ArenaToken",
    //   symbol: "aARENA",
    //   address: "0xB8d7710f7d8349A506b75dD184F05777c82dAd0C",
    // },
    // {
    //   name: "Apex Wrapped Emini Spaghettini",
    //   symbol: "aEMINI",
    //   address: "0x8cF71B4f445A47f234A0Dc61034708A4087bead0",
    // },
    // {
    //   name: "Apex Wrapped Erol Musk",
    //   symbol: "sEROL",
    //   address: "0xCaC4904E1DB1589Aa17A2Ec742F5a6bCF4c4D037",
    // },
    // {
    //   name: "Apex Wrapped Magic Internet Money",
    //   symbol: "aMIM",
    //   address: "0x8D8B084269f4b2Ad111b60793e9f3577A7795605",
    // },
    // {
    //   name: "Apex Wrapped PHARM",
    //   symbol: "aPHARM",
    //   address: "0x91a1C5a6001e6Aa628f49094658C65A19794D7f6",
    // },
    // {
    //   name: "Apex Wrapped LAMBO",
    //   symbol: "aLAMBO",
    //   address: "0x6F43fF77A9C0Cf552b5b653268fBFe26A052429b",
    // },
    // {
    //   name: "Apex Wrapped WOLFI",
    //   symbol: "aWOLFI",
    //   address: "0x5DDc8d968a94cf95CfeB7379F8372d858B9C797d",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped FOMO",
    //   symbol: "aFOMO",
    //   address: "0x87202a2402414f4F58c52764FAA7b015d104bE82",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped SUPRA",
    //   symbol: "aSUPRA",
    //   address: "0xDb2E8b12edA7607832189D680E111C315e174b69",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped CROC",
    //   symbol: "aCROC",
    //   address: "0x4CB85e39d5622Af604405077A589c3078F3A59b2",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped GCROC",
    //   symbol: "aGCROC",
    //   address: "0x02D159a0c393B3A982c4Acb3d03816A42D94F1aB",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped JoeToken",
    //   symbol: "aJOE",
    //   address: "0x6e84a6216eA6dACC71eE8E6b0a5B7322EEbC0fDd",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    // {
    //   name: "Apex Wrapped BENQI",
    //   symbol: "aQI",
    //   address: "0x8729438EB15e2C8B576fCc6AeCdA6A148776C0F5",
    //   swapFee: 100, // 1%
    //   lpFee: 1000, // 10%
    //   protocolFee: 9000, // 90%
    //   feeHook: 0,
    // },
    {
      name: "Apex Wrapped BLACKHOLE",
      symbol: "aBLACK",
      address: "0xcd94a87696FAC69Edae3a70fE5725307Ae1c43f6",
      swapFee: 100, // 1%
      lpFee: 1000, // 10%
      protocolFee: 9000, // 90%
      feeHook: 0,
    },
  ];

  console.log(
    "========================= SCRIPT START ========================="
  );
  for (const token of tokens) {
    console.log(
      `\n\n\n====== Processing token: ${token.name} (${token.symbol}) ======`
    );

    // Deploy BIFKN314Mintable
    const bifkn314Mintable = (await new BIFKN314Mintable__factory(
      owner
    ).deploy()) as BIFKN314Mintable;
    await bifkn314Mintable.waitForDeployment();
    await delay(3000);
    const bifkn314MintableAddress = await bifkn314Mintable.getAddress();
    console.log(
      `bifkn314Mintable Address deployed at: ${bifkn314MintableAddress}`
    );

    console.log("initializing bifkn314Mintable...");
    await bifkn314Mintable.initializeMintable(
      apexFactoryAddress,
      token.name,
      token.symbol,
      0,
      0,
      owner.address,
      0,
      0,
      ""
    );
    await delay(3000);

    const bifkn314FactoryV2 = BIFKN314FactoryV2__factory.connect(
      apexFactoryAddress,
      owner
    ) as BIFKN314FactoryV2;

    console.log("adding BIFKN314Mintable to bifkn314FactoryV2...");
    await bifkn314FactoryV2.addBIFKN314(bifkn314MintableAddress);
    await delay(3000);

    console.log("creating fee hook...");
    await bifkn314FactoryV2.createFeeHook(
      bifkn314MintableAddress,
      token.feeHook,
      token.swapFee,
      token.lpFee,
      token.protocolFee
    );
    await delay(3000);

    // deploy BIFKN314WrapperMintable
    const bifkn314WrapperMintable = (await new BIFKN314WrapperMintable__factory(
      owner
    ).deploy()) as BIFKN314WrapperMintable;
    await bifkn314WrapperMintable.waitForDeployment();
    await delay(3000);
    const bifkn314WrapperMintableAddress =
      await bifkn314WrapperMintable.getAddress();
    console.log(
      `bifkn314WrapperMintable Address deployed at: ${bifkn314WrapperMintableAddress}`
    );

    console.log("setting wrapper factory...");
    await bifkn314WrapperMintable.setWrapperFactory(owner, owner);
    await delay(3000);

    console.log("setting tokens...");
    await bifkn314WrapperMintable.setTokens(
      token.address,
      bifkn314MintableAddress
    );
    await delay(3000);

    console.log("updating wrapper factory...");
    await bifkn314WrapperMintable.updateWrapperFactory(wrapperFactoryAddress);
    await delay(3000);

    const bifkn314WrapperFactoryV2 = BIFKN314WrapperFactoryV2__factory.connect(
      wrapperFactoryAddress,
      owner
    ) as BIFKN314WrapperFactoryV2;

    console.log("changing the minter address to wrapper...");
    await bifkn314Mintable.changeMinter(bifkn314WrapperMintableAddress);
    await delay(3000);

    console.log("adding wrapper...");
    await bifkn314WrapperFactoryV2.addWrapper(bifkn314WrapperMintableAddress);
    await delay(3000);

    // Verify at the end to avoid issues with the verification process
    console.log("Verifying contracts...");
    await hre.run("verify:verify", {
      address: bifkn314MintableAddress,
      constructorArguments: [],
      force: true,
    });
    await delay(20000);

    await hre.run("verify:verify", {
      address: bifkn314WrapperMintableAddress,
      constructorArguments: [],
      force: true,
    });
    await delay(20000);
  }

  //==========================================================
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
