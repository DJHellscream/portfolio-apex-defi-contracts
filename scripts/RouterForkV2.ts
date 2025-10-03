import hre from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  apexFactoryAddress,
  wrapperFactoryAddress,
  wAVAXAddress,
  aBTCbAddress,
  apexAddress,
  aKETAddress,
} from "./apexAvaxConstants";
import {
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKN314Router,
  BIFKN314Router__factory,
  BIFKN314RouterV2__factory,
  BIFKN314Wrapper,
  BIFKN314Wrapper__factory,
  BIFKN314WrapperFactory,
  BIFKN314WrapperFactory__factory,
  ERC20,
  ERC20__factory,
} from "../typechain-types";
import { parseEventArgs } from "../test/eventHelpers";
import { tokensToWei, weiToTokens } from "./helpers";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  let deadAddress = "0x000000000000000000000000000000000000dEaD";
  let zeroAddress = "0x0000000000000000000000000000000000000000";
  const BTCbAddress = "0x152b9d0FdC40C096757F570A51E494bd4b943E50";
  const KETAddress = "0xFFFF003a6BAD9b743d658048742935fFFE2b6ED7";
  const ARENAAddress = "0xB8d7710f7d8349A506b75dD184F05777c82dAd0C";
  const wAVAXAddress = "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7";
  const aCOQAddress = "0x85BBC902BB8651F55dA8f807399D064dc9C37C84";
  const COQAddress = "0x420FcA0121DC28039145009570975747295f2329";
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10; // 10 minutes from now

  const [owner]: SignerWithAddress[] = await hre.ethers.getSigners();

  const chainId = await hre.ethers.provider.getNetwork().then((n) => n.chainId);
  console.log("Chain ID:", chainId);
  console.log("Deploying contracts with the account:", owner.address);

  const initialBlock = await hre.ethers.provider.getBlockNumber();
  console.log("Initial Block:", initialBlock);

  // deploy the router
  const bifknRouterDeploy = (await new BIFKN314RouterV2__factory(owner).deploy(
    wAVAXAddress,
    wrapperFactoryAddress,
    apexFactoryAddress
  )) as BIFKN314Router;
  await bifknRouterDeploy.waitForDeployment();
  const bifknRouterAddress = await bifknRouterDeploy.getAddress();
  console.log(`bifknRouterAddress deployed at: ${bifknRouterAddress}`);
  await delay(2000);

  const bifknRouter = BIFKN314RouterV2__factory.connect(
    bifknRouterAddress,
    owner
  );

  const bifkn314FactoryTyped = BIFKN314FactoryV2__factory.connect(
    apexFactoryAddress,
    owner
  ) as BIFKN314FactoryV2;

  const wrapperFactoryTyped = BIFKN314WrapperFactory__factory.connect(
    wrapperFactoryAddress,
    owner
  ) as BIFKN314WrapperFactory;

  // add apex to legacy tokens on router
  await bifknRouter.setLegacyTokens([apexAddress], true);
  await bifknRouter.setLegacyTokens([aCOQAddress], true);
  await bifknRouter.setLegacyWrappers(
    ["0x3d5a1c75662c28632f89b01595d550f1c0ed86e1"],
    true
  );

  const tokenCount = await bifkn314FactoryTyped.allTokensLength();
  console.log(`Token count: ${tokenCount}`);
  await delay(2000);

  const tokenCountViaRouter = await bifknRouter.getAllTokens();
  console.log(`Token count via router: ${tokenCountViaRouter.length - 1}`);
  await delay(2000);

  const wrapperCount = await wrapperFactoryTyped.allWrappersLength();
  console.log(`Wrapper count: ${wrapperCount}`);
  await delay(2000);

  console.log(
    "============= Swap ExactAvaxForTokens Test - aCOQ ============="
  );
  // Try swapping Avax for aCOQ (older ERC314)
  const swapAmount = tokensToWei(0.1);

  const aCOQ = ERC20__factory.connect(aCOQAddress, owner);

  // get previous balance of APEX
  const previousBalance = await aCOQ.balanceOf(owner.address);
  console.log(`Previous aCOQ balance: ${previousBalance.toString()}`);

  const tx = await bifknRouter.swapExactAVAXForTokens(
    0,
    [wAVAXAddress, aCOQAddress],
    owner.address,
    deadline,
    {
      value: swapAmount,
    }
  );
  await tx.wait();
  console.log(`Swap executed: ${tx.hash}`);

  const receipt = await tx.wait();

  // get post-swap balance of
  const postSwapBalance = await aCOQ.balanceOf(owner.address);
  console.log(`Post-swap aCOQ balance: ${postSwapBalance.toString()}`);

  console.log(
    "============= Swap ExactAvaxForTokens Test - aCOQ ============="
  );

  console.log("============= Swap ExactAvaxForTokens Test - COQ =============");
  // Try swapping Avax for COQ ERC20 token
  const swapAmountCOQ = tokensToWei(0.1);
  const COQ = ERC20__factory.connect(COQAddress, owner);
  // get previous balance of COQ
  const previousBalanceCOQ = await COQ.balanceOf(owner.address);
  console.log(`Previous COQ balance: ${previousBalanceCOQ.toString()}`);

  const txCOQ = await bifknRouter.swapExactAVAXForTokens(
    0,
    [wAVAXAddress, COQAddress],
    owner.address,
    deadline,
    {
      value: swapAmountCOQ,
    }
  );
  await txCOQ.wait();
  console.log(`Swap executed for COQ: ${txCOQ.hash}`);

  const postSwapBalanceCOQ = await COQ.balanceOf(owner.address);
  console.log(`Post-swap COQ balance: ${postSwapBalanceCOQ.toString()}`);

  console.log("============= Swap ExactAvaxForTokens Test - COQ =============");

  console.log(
    "============ Swap ExactTokensForAvax Test - AVAX -> APEX ============="
  );
  // Try swapping APEX for COQ ERC20 token
  const swapAmountAvax = tokensToWei(0.1);
  const APEX = ERC20__factory.connect(apexAddress, owner);
  // get previous balance of APEX

  const previousBalanceAPEX = await APEX.balanceOf(owner.address);
  console.log(`Previous APEX balance: ${previousBalanceAPEX.toString()}`);

  const txAPEX = await bifknRouter.swapExactAVAXForTokens(
    0,
    [wAVAXAddress, apexAddress],
    owner.address,
    deadline,
    {
      value: swapAmountAvax,
    }
  );
  await txAPEX.wait();
  console.log(`Swap executed for APEX: ${txAPEX.hash}`);

  const postSwapBalanceAPEX = await APEX.balanceOf(owner.address);
  console.log(`Post-swap APEX balance: ${postSwapBalanceAPEX.toString()}`);

  console.log(
    "============ Swap ExactTokensForAvax Test - AVAX -> APEX ============="
  );

  console.log(
    "============ Swap ExactTokensForAvax Test - APEX -> COQ ============="
  );
  // Try swapping APEX for COQ ERC20 token
  const swapAmountAPEX = postSwapBalanceAPEX - 2n;
  const COQ2 = ERC20__factory.connect(COQAddress, owner);

  const previousBalanceCOQ2 = await COQ2.balanceOf(owner.address);
  console.log(`Previous COQ2 balance: ${previousBalanceCOQ2.toString()}`);
  // approve the router to spend APEX
  const approveTx = await APEX.approve(bifknRouterAddress, swapAmountAPEX);
  await approveTx.wait();

  const txCOQ2 = await bifknRouter.swapExactTokensForTokens(
    swapAmountAPEX,
    0,
    [apexAddress, COQAddress],
    owner.address,
    deadline
  );
  await txCOQ2.wait();
  console.log(`Swap executed for COQ2: ${txCOQ2.hash}`);

  const postSwapBalanceCOQ2 = await COQ2.balanceOf(owner.address);
  console.log(`Post-swap COQ2 balance: ${postSwapBalanceCOQ2.toString()}`);

  console.log(
    "============ Swap ExactTokensForAvax Test - APEX -> COQ ============="
  );

  console.log(
    "============ Swap AvaxForEstimatedTokens Test - AVAX -> COQ ============="
  );
  // Try swapping Avax for COQ ERC20 token
  // Calculate the required input amount using getAmountsIn
  const COQAmount = tokensToWei(100000); // Amount of COQ to receive
  const path = [wAVAXAddress, COQAddress];
  const amountsIn = await bifknRouter.getAmountsIn(COQAmount, path);
  const requiredAVAXAmount = amountsIn[0]; // First element is input amount
  console.log(`Required AVAX amount for COQ: ${requiredAVAXAmount.toString()}`);

  // get previous balance of COQ
  const previousBalanceCOQ3 = await COQ2.balanceOf(owner.address);
  console.log(`Previous COQ3 balance: ${previousBalanceCOQ3.toString()}`);

  const txCOQ3 = await bifknRouter.swapAVAXForEstimatedTokens(
    COQAmount,
    0,
    requiredAVAXAmount,
    [wAVAXAddress, COQAddress],
    owner.address,
    deadline,
    {
      value: requiredAVAXAmount,
    }
  );
  await txCOQ3.wait();
  console.log(`Swap executed for COQ3: ${txCOQ3.hash}`);

  const finalBalanceCOQ = await COQ2.balanceOf(owner.address);
  console.log(`Post-swap COQ3 balance: ${finalBalanceCOQ.toString()}`);

  // log total received COQ amount
  const totalReceivedCOQ = finalBalanceCOQ - previousBalanceCOQ3;
  console.log(`Total received COQ amount: ${weiToTokens(totalReceivedCOQ)}`);

  console.log(
    "============ Swap AvaxForEstimatedTokens Test - AVAX -> COQ ============="
  );

  console.log(
    "============ Swap ExactAvaxForTokens (Invalid token) Test - AVAX -> ARENA ============="
  );
  const ARENA = ERC20__factory.connect(ARENAAddress, owner);
  // get previous balance of ARENA

  const previousBalanceARENA = await ARENA.balanceOf(owner.address);
  console.log(`Previous ARENA balance: ${previousBalanceARENA.toString()}`);

  try {
    const txARENA = await bifknRouter.swapExactAVAXForTokens(
      0,
      [wAVAXAddress, ARENAAddress],
      owner.address,
      deadline,
      {
        value: swapAmount,
      }
    );
    await txARENA.wait();
    console.log(`Swap executed for ARENA: ${txARENA.hash}`);
  } catch (error) {
    console.error("Expected error for invalid token");
  }

  const postSwapBalanceARENA = await ARENA.balanceOf(owner.address);
  console.log(`Post-swap ARENA balance: ${postSwapBalanceARENA.toString()}`);

  console.log(
    "============ Swap ExactAvaxForTokens Test - AVAX -> ARENA ============="
  );

  console.log(
    "============ Swap ExactTokenForTokens (invalid path) Test - aBTCb -> AVAX -> BTCb ============="
  );

  const aBTCbAmount = tokensToWei(0.001);
  const invalidPath = [aBTCbAddress, wAVAXAddress, BTCbAddress];
  try {
    const txInvalidPath = await bifknRouter.swapExactTokensForTokens(
      aBTCbAmount,
      0,
      invalidPath,
      owner.address,
      deadline
    );
    await txInvalidPath.wait();
    console.log(`Swap executed for invalid path: ${txInvalidPath.hash}`);
  } catch (error) {
    console.error("Expected error for invalid path");
  }

  console.log(
    "============ Swap ExactTokenForTokens (invalid path) Test - aBTCb -> AVAX -> BTCb ============="
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
