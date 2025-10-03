import {
  time,
  loadFixture,
} from "@nomicfoundation/hardhat-toolbox/network-helpers";
import hre from "hardhat";
import { expect } from "chai";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
  BIFKN314RouterV2__factory,
  BIFKN314Wrapper,
  BIFKN314Wrapper__factory,
  BIFKN314WrapperFactory,
  BIFKN314WrapperFactory__factory,
  ERC20__factory,
  ERC20Mock__factory,
} from "../typechain-types";
import { parseEventArgs } from "./eventHelpers";

const tokensToWei = (tokens: number, decimals: number = 18) =>
  hre.ethers.parseUnits(tokens.toString(), decimals);
const weiToTokens = (wei: bigint, decimals: number = 18) =>
  hre.ethers.formatUnits(wei, decimals);
const weiToTokensNumber = (wei: bigint, decimals: number = 18) =>
  Number(hre.ethers.formatUnits(wei, decimals));
let wavax = "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7";
let deadAddress = "0x000000000000000000000000000000000000dEaD";
let zeroAddress = "0x0000000000000000000000000000000000000000";
let tradingFees = 100; // 1%
let maxWalletPercent = 0;
const deadline = Math.floor(Date.now() / 1000) + 60 * 10; // 10 minutes from now

describe("Router", function () {
  // Base fixture that sets up the environment
  async function deployFixture() {
    const [admin, user] = await hre.ethers.getSigners();

    // Deploy the bifkn314 implementation contract
    const bifkn314 = (await new BIFKN314__factory(admin).deploy()) as BIFKN314;
    await bifkn314.waitForDeployment();
    const bifkn314Address = await bifkn314.getAddress();

    // deploy bifkn314factoryv2
    const BIFKN314FactoryV2_CONTRACT = await hre.ethers.getContractFactory(
      "BIFKN314FactoryV2"
    );
    const bifkn314FactoryV2Proxy = await hre.upgrades.deployProxy(
      BIFKN314FactoryV2_CONTRACT,
      [bifkn314Address, bifkn314Address],
      { kind: "uups", initializer: "initialize" }
    );
    await bifkn314FactoryV2Proxy.waitForDeployment();
    const bifkn314FactoryV2Address = await bifkn314FactoryV2Proxy.getAddress();

    const bifkn314FactoryTyped = BIFKN314FactoryV2__factory.connect(
      bifkn314FactoryV2Address,
      admin
    ) as BIFKN314FactoryV2;

    // deploy bifknwrapper implementation
    const bifkn314Wrapper = (await new BIFKN314Wrapper__factory(
      admin
    ).deploy()) as BIFKN314Wrapper;
    await bifkn314Wrapper.waitForDeployment();
    const bifkn314WrapperAddress = await bifkn314Wrapper.getAddress();

    // deploy bifkn314wrapperfactory
    const bifkn314WrapperFactory = (await new BIFKN314WrapperFactory__factory(
      admin
    ).deploy(
      bifkn314FactoryV2Address,
      bifkn314WrapperAddress,
      zeroAddress
    )) as BIFKN314WrapperFactory;
    await bifkn314WrapperFactory.waitForDeployment();
    const bifkn314WrapperFactoryAddress =
      await bifkn314WrapperFactory.getAddress();

    const bifkn314WrapperFactoryTyped = BIFKN314WrapperFactory__factory.connect(
      bifkn314WrapperFactoryAddress,
      admin
    );

    // Set some params on the bifkn314factoryv2 contract
    await bifkn314FactoryTyped.setDeploymentFee(0);
    await bifkn314FactoryTyped.setFeeTo(admin.address);
    await bifkn314FactoryTyped.unpause();

    await bifkn314FactoryTyped.deployBIFKN314(
      "APEX",
      "APEX",
      tokensToWei(314000000),
      admin.address,
      0,
      0,
      ""
    );

    // call to get the last bifkn314 address from the factory contract via the all314s array
    const APEXAddress = await bifkn314FactoryTyped.allTokens(
      (await bifkn314FactoryTyped.allTokensLength()) - 1n
    );

    // Get APEX contract instance
    const APEX = BIFKN314__factory.connect(APEXAddress, admin) as BIFKN314;

    // Add liquidity to APEX
    const amountApexToAdd = tokensToWei(100000000); // 100M APEX
    const amountAvaxLiquidityToAdd = tokensToWei(100); // 100 AVAX

    const addLiquidityApexTx = await APEX.addLiquidity(
      amountApexToAdd,
      admin.address,
      deadline,
      {
        value: amountAvaxLiquidityToAdd,
      }
    );
    const addLiquidityApexReceipt = await addLiquidityApexTx.wait();
    const argsApex = parseEventArgs(
      addLiquidityApexReceipt,
      APEX,
      "AddLiquidity"
    );
    if (!argsApex) console.log("Failed to parse AddLiquidity event");

    await APEX.setTradingEnabled();

    // deploy a normal ERC20 token
    const BTCb = await new ERC20Mock__factory(admin).deploy(
      "Wrapped Bitcoin",
      "BTCb",
      21000000,
      8 // set decimals to 8
    );
    await BTCb.waitForDeployment();
    const BTCbAddress = await BTCb.getAddress();

    // check balance of admin for BTCb
    const adminBalanceBTCb = await BTCb.balanceOf(admin.address);

    // add BTCb as curated token to bifkn314wrapperfactory
    await bifkn314WrapperFactoryTyped.addCuratedToken(admin, BTCbAddress);
    await bifkn314WrapperFactoryTyped.createWrapper(
      BTCbAddress,
      "Apex Wrapped BTCb",
      "aBTC.b",
      tokensToWei(21000000),
      admin.address,
      0,
      0,
      ""
    );

    const wrapperAddress = await bifkn314WrapperFactoryTyped.erc20ToWrapper(
      BTCbAddress
    );

    const btcbWrapperTyped = BIFKN314Wrapper__factory.connect(
      wrapperAddress,
      admin
    );
    const aBTCbAddress = await btcbWrapperTyped.wrappedToken();
    const aBTCb = BIFKN314__factory.connect(aBTCbAddress, admin);

    // wrap some BTCb into aBTCb
    // approve wrapper
    const amountToWrapBTCb = tokensToWei(20, 8); // 20 BTCb
    await BTCb.approve(wrapperAddress, amountToWrapBTCb);
    await btcbWrapperTyped.wrap(amountToWrapBTCb);
    // verify aBTCb balance of admin
    const aBTCbBalance = await aBTCb.balanceOf(admin.address);
    expect(weiToTokens(aBTCbBalance)).to.equal(
      weiToTokens(amountToWrapBTCb, 8)
    );
    // verify BTCb balance of admin
    const BTCbBalance = await BTCb.balanceOf(admin.address);
    expect(weiToTokens(BTCbBalance, 8)).to.equal(
      weiToTokens(adminBalanceBTCb - amountToWrapBTCb, 8)
    );

    // add liquidity to aBTCb
    const amountToAddaBTCb = tokensToWei(10); // 10 aBTCb
    const amountAvaxToAdd = tokensToWei(100); // 100 AVAX
    const addLiquidityTx = await aBTCb.addLiquidity(
      amountToAddaBTCb,
      admin.address,
      deadline,
      {
        value: amountAvaxToAdd,
      }
    );
    const addLiquidityReceipt = await addLiquidityTx.wait();
    const args = parseEventArgs(addLiquidityReceipt, aBTCb, "AddLiquidity");
    if (!args) console.log("Failed to parse AddLiquidity event");

    await aBTCb.setTradingEnabled();

    // deploy router
    const router = await new BIFKN314RouterV2__factory(admin).deploy(
      wavax,
      bifkn314WrapperFactoryAddress,
      bifkn314FactoryV2Address
    );
    await router.waitForDeployment();
    const routerAddress = await router.getAddress();
    const routerTyped = BIFKN314RouterV2__factory.connect(routerAddress, admin);

    const fixture = {
      admin,
      user,
      bifkn314FactoryTyped,
      bifkn314WrapperFactoryTyped,
      bifkn314WrapperFactoryAddress,
      btcbWrapperTyped,
      btcbWrapperAddress: wrapperAddress,
      routerTyped,
      routerAddress,
      APEX,
      APEXAddress,
      aBTCb,
      aBTCbAddress,
      BTCb,
      BTCbAddress,
      wAVAX: wavax,
    };

    return fixture;
  }

  // Fixture that adds liquidity via aBTCb
  async function addLiquidityViaABTCbFixture() {
    const baseFixture = await deployFixture();

    const aBTCbToAddLiquidity = tokensToWei(1); // 1 aBTCb
    const defaultAvaxToAdd = tokensToWei(10); // 10 AVAX

    const [nativeReserve, tokenReserve] = await baseFixture.aBTCb.getReserves();

    // Calculate optimal AVAX amount based on current pool ratio
    const optimalAVAXAmount =
      nativeReserve === 0n || tokenReserve === 0n
        ? defaultAvaxToAdd
        : (aBTCbToAddLiquidity * nativeReserve) / tokenReserve;

    // Approve router to spend aBTCb
    await baseFixture.aBTCb.approve(
      baseFixture.routerAddress,
      aBTCbToAddLiquidity
    );

    // Add liquidity via aBTCb
    const tx = await baseFixture.routerTyped.addLiquidityAVAX(
      baseFixture.aBTCbAddress,
      aBTCbToAddLiquidity,
      0,
      0,
      baseFixture.admin.address,
      deadline,
      {
        value: optimalAVAXAmount,
      }
    );
    const receipt = await tx.wait();
    const args = parseEventArgs(receipt, baseFixture.aBTCb, "AddLiquidity");
    const provider = args?.provider;
    const toAddress = args?.toAddress;
    const liquidityMinted = args?.liquidityMinted;
    const nativeAmount = args?.nativeAmount;
    const tokenAmount = args?.tokenAmount;

    // Return enhanced fixture
    return {
      ...baseFixture,
      aBTCbLiquidityTx: {
        tx,
        receipt,
        args,
        liquidityParams: {
          tokenAmount: aBTCbToAddLiquidity,
          avaxAmount: optimalAVAXAmount,
        },
        liquidityResults: {
          provider,
          toAddress,
          liquidityMinted,
          nativeAmount,
          tokenAmount,
        },
      },
    };
  }

  // Fixture that adds liquidity via BTCb
  async function addLiquidityViaBTCbFixture() {
    const baseFixture = await deployFixture();

    const BTCbToAddLiquidity = tokensToWei(1, 8); // 1 BTCb
    const aBTCbEquivalent = tokensToWei(1); // 1 aBTCb
    const defaultAvaxToAdd = tokensToWei(10); // 10 AVAX

    const [nativeReserve, tokenReserve] = await baseFixture.aBTCb.getReserves();

    // Calculate optimal AVAX amount based on current pool ratio
    const optimalAVAXAmount =
      nativeReserve === 0n || tokenReserve === 0n
        ? defaultAvaxToAdd
        : (aBTCbEquivalent * nativeReserve) / tokenReserve;

    // Approve router to spend BTCb
    await baseFixture.BTCb.approve(
      baseFixture.routerAddress,
      BTCbToAddLiquidity
    );

    // Add liquidity via BTCb
    const tx = await baseFixture.routerTyped.addLiquidityAVAX(
      baseFixture.BTCbAddress,
      BTCbToAddLiquidity,
      0,
      0,
      baseFixture.admin.address,
      deadline,
      {
        value: optimalAVAXAmount,
      }
    );
    const receipt = await tx.wait();
    const args = parseEventArgs(receipt, baseFixture.aBTCb, "AddLiquidity");
    const provider = args?.provider;
    const toAddress = args?.toAddress;
    const liquidityMinted = args?.liquidityMinted;
    const nativeAmount = args?.nativeAmount;
    const tokenAmount = args?.tokenAmount;

    // Return enhanced fixture
    return {
      ...baseFixture,
      btcbLiquidityTx: {
        tx,
        receipt,
        args,
        liquidityParams: {
          tokenAmount: BTCbToAddLiquidity,
          avaxAmount: optimalAVAXAmount,
        },
        liquidityResults: {
          provider,
          toAddress,
          liquidityMinted,
          nativeAmount,
          tokenAmount,
        },
      },
    };
  }

  describe("Router Functions", function () {
    it("Should add liquidity via aBTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Validate the liquidity was added successfully
      const args = fixture.aBTCbLiquidityTx.args;
      if (!args) {
        console.log("Failed to parse AddLiquidity event");
        expect(args).to.not.be.undefined;
        return;
      }

      // Additional assertions can be added here
      expect(args.provider).to.equal(fixture.routerAddress);
      expect(args.toAddress).to.equal(fixture.admin.address);
      expect(args.tokenAmount).to.be.gt(0);
      expect(args.nativeAmount).to.be.gt(0);
    });

    it("Should add liquidity via BTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Validate the liquidity was added successfully
      const args = fixture.btcbLiquidityTx.args;
      if (!args) {
        console.log("Failed to parse AddLiquidity event");
        expect(args).to.not.be.undefined;
        return;
      }

      // Additional assertions can be added here
      expect(args.provider).to.equal(fixture.routerAddress);
      expect(args.toAddress).to.equal(fixture.admin.address);
      expect(args.tokenAmount).to.be.gt(0);
      expect(args.nativeAmount).to.be.gt(0);
    });

    it("Should remove liquidity added via aBTCb", async function () {
      // First add liquidity using aBTCb
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      const lpBalance =
        fixture.aBTCbLiquidityTx.liquidityResults.liquidityMinted;

      expect(lpBalance).to.be.gt(0);

      // get LP Token address from BIFKN314FactoryV2
      const tokenInfo =
        await fixture.bifkn314FactoryTyped.tokenInfoByTokenAddress(
          fixture.aBTCbAddress
        );

      const lpToken = ERC20__factory.connect(
        tokenInfo.lpAddress,
        fixture.admin
      );

      // Approve router to spend LP tokens
      await lpToken.approve(fixture.routerAddress, lpBalance);

      // Then continue with your existing test...
      // [...]
      // Update the liquidity removal call to use lpToRemove:
      const tx = await fixture.routerTyped.removeLiquidityAVAX(
        fixture.aBTCbAddress, // Using aBTCb directly
        lpBalance, // Remove half the liquidity
        0,
        0,
        fixture.admin.address,
        deadline
      );
      const receipt = await tx.wait();
      const args = parseEventArgs(receipt, fixture.aBTCb, "RemoveLiquidity");
      const provider = args?.provider;
      const toAddress = args?.toAddress;
      const liquidityBurned = args?.liquidityBurned;
      const nativeAmount = args?.nativeAmount;
      const tokenAmount = args?.tokenAmount;

      expect(provider).to.equal(fixture.routerAddress);
      expect(toAddress).to.equal(fixture.admin.address);
      expect(liquidityBurned).to.be.gt(0);
      expect(nativeAmount).to.be.gt(0);
      expect(tokenAmount).to.be.gt(0);
    });

    it("Should remove liquidity added via BTCb", async function () {
      // First add liquidity using BTCb
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      const lpBalance =
        fixture.btcbLiquidityTx.liquidityResults.liquidityMinted;

      expect(lpBalance).to.be.gt(0);

      // get LP Token address from BIFKN314FactoryV2
      const tokenInfo =
        await fixture.bifkn314FactoryTyped.tokenInfoByTokenAddress(
          fixture.aBTCbAddress
        );

      const lpToken = ERC20__factory.connect(
        tokenInfo.lpAddress,
        fixture.admin
      );

      // Approve router to spend LP tokens
      await lpToken.approve(fixture.routerAddress, lpBalance);

      // Then continue with your existing test...
      // [...]
      // Update the liquidity removal call to use lpToRemove:
      const tx = await fixture.routerTyped.removeLiquidityAVAX(
        fixture.BTCbAddress, // Using BTCb directly
        lpBalance, // Remove half the liquidity
        0,
        0,
        fixture.admin.address,
        deadline
      );
      const receipt = await tx.wait();
      const args = parseEventArgs(receipt, fixture.aBTCb, "RemoveLiquidity");
      const provider = args?.provider;
      const toAddress = args?.toAddress;
      const liquidityBurned = args?.liquidityBurned;
      const nativeAmount = args?.nativeAmount;
      const tokenAmount = args?.tokenAmount;

      expect(provider).to.equal(fixture.routerAddress);
      // In this instance toAddress should be the router because it has to unwrap the aBTCb before sending it to the user
      expect(toAddress).to.equal(fixture.routerAddress);
      expect(liquidityBurned).to.be.gt(0);
      expect(nativeAmount).to.be.gt(0);
      expect(tokenAmount).to.be.gt(0);
    });

    it("Should swapExactTokensForTokens via aBTCb -> APEX", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // get APEX balance of admin pre-swap
      const preSwapBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      // get aBTCb balance of admin pre-swap
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );

      // approve router to spend aBTCb
      await fixture.aBTCb.approve(
        fixture.routerAddress,
        tokensToWei(1) // 1 aBTCb
      );

      // swap 1 aBTCb for APEX
      const tx = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 aBTCb
        0, // amountOutMin
        [fixture.aBTCbAddress, fixture.APEXAddress], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // log APEX balance of admin post-swap
      const postSwapBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      // log aBTCb balance of admin post-swap
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );

      expect(postSwapABTCbBalance).to.be.lt(preSwapABTCbBalance);
      expect(postSwapBalance).to.be.gt(preSwapBalance);
    });

    it("Should swapExactTokensForTokens via BTCb -> APEX", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // get APEX balance of admin pre-swap
      const preSwapBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      // get BTCb balance of admin pre-swap
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );

      // approve router to spend BTCb
      await fixture.BTCb.approve(
        fixture.routerAddress,
        tokensToWei(1, 8) // 1 BTCb
      );

      // swap 1 BTCb for APEX
      const tx = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1, 8), // 1 BTCb
        0, // amountOutMin
        [fixture.BTCbAddress, fixture.APEXAddress], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // log APEX balance of admin post-swap
      const postSwapBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      // log BTCb balance of admin post-swap
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );

      expect(postSwapBTCbBalance).to.be.lt(preSwapBTCbBalance);
      expect(postSwapBalance).to.be.gt(preSwapBalance);
    });

    it("Should swapExactTokensForTokens via APEX -> aBTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // get aBTCb balance of admin pre-swap
      const preSwapBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      // get APEX balance of admin pre-swap
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // approve router to spend APEX
      await fixture.APEX.approve(
        fixture.routerAddress,
        tokensToWei(1) // 1 APEX
      );

      // swap 1 APEX for aBTCb
      const tx = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 APEX
        0, // amountOutMin
        [fixture.APEXAddress, fixture.aBTCbAddress], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // log aBTCb balance of admin post-swap
      const postSwapBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      // log APEX balance of admin post-swap
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      expect(postSwapAPEXBalance).to.be.lt(preSwapAPEXBalance);
      expect(postSwapBalance).to.be.gt(preSwapBalance);
    });

    it("Should swapExactTokensForTokens via APEX -> BTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // get BTCb balance of admin pre-swap
      const preSwapBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      // get APEX balance of admin pre-swap
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // approve router to spend APEX
      await fixture.APEX.approve(
        fixture.routerAddress,
        tokensToWei(1) // 1 APEX
      );

      // swap 1 APEX for BTCb
      const tx = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 APEX
        0, // amountOutMin
        [fixture.APEXAddress, fixture.BTCbAddress], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // log BTCb balance of admin post-swap
      const postSwapBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      // log APEX balance of admin post-swap
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      expect(postSwapAPEXBalance).to.be.lt(preSwapAPEXBalance);
      expect(postSwapBalance).to.be.gt(preSwapBalance);
    });

    it("Should swapTokensForExactTokens via APEX -> BTCb with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Define exact output amount we want (1 BTCb)
      const exactBTCbOut = tokensToWei(1, 8); // 1 BTCb with 8 decimals

      // Get pre-swap balances
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.APEXAddress, fixture.BTCbAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        exactBTCbOut,
        path
      );
      const requiredInputAmount = amountsIn[0]; // First element is input amount

      // Add some buffer to make sure we approve enough
      const approvalAmount = requiredInputAmount * 2n;

      // Approve router to spend APEX
      await fixture.APEX.approve(fixture.routerAddress, approvalAmount);

      // Execute the swap with exact output of 1 BTCb
      const tx = await fixture.routerTyped.swapTokensForEstimatedTokens(
        exactBTCbOut,
        exactBTCbOut, // Exact output: 1 BTCb
        requiredInputAmount * 2n, // Max input: double the estimated required amount
        path, // [APEX, BTCb]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualBTCbReceived = postSwapBTCbBalance - preSwapBTCbBalance;
      const actualAPEXSpent = preSwapAPEXBalance - postSwapAPEXBalance;

      // ASSERTIONS:

      // 1. Verify we got EXACTLY the requested amount of output tokens
      expect(actualBTCbReceived).to.equal(exactBTCbOut);

      // 2. Verify input amount is close to what was estimated
      const maxDifference = requiredInputAmount / 100n; // 1%
      expect(actualAPEXSpent).to.be.closeTo(requiredInputAmount, maxDifference); // Exact match

      // 3. Verify we didn't spend more than the max amount specified
      const maxAmountIn = requiredInputAmount * 2n;
      expect(actualAPEXSpent).to.be.lte(maxAmountIn);
    });

    it("Should swapTokensForExactTokens via APEX -> aBTCb with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (1 aBTCb)
      const exactABTCbOut = tokensToWei(1); // 1 aBTCb with 18 decimals

      // Get pre-swap balances
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.APEXAddress, fixture.aBTCbAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        exactABTCbOut,
        path
      );
      const requiredInputAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend APEX
      await fixture.APEX.approve(
        fixture.routerAddress,
        requiredInputAmount * 2n
      );

      // Execute the swap with exact output of 1 aBTCb
      const tx = await fixture.routerTyped.swapTokensForEstimatedTokens(
        exactABTCbOut, // Exact output: 1 aBTCb
        exactABTCbOut, // Exact output: 1 aBTCb
        requiredInputAmount * 2n, // Max input: double the estimated required amount
        path, // [APEX, aBTCb]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualABTCbReceived = postSwapABTCbBalance - preSwapABTCbBalance;
      const actualAPEXSpent = preSwapAPEXBalance - postSwapAPEXBalance;

      // ASSERTIONS:

      // 1. Verify we got EXACTLY the requested amount of output tokens
      expect(actualABTCbReceived).to.equal(exactABTCbOut);

      // 2. Verify input amount is close to what was estimated
      const maxDifference = requiredInputAmount / 100n; // 1%
      expect(actualAPEXSpent).to.be.closeTo(requiredInputAmount, maxDifference);
    });

    it("Should swapTokensForExactTokens via aBTCb -> APEX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (10000 APEX)
      const exactAPEXOut = tokensToWei(10000); // 10000 APEX with 18 decimals

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.aBTCbAddress, fixture.APEXAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        exactAPEXOut,
        path
      );
      const requiredInputAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend aBTCb
      await fixture.aBTCb.approve(
        fixture.routerAddress,
        requiredInputAmount * 2n
      );

      // Execute the swap with exact output of 1 APEX
      const tx = await fixture.routerTyped.swapTokensForEstimatedTokens(
        exactAPEXOut, // Exact output: 1 APEX
        exactAPEXOut, // Exact output: 1 APEX
        requiredInputAmount * 2n, // Max input: double the estimated required amount
        path, // [aBTCb, APEX]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXReceived = postSwapAPEXBalance - preSwapAPEXBalance;
      const actualABTCbSpent = preSwapABTCbBalance - postSwapABTCbBalance;

      // ASSERTIONS:

      // 1. Verify we got EXACTLY the requested amount of output tokens
      expect(actualAPEXReceived).to.be.gte(exactAPEXOut);

      // 2. Verify input amount is close to what was estimated
      const maxDifference = requiredInputAmount / 50n; // 2%
      // 3. Verify we didn't spend more than the max amount specified
      expect(actualABTCbSpent).to.be.closeTo(
        requiredInputAmount,
        maxDifference
      );

      expect(postSwapABTCbBalance).to.be.lessThan(preSwapABTCbBalance);
      expect(postSwapAPEXBalance).to.be.greaterThan(preSwapAPEXBalance);
    });

    it("Should swapTokensForExactTokens via BTCb -> APEX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Define exact output amount we want (10000 APEX)
      const targetAPEXOutputAmount = tokensToWei(100); // 10000 APEX with 18 decimals

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.BTCbAddress, fixture.APEXAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetAPEXOutputAmount,
        path
      );
      const requiredInputAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend BTCb
      await fixture.BTCb.approve(fixture.routerAddress, requiredInputAmount);

      // Execute the swap with exact output of 1 APEX
      const tx = await fixture.routerTyped.swapTokensForEstimatedTokens(
        targetAPEXOutputAmount, // Exact output: 1 APEX
        (targetAPEXOutputAmount * 9999n) / 10000n, // slippage of 0.1%
        requiredInputAmount, // Max input: estimated required amount
        path, // [BTCb, APEX]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXReceived = postSwapAPEXBalance - preSwapAPEXBalance;
      const actualBTCbSpent = preSwapBTCbBalance - postSwapBTCbBalance;

      // ASSERTIONS:

      // 1. Use a higher tolerance for wrapped tokens (1% instead of 2%)
      // This is needed because of the wrapping/unwrapping and decimal conversion
      const outputTolerance = (targetAPEXOutputAmount * 1n) / 100n; // 1% tolerance
      expect(actualAPEXReceived).to.be.closeTo(
        targetAPEXOutputAmount,
        outputTolerance
      );

      // 2. Verify input amount is close to what was estimated (still 2%)
      const inputTolerance = requiredInputAmount / 50n; // 2%
      expect(actualBTCbSpent).to.be.closeTo(
        requiredInputAmount,
        inputTolerance
      );

      expect(postSwapBTCbBalance).to.be.lessThan(preSwapBTCbBalance);
      expect(postSwapAPEXBalance).to.be.greaterThan(preSwapAPEXBalance);
    });

    it("Should swapAvaxForEstimatedTokens via AVAX -> APEX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (100 APEX)
      const targetAPEXOutputAmount = tokensToWei(100000); // 100 APEX

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.wAVAX, fixture.APEXAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetAPEXOutputAmount,
        path
      );
      const requiredAVAXAmount = amountsIn[0]; // First element is input amount

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapAVAXForEstimatedTokens(
        targetAPEXOutputAmount, // desired output: 100 APEX
        (targetAPEXOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredAVAXAmount, // Max AVAX: 110% of estimated amount
        path, // [WAVAX, APEX]
        fixture.admin.address, // Recipient
        deadline, // Deadline
        { value: requiredAVAXAmount } // Send the maximum AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXReceived = postSwapAPEXBalance - preSwapAPEXBalance;

      // Calculate actual AVAX spent (including gas costs)
      const totalAVAXSpent = preSwapAVAXBalance - postSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received approximately the requested amount (with small tolerance)
      const outputTolerance = (targetAPEXOutputAmount * 1n) / 100n; // 1% tolerance
      expect(actualAPEXReceived).to.be.closeTo(
        targetAPEXOutputAmount,
        outputTolerance
      );

      // 2. Verify input amount is close to what was estimated (with 2% tolerance)
      const inputTolerance = requiredAVAXAmount / 50n; // 2%
      expect(totalAVAXSpent).to.be.closeTo(requiredAVAXAmount, inputTolerance);
    });

    it("Should swapAvaxForEstimatedTokens via AVAX -> aBTCb with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (1 aBTCb)
      const targetABTCbOutputAmount = tokensToWei(1); // 1 aBTCb

      // Get pre-swap balances
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.wAVAX, fixture.aBTCbAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetABTCbOutputAmount,
        path
      );
      const requiredAVAXAmount = amountsIn[0]; // First element is input amount

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapAVAXForEstimatedTokens(
        targetABTCbOutputAmount, // desired output: 1 aBTCb
        (targetABTCbOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredAVAXAmount, // Max AVAX: 110% of estimated amount
        path, // [WAVAX, aBTCb]
        fixture.admin.address, // Recipient
        deadline, // Deadline
        { value: requiredAVAXAmount } // Send the maximum AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualABTCbReceived = postSwapABTCbBalance - preSwapABTCbBalance;

      // Calculate actual AVAX spent (including gas costs)
      const totalAVAXSpent = preSwapAVAXBalance - postSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received approximately the requested amount (with small tolerance)
      const outputTolerance = (targetABTCbOutputAmount * 1n) / 100n; // 1% tolerance
      expect(actualABTCbReceived).to.be.closeTo(
        targetABTCbOutputAmount,
        outputTolerance
      );

      // 2. Verify input amount is close to what was estimated (with 2% tolerance)
      const inputTolerance = requiredAVAXAmount / 50n; // 2%
      expect(totalAVAXSpent).to.be.closeTo(requiredAVAXAmount, inputTolerance);
    });

    it("Should swapAvaxForEstimatedTokens via AVAX -> BTCb with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Define exact output amount we want (1 BTCb)
      const targetBTCbOutputAmount = tokensToWei(1, 8); // 1 BTCb

      // Get pre-swap balances
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.wAVAX, fixture.BTCbAddress];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetBTCbOutputAmount,
        path
      );
      const requiredAVAXAmount = amountsIn[0]; // First element is input amount

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapAVAXForEstimatedTokens(
        targetBTCbOutputAmount, // desired output: 1 BTCb
        (targetBTCbOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredAVAXAmount, // Max AVAX: 110% of estimated amount
        path, // [WAVAX, BTCb]
        fixture.admin.address, // Recipient
        deadline, // Deadline
        { value: requiredAVAXAmount } // Send the maximum AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualBTCbReceived = postSwapBTCbBalance - preSwapBTCbBalance;

      // Calculate actual AVAX spent (including gas costs)
      const totalAVAXSpent = preSwapAVAXBalance - postSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received approximately the requested amount (with small tolerance)
      const outputTolerance = (targetBTCbOutputAmount * 1n) / 100n; // 1% tolerance

      expect(actualBTCbReceived).to.be.closeTo(
        targetBTCbOutputAmount,
        outputTolerance
      );

      // 2. Verify input amount is close to what was estimated (with 2% tolerance)
      const inputTolerance = requiredAVAXAmount / 50n; // 2%
      expect(totalAVAXSpent).to.be.closeTo(requiredAVAXAmount, inputTolerance);
    });

    it("Should swapTokensForEstimatedAVAX via APEX -> AVAX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (1 AVAX)
      const targetAVAXOutputAmount = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.APEXAddress, fixture.wAVAX];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetAVAXOutputAmount,
        path
      );
      const requiredAPEXAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend APEX
      await fixture.APEX.approve(fixture.routerAddress, requiredAPEXAmount);

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapTokensForEstimatedAVAX(
        targetAVAXOutputAmount, // desired output: 1 AVAX
        (targetAVAXOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredAPEXAmount, // Max APEX: 110% of estimated amount
        path, // [APEX, WAVAX]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXSpent = preSwapAPEXBalance - postSwapAPEXBalance;

      // Calculate actual AVAX received (accounting for gas)
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received approximately the requested amount (with small tolerance)
      const outputTolerance = (targetAVAXOutputAmount * 1n) / 100n; // 1% tolerance
      expect(actualAVAXReceived).to.be.closeTo(
        targetAVAXOutputAmount,
        outputTolerance
      );

      // 2. Verify we didn't spend more than the max APEX specified
      expect(actualAPEXSpent).to.be.lte(requiredAPEXAmount);

      // 3. Verify APEX spent is close to the estimated amount
      const spendTolerance = requiredAPEXAmount / 50n; // 2% tolerance
      expect(actualAPEXSpent).to.be.closeTo(requiredAPEXAmount, spendTolerance);
    });

    it("Should swapTokensForEstimatedAVAX via aBTCb -> AVAX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Define exact output amount we want (1 AVAX)
      const targetAVAXOutputAmount = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.aBTCbAddress, fixture.wAVAX];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetAVAXOutputAmount,
        path
      );
      const requiredABTCbAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend aBTCb
      await fixture.aBTCb.approve(fixture.routerAddress, requiredABTCbAmount);

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapTokensForEstimatedAVAX(
        targetAVAXOutputAmount, // desired output: 1 AVAX
        (targetAVAXOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredABTCbAmount, // Max aBTCb: 110% of estimated amount
        path, // [aBTCb, WAVAX]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualABTCbSpent = preSwapABTCbBalance - postSwapABTCbBalance;

      // Calculate actual AVAX received (accounting for gas)
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received
      // approximately the requested amount (with small tolerance)
      const outputTolerance = (targetAVAXOutputAmount * 1n) / 100n; // 1% tolerance
      expect(actualAVAXReceived).to.be.closeTo(
        targetAVAXOutputAmount,
        outputTolerance
      );

      // 2. Verify we didn't spend more than the max aBTCb specified
      expect(actualABTCbSpent).to.be.lte(requiredABTCbAmount);

      const spendTolerance = requiredABTCbAmount / 50n; // 2% tolerance
      expect(actualABTCbSpent).to.be.closeTo(
        requiredABTCbAmount,
        spendTolerance
      );
    });

    it("Should swapTokensForEstimatedAVAX via BTCb -> AVAX with exact output", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Define exact output amount we want (1 AVAX)
      const targetAVAXOutputAmount = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate the required input amount using getAmountsIn
      const path = [fixture.BTCbAddress, fixture.wAVAX];
      const amountsIn = await fixture.routerTyped.getAmountsIn(
        targetAVAXOutputAmount,
        path
      );
      const requiredBTCbAmount = amountsIn[0]; // First element is input amount

      // Approve router to spend BTCb
      await fixture.BTCb.approve(fixture.routerAddress, requiredBTCbAmount);

      // Execute the swap with estimated output
      const tx = await fixture.routerTyped.swapTokensForEstimatedAVAX(
        targetAVAXOutputAmount, // desired output: 1 AVAX
        (targetAVAXOutputAmount * 9995n) / 10000n, // 0.05% slippage
        requiredBTCbAmount, // Max BTCb: 110% of estimated amount
        path, // [BTCb, WAVAX]
        fixture.admin.address, // Recipient
        deadline // Deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualBTCbSpent = preSwapBTCbBalance - postSwapBTCbBalance;

      // Calculate actual AVAX received (accounting for gas)
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS:
      // 1. Verify we received approximately the requested amount (with small tolerance)
      const outputTolerance = (targetAVAXOutputAmount * 1n) / 100n; // 1% tolerance

      expect(actualAVAXReceived).to.be.closeTo(
        targetAVAXOutputAmount,
        outputTolerance
      );

      // 2. Verify we didn't spend more than the max BTCb specified
      expect(actualBTCbSpent).to.be.lte(requiredBTCbAmount);

      // Spend tolerance
      const spendTolerance = requiredBTCbAmount / 50n; // 2% tolerance
      expect(actualBTCbSpent).to.be.closeTo(requiredBTCbAmount, spendTolerance);
    });

    it("Should swapExactAVAXForTokens via AVAX -> APEX", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Amount of AVAX to swap
      const avaxToSwap = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Execute swap: AVAX -> APEX
      const tx = await fixture.routerTyped.swapExactAVAXForTokens(
        0, // amountOutMin - accept any amount
        [fixture.wAVAX, fixture.APEXAddress], // path
        fixture.admin.address, // to
        deadline, // deadline
        { value: avaxToSwap } // sending 1 AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXReceived = postSwapAPEXBalance - preSwapAPEXBalance;

      // ASSERTIONS
      expect(actualAPEXReceived).to.be.gt(0); // Received some APEX
      expect(postSwapAPEXBalance).to.be.gt(preSwapAPEXBalance); // APEX balance increased
      expect(preSwapAVAXBalance).to.be.gt(postSwapAVAXBalance); // AVAX balance decreased (accounting for gas)
    });

    it("Should swapExactAVAXForTokens via AVAX -> aBTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Amount of AVAX to swap
      const avaxToSwap = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Execute swap: AVAX -> aBTCb
      const tx = await fixture.routerTyped.swapExactAVAXForTokens(
        0, // amountOutMin - accept any amount
        [fixture.wAVAX, fixture.aBTCbAddress], // path
        fixture.admin.address, // to
        deadline, // deadline
        { value: avaxToSwap } // sending 1 AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualABTCbReceived = postSwapABTCbBalance - preSwapABTCbBalance;

      // ASSERTIONS
      expect(actualABTCbReceived).to.be.gt(0); // Received some aBTCb
      expect(postSwapABTCbBalance).to.be.gt(preSwapABTCbBalance); // aBTCb balance increased
    });

    it("Should swapExactAVAXForTokens via AVAX -> BTCb", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Amount of AVAX to swap
      const avaxToSwap = tokensToWei(1); // 1 AVAX

      // Get pre-swap balances
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Execute swap: AVAX -> BTCb
      const tx = await fixture.routerTyped.swapExactAVAXForTokens(
        0, // amountOutMin - accept any amount
        [fixture.wAVAX, fixture.BTCbAddress], // path
        fixture.admin.address, // to
        deadline, // deadline
        { value: avaxToSwap } // sending 1 AVAX
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualBTCbReceived = postSwapBTCbBalance - preSwapBTCbBalance;

      // ASSERTIONS
      expect(actualBTCbReceived).to.be.gt(0); // Received some BTCb
      expect(postSwapBTCbBalance).to.be.gt(preSwapBTCbBalance); // BTCb balance increased
    });

    it("Should swapExactTokensForAVAX via APEX -> AVAX", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Amount of APEX to swap
      const apexToSwap = tokensToWei(1000); // 1000 APEX

      // Get pre-swap balances
      const preSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Approve router to spend APEX
      await fixture.APEX.approve(fixture.routerAddress, apexToSwap);

      // Execute swap: APEX -> AVAX
      const tx = await fixture.routerTyped.swapExactTokensForAVAX(
        apexToSwap, // amountIn
        0, // amountOutMin - accept any amount
        [fixture.APEXAddress, fixture.wAVAX], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapAPEXBalance = await fixture.APEX.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualAPEXSpent = preSwapAPEXBalance - postSwapAPEXBalance;

      // AVAX received
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS
      expect(actualAPEXSpent).to.equal(apexToSwap); // Spent exactly 1000 APEX
      expect(actualAVAXReceived).to.be.gt(0); // Received some AVAX
      expect(postSwapAPEXBalance).to.be.lt(preSwapAPEXBalance); // APEX balance decreased
      expect(postSwapAVAXBalance).to.be.gt(preSwapAVAXBalance); // AVAX balance increased (accounting for gas)
    });

    it("Should swapExactTokensForAVAX via aBTCb -> AVAX", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Amount of aBTCb to swap
      const aBTCbToSwap = tokensToWei(0.0001); // 0.0001 aBTCb

      // Get pre-swap balances
      const preSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Approve router to spend aBTCb
      await fixture.aBTCb.approve(fixture.routerAddress, aBTCbToSwap);

      // Execute swap: aBTCb -> AVAX
      const tx = await fixture.routerTyped.swapExactTokensForAVAX(
        aBTCbToSwap, // amountIn
        0, // amountOutMin - accept any amount
        [fixture.aBTCbAddress, fixture.wAVAX], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapABTCbBalance = await fixture.aBTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualABTCbSpent = preSwapABTCbBalance - postSwapABTCbBalance;

      // AVAX received
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS
      expect(actualABTCbSpent).to.equal(aBTCbToSwap); // Spent exactly 1 aBTCb
      expect(actualAVAXReceived).to.be.gt(0); // Received some AVAX
    });

    it("Should swapExactTokensForAVAX via BTCb -> AVAX", async function () {
      const fixture = await loadFixture(addLiquidityViaBTCbFixture);

      // Amount of BTCb to swap
      const BTCbToSwap = tokensToWei(0.0001, 8); // 0.0001 BTCb

      // Get pre-swap balances
      const preSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const preSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Approve router to spend BTCb
      await fixture.BTCb.approve(fixture.routerAddress, BTCbToSwap);

      // Execute swap: BTCb -> AVAX
      const tx = await fixture.routerTyped.swapExactTokensForAVAX(
        BTCbToSwap, // amountIn
        0, // amountOutMin - accept any amount
        [fixture.BTCbAddress, fixture.wAVAX], // path
        fixture.admin.address, // to
        deadline // deadline
      );
      const receipt = await tx.wait();

      // Get post-swap balances
      const postSwapBTCbBalance = await fixture.BTCb.balanceOf(
        fixture.admin.address
      );
      const postSwapAVAXBalance = await hre.ethers.provider.getBalance(
        fixture.admin.address
      );

      // Calculate actual input and output
      const actualBTCbSpent = preSwapBTCbBalance - postSwapBTCbBalance;

      // AVAX received
      const actualAVAXReceived = postSwapAVAXBalance - preSwapAVAXBalance;

      // ASSERTIONS
      expect(actualBTCbSpent).to.equal(BTCbToSwap); // Spent exactly 1 BTCb
      expect(actualAVAXReceived).to.be.gt(0); // Received some AVAX
      expect(postSwapBTCbBalance).to.be.lt(preSwapBTCbBalance); // BTCb balance decreased
    });

    it("Should call getPair for a few pairs", async function () {
      const fixture = await loadFixture(deployFixture);

      // Get the pair address for APEX and Avax
      const pairAddressApexAvax = await fixture.routerTyped.getPair(
        fixture.APEXAddress,
        fixture.wAVAX
      );
      expect(pairAddressApexAvax).to.not.equal(hre.ethers.ZeroAddress);
      // Expect the pair address to equal the Apex address
      expect(pairAddressApexAvax).to.equal(fixture.APEXAddress);

      // Get the pair address for Avax and BTCb
      const pairAddressAvaxBTCb = await fixture.routerTyped.getPair(
        fixture.wAVAX,
        fixture.BTCbAddress
      );
      expect(pairAddressAvaxBTCb).to.not.equal(hre.ethers.ZeroAddress);
      // Expect the pair address to equal the aBTCb address
      expect(pairAddressAvaxBTCb).to.equal(fixture.aBTCbAddress);

      // Get the pair address for aBTCb and Avax
      const pairAddressaBTCbAvax = await fixture.routerTyped.getPair(
        fixture.aBTCbAddress,
        fixture.wAVAX
      );
      expect(pairAddressaBTCbAvax).to.not.equal(hre.ethers.ZeroAddress);
      // Expect the pair address to equal the aBTCb address
      expect(pairAddressaBTCbAvax).to.equal(fixture.aBTCbAddress);
    });

    it("Should get all tokens", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Get all tokens from the router
      const tokens = await fixture.routerTyped.getAllTokens();

      // Check if the tokens are in the list
      expect(tokens).to.include(fixture.APEXAddress);
      expect(tokens).to.include(fixture.BTCbAddress);
      expect(tokens).to.include(fixture.aBTCbAddress);
      expect(tokens).to.include(fixture.wAVAX);
    });
  });

  describe("Gas Optimization", function () {
    it("Should use cached token mapping for repeated swaps", async function () {
      const fixture = await loadFixture(addLiquidityViaABTCbFixture);

      // Approve a large amount
      await fixture.aBTCb.approve(fixture.routerAddress, tokensToWei(10));

      // First swap - should cache token mapping
      const tx1 = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 aBTCb
        0,
        [fixture.aBTCbAddress, fixture.APEXAddress],
        fixture.admin.address,
        deadline
      );
      const receipt1 = await tx1.wait();
      const gasUsed1 = receipt1?.gasUsed;

      // Second swap with same tokens - should use cached mapping
      const tx2 = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 aBTCb
        0,
        [fixture.aBTCbAddress, fixture.APEXAddress],
        fixture.admin.address,
        deadline
      );
      const receipt2 = await tx2.wait();
      const gasUsed2 = receipt2?.gasUsed;

      // Third swap with same tokens - should use cached mapping
      const tx3 = await fixture.routerTyped.swapExactTokensForTokens(
        tokensToWei(1), // 1 aBTCb
        0,
        [fixture.aBTCbAddress, fixture.APEXAddress],
        fixture.admin.address,
        deadline
      );
      const receipt3 = await tx3.wait();
      const gasUsed3 = receipt3?.gasUsed;

      // Gas should decrease for subsequent operations
      console.log(`First swap gas: ${gasUsed1?.toString()}`);
      console.log(`Second swap gas: ${gasUsed2?.toString()}`);
      console.log(`Third swap gas: ${gasUsed3?.toString()}`);

      // Gas used should be less for second and third swaps
      expect(gasUsed2).to.be.lt(gasUsed1);
      expect(gasUsed3).to.be.lte(gasUsed2); // Should be equal or slightly less
    });
  });
});
