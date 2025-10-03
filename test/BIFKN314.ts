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

describe("BIFKNFACTORY_TEST", function () {
  let bifkn314Factory: BIFKN314Factory;
  let bifkn314Factory2: BIFKN314Factory;
  let bifkn314: BIFKN314;
  let bifkn314LP: BIFKN314LP;
  let owner: SignerWithAddress,
    addr1: SignerWithAddress,
    addr2: SignerWithAddress,
    addr3: SignerWithAddress;
  let bifkn314Address: string;
  let bifkn314LPAddress: string;
  let deadAddress = "0x000000000000000000000000000000000000dEaD";
  let zeroAddress = "0x0000000000000000000000000000000000000000";
  let tradingFees = 100; // 1%
  let maxWalletPercent = 0;
  let ranByteCodeSize = 0;
  let deadline = 0;

  beforeEach(async function () {
    if (ranByteCodeSize == 0) {
      await hre.run("compile");

      const artifactsPath =
        "../artifacts/contracts/BIFKN314Factory.sol/BIFKN314Factory.json"; // Adjust path as needed
      const artifact = require(artifactsPath);
      // The bytecode string is prefixed with '0x', so each byte is represented by 2 characters after '0x'
      const bytecodeSize = (artifact.bytecode.length - 2) / 2;

      console.log(`Bytecode size of BIFKN314Factory: ${bytecodeSize} bytes`);

      const artifactsPath2 =
        "../artifacts/contracts/BIFKN314.sol/BIFKN314.json"; // Adjust path as needed
      const artifact2 = require(artifactsPath2);
      // The bytecode string is prefixed with '0x', so each byte is represented by 2 characters after '0x'
      const bytecodeSize2 = (artifact2.bytecode.length - 2) / 2;

      console.log(`Bytecode size of BIFKN314: ${bytecodeSize2} bytes`);
    }
    ranByteCodeSize = 1;

    // Get signers
    [owner, addr1, addr2, addr3] = await hre.ethers.getSigners();

    bifkn314 = await new BIFKN314__factory(owner).deploy();

    bifkn314Factory = await new BIFKN314Factory__factory(owner).deploy(
      hre.ethers.parseEther("1"),
      await bifkn314.getAddress(),
      zeroAddress
    );

    await bifkn314Factory.setFeeTo(owner.address);
    await bifkn314Factory.unpause();

    bifkn314 = BIFKN314__factory.connect(
      await bifkn314Factory.bifkn314Implementation(),
      owner
    );

    await bifkn314Factory
      .connect(addr1)
      .deployBIFKN314(
        "B",
        "B",
        hre.ethers.parseEther("1000000000"),
        addr1.address,
        tradingFees,
        maxWalletPercent,
        "",
        { value: hre.ethers.parseEther("1") }
      );

    bifkn314Factory2 = await new BIFKN314Factory__factory(owner).deploy(
      hre.ethers.parseEther("1"),
      await bifkn314.getAddress(),
      await bifkn314Factory.getAddress()
    );

    await bifkn314Factory2.initializeFromPreviousFactory(0, 0);
    await bifkn314Factory2.setFeeTo(owner.address);
    await bifkn314Factory2.unpause();

    await bifkn314Factory2
      .connect(addr1)
      .deployBIFKN314(
        "C",
        "C",
        hre.ethers.parseEther("1000000000"),
        addr1.address,
        tradingFees,
        maxWalletPercent,
        "",
        { value: hre.ethers.parseEther("1") }
      );

    // call to get the last bifkn314 address from the factory contract via the all314s array
    bifkn314Address = await bifkn314Factory.allTokens(
      (await bifkn314Factory.allTokensLength()) - 1n
    );

    bifkn314 = BIFKN314__factory.connect(bifkn314Address, addr1);
    bifkn314LPAddress = await bifkn314.liquidityToken();
    bifkn314LP = BIFKN314LP__factory.connect(bifkn314LPAddress, addr1);
    await BIFKN314__factory.connect(bifkn314Address, addr1).setTradingEnabled();

    const currentBlock = await hre.ethers.provider.getBlock("latest");
    const currentTimestamp = currentBlock?.timestamp;
    deadline = currentTimestamp ? currentTimestamp + 10 : 0;
  });

  it("Should add liquidity to the bifkn314 contract", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await expect(
      bifkn314
        .connect(addr1)
        .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount })
    ).to.emit(bifkn314, "AddLiquidity");
    // Fetch new balances after adding liquidity
    const contractTokenBalance = await bifkn314.getTokensInContract();
    const contractEthBalance = await hre.ethers.provider.getBalance(
      bifkn314Address
    );
    const addr1LpBalance = await bifkn314LP.balanceOf(addr1.address);
    const deadAddressLpBalance = await bifkn314LP.balanceOf(deadAddress);
    // Token balance in the contract should have increased by `tokenAmount`
    expect(contractTokenBalance).to.equal(tokenAmount);

    // ETH balance in the contract should be `ethAmount`
    expect(contractEthBalance).to.equal(ethAmount);

    // LP token balance of addr1 should be greater than 0
    expect(addr1LpBalance).to.be.gt(0);

    // LP token balance of zero address should be greater than 0
    expect(deadAddressLpBalance).to.be.gt(0);
  });

  // it should test the remove liquidity function
  it("Should remove liquidity from the bifkn314 contract", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const lpBalance = await bifkn314LP.balanceOf(addr1.address);

    // approve the bifkn314 contract to spend LP tokens
    await bifkn314LP.connect(addr1).approve(bifkn314Address, lpBalance);

    await expect(
      bifkn314.connect(addr1).removeLiquidity(lpBalance, addr1, deadline)
    ).to.emit(bifkn314, "RemoveLiquidity"); // Assuming an event `RemoveLiquidity` is emitted

    // Fetch new balances after removing liquidity
    const contractTokenBalance = await bifkn314.getTokensInContract();
    const contractEthBalance = await hre.ethers.provider.getBalance(
      bifkn314Address
    );
    const addr1LpBalance = await bifkn314LP.balanceOf(addr1.address);
    const deadAddressLpBalance = await bifkn314LP.balanceOf(deadAddress);

    // // Token balance in the contract should have decreased by `tokenAmount`
    // expect(contractTokenBalance).to.equal(0);

    // // ETH balance in the contract should be 0
    // expect(contractEthBalance).to.equal(0);

    // LP token balance of addr1 should be 0
    expect(addr1LpBalance).to.equal(0);

    // LP token balance of zero address should be greater than 0
    expect(deadAddressLpBalance).to.be.gt(0);
  });

  // it should test the swap function
  it("Should swap native on the bifkn314 contract", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");
    const ethSwapAmount = hre.ethers.parseEther("0.001");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const addr1TokenBalancePre = await bifkn314.balanceOf(addr1.address);
    const addr1EthBalancePre = await hre.ethers.provider.getBalance(
      addr1.address
    );

    await expect(
      bifkn314.connect(addr1).swapNativeToToken(0, deadline, {
        value: ethSwapAmount,
      })
    ).to.emit(bifkn314, "Swap"); // Assuming an event `Swap` is emitted
    // Fetch new balances after swapping tokens
    const contractTokenBalance = await bifkn314.getTokensInContract();
    const contractEthBalance = await hre.ethers.provider.getBalance(
      bifkn314Address
    );
    const addr1TokenBalancePost = await bifkn314.balanceOf(addr1.address);
    const addr1EthBalancePost = await hre.ethers.provider.getBalance(
      addr1.address
    );
    const deadAddressLpBalance = await bifkn314LP.balanceOf(deadAddress);
    // token balance in the addr1 should have increased
    expect(addr1TokenBalancePost).to.be.gt(addr1TokenBalancePre);

    // ETH balance in the addr1 should have decreased
    expect(addr1EthBalancePost).to.be.lt(addr1EthBalancePre);

    // accruedTradingFee should be greater than 0
    if (tradingFees > 0)
      expect(await bifkn314.accruedNativeTradingFees()).to.be.gt(0);
  });

  // it should test the swap function
  it("Should swap tokens on the bifkn314 contract", async function () {
    const tokenAmount = hre.ethers.parseEther("10000000");
    const ethAmount = hre.ethers.parseEther("5");
    const tokenSoldAmount = hre.ethers.parseEther("5000000");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const addr1TokenBalancePre = await bifkn314.balanceOf(addr1.address);
    const addr1EthBalancePre = await hre.ethers.provider.getBalance(
      addr1.address
    );

    await expect(
      bifkn314.connect(addr1).swapTokenToNative(tokenSoldAmount, 0, deadline)
    ).to.emit(bifkn314, "Swap"); // Assuming an event `Swap` is emitted

    // Fetch new balances after swapping tokens
    const addr1TokenBalancePost = await bifkn314.balanceOf(addr1.address);
    const addr1EthBalancePost = await hre.ethers.provider.getBalance(
      addr1.address
    );
    const deadAddressLpBalance = await bifkn314LP.balanceOf(deadAddress);

    // token balance in the addr1 should have decreased
    expect(addr1TokenBalancePost).to.be.lt(addr1TokenBalancePre);

    // ETH balance in the addr1 should have increased
    expect(addr1EthBalancePost).to.be.gt(addr1EthBalancePre);
  });

  // it should test the getAmountOut function
  it("Should get the amount out of the bifkn314 contract", async function () {
    const tokenAmount = hre.ethers.parseEther("10000000");
    const ethAmount = hre.ethers.parseEther("5");
    const tokenSoldAmount = hre.ethers.parseEther("5000000");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const amountOut = await bifkn314.getAmountOut(
      tokenSoldAmount,
      tokenAmount,
      ethAmount
    );
  });

  // it should revert if liquidity is added with 0 eth
  it("Should revert if liquidity is added with 0 eth", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0");

    await expect(
      bifkn314
        .connect(addr1)
        .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount })
    ).to.be.revertedWithCustomError(bifkn314, "AmountMustBeGreaterThanZero");
  });

  // it should revert if liquidity is added with 0 tokens
  it("Should revert if liquidity is added with 0 tokens", async function () {
    const tokenAmount = hre.ethers.parseEther("0");
    const ethAmount = hre.ethers.parseEther("0.01");

    await expect(
      bifkn314
        .connect(addr1)
        .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount })
    ).to.be.revertedWithCustomError(bifkn314, "AmountMustBeGreaterThanZero");
  });

  // it should revert if liquidity is removed with 0 lp tokens
  it("Should revert if liquidity is removed with 0 lp tokens", async function () {
    // add liquidity first
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const lpAmount = hre.ethers.parseEther("0");

    await expect(
      bifkn314.connect(addr1).removeLiquidity(lpAmount, addr1, deadline)
    ).to.be.revertedWithCustomError(bifkn314, "AmountMustBeGreaterThanZero");
  });

  // it should revert if swap is done with 0 eth
  it("Should revert if swap is done with 0 eth", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    await expect(
      bifkn314.connect(addr1).swapNativeToToken(0, deadline, { value: 0 })
    ).to.be.revertedWithCustomError(bifkn314, "AmountMustBeGreaterThanZero");
  });

  // it should revert if swap is done with 0 tokens
  it("Should revert if swap is done with 0 tokens", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    await expect(
      bifkn314.connect(addr1).swapTokenToNative(0, 0, deadline)
    ).to.be.revertedWithCustomError(bifkn314, "AmountMustBeGreaterThanZero");
  });

  it("Should not revert if swap is done with 1000 tokens", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");
    const tokenSoldAmount = hre.ethers.parseEther("1000");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    await expect(
      bifkn314.connect(addr1).swapTokenToNative(tokenSoldAmount, 0, deadline)
    ).to.not.be.reverted;
  });

  // it should not revert if swap is done with .0001 eth
  it("Should not revert if swap is done with .0001 eth", async function () {
    const tokenAmount = hre.ethers.parseEther("500000");
    const ethAmount = hre.ethers.parseEther("0.01");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    await expect(
      bifkn314.connect(addr1).swapNativeToToken(0, deadline, {
        value: hre.ethers.parseEther("0.0001"),
      })
    ).to.not.be.reverted;
  });

  it("Simulate complex liquidity and swap interactions", async function () {
    // Send 10,000 tokens to addr2
    await bifkn314
      .connect(addr1)
      .transfer(addr2.address, hre.ethers.parseEther("10000"));

    // addr1 adds liquidity with 5 ETH and 250,000 tokens
    await bifkn314
      .connect(addr1)
      .addLiquidity(hre.ethers.parseEther("250000"), addr1, deadline, {
        value: hre.ethers.parseEther("5"),
      });

    // Calculate ETH needed for 100,000 tokens
    const tokenAmount = hre.ethers.parseEther("100000");
    // use getReserves to get the current reserves and calculate how much eth is needed
    const reserves = await bifkn314.getReserves();
    // calculate the amount of eth needed for 100,000 tokens based on the current reserves
    const nativeAmountNeeded = (tokenAmount * reserves[0]) / reserves[1];

    // Simulate the blockchain state at this point to ensure consistent behavior in the test
    await hre.network.provider.send("evm_mine");

    // Initiate adding liquidity with another 100,000 tokens by addr1
    const addLiquidityTx = bifkn314
      .connect(addr1)
      .addLiquidity(hre.ethers.parseEther("100000"), addr1, deadline, {
        value: nativeAmountNeeded,
      });

    // While that transaction is pending, addr2 sends 5,000 tokens to the contract to trigger an autoswap
    const transferTx = bifkn314
      .connect(addr2)
      .transfer(bifkn314.getAddress(), hre.ethers.parseEther("5000"));

    // Wait for the add liquidity transaction to complete
    await expect(addLiquidityTx).to.emit(bifkn314, "AddLiquidity");
    await expect(transferTx).to.emit(bifkn314, "Swap");

    // expect addr2 to have 5,000 tokens
    expect(await bifkn314.balanceOf(addr2.address)).to.equal(
      hre.ethers.parseEther("5000")
    );

    await hre.network.provider.send("evm_mine");
  });

  it("Simulate transfers and swaps by multiple addresses", async function () {
    // Assuming addr1 has enough tokens for this test
    // Send 10,000 tokens to addr2
    await bifkn314
      .connect(addr1)
      .transfer(addr2.address, hre.ethers.parseEther("10000"));

    // Send 10,000 tokens to addr3
    await bifkn314
      .connect(addr1)
      .transfer(addr3.address, hre.ethers.parseEther("10000"));

    // addr1 adds liquidity with 5 ETH and 250,000 tokens
    await bifkn314
      .connect(addr1)
      .addLiquidity(hre.ethers.parseEther("250000"), addr1, deadline, {
        value: hre.ethers.parseEther("5"),
      });

    // Prepare for swapTokenToNative by addr3
    const tokenAmountToSwap = hre.ethers.parseEther("5000");

    // Prepare for autoswap by addr2 transferring tokens to the contract
    const transferTx = bifkn314
      .connect(addr2)
      .transfer(bifkn314.getAddress(), hre.ethers.parseEther("5000"));

    const swapTx = bifkn314
      .connect(addr3)
      .swapTokenToNative(tokenAmountToSwap, 0, deadline);

    const swapTx2 = bifkn314
      .connect(addr3)
      .swapTokenToNative(tokenAmountToSwap, 0, deadline);

    // prepare for autoswap by addr2 sending ETH to the contract
    const ethAmount = hre.ethers.parseEther("0.01");
    // create transaction to send ETH to bifkn314 contract
    const ethTx = addr1.sendTransaction({
      value: ethAmount,
      to: bifkn314Address,
    });

    // Wait for transactions to complete and check for the 'Swap' event
    await expect(transferTx).to.emit(bifkn314, "Swap");
    await expect(swapTx).to.emit(bifkn314, "Swap");
    await expect(swapTx2).to.emit(bifkn314, "Swap");
    await expect(ethTx).to.emit(bifkn314, "Swap");
  });

  // it should call getAmountOut and return the correct amount
  it("Should call getAmountOut and return the correct amount", async function () {
    const tokenAmount = hre.ethers.parseEther("100000");
    const ethAmount = hre.ethers.parseEther("10");
    const tokenSoldAmount = hre.ethers.parseEther("1000");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const amountOut = await bifkn314.getAmountOut(
      tokenSoldAmount,
      tokenAmount,
      ethAmount
    );

    // getAmountIn for .1 eth
    const amountIn = await bifkn314.getAmountIn(
      hre.ethers.parseEther("0.1"),
      tokenAmount,
      ethAmount
    );

    console.log("amountOut: ", amountOut[0]);
    console.log("amountIn: ", amountIn);
    expect(amountOut[0]).to.be.gt(0);

    // perform swap for 1000 tokens
    const tx = await bifkn314
      .connect(addr1)
      .swapTokenToNative(tokenSoldAmount, 0, deadline);

    const receipt = tx.wait();
  });

  // it should add liquidity and swap tokens and eth then verify the balances
  // and the amount left in reserves as well as the fees accrued
  it("Should add liquidity and swap tokens and eth then verify the balances", async function () {
    const tokenAmount = hre.ethers.parseEther("100000");
    const ethAmount = hre.ethers.parseEther("10");
    const tokenSoldAmount = hre.ethers.parseEther("10000");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    const amountOut = await bifkn314.getAmountOut(
      tokenSoldAmount,
      tokenAmount,
      ethAmount
    );

    // perform swap for 1000 tokens
    await expect(
      bifkn314.connect(addr1).swapTokenToNative(tokenSoldAmount, 0, deadline)
    ).to.not.emit(bifkn314, "FeesDistributed");

    // mine a block to update the state
    await hre.network.provider.send("evm_mine");

    // perform swap for .1 eth
    const ethSwapAmount = hre.ethers.parseEther("0.1");
    const ethAmountOut = await bifkn314.getAmountOut(
      ethSwapAmount,
      ethAmount,
      tokenAmount
    );

    await expect(
      bifkn314
        .connect(addr1)
        .swapNativeToToken(0, deadline, { value: ethSwapAmount })
    ).to.not.emit(bifkn314, "FeesDistributed");

    // mine a block to update the state
    await hre.network.provider.send("evm_mine");

    // get the balances after the swap
    const addr1TokenBalance = await bifkn314.balanceOf(addr1.address);
    const addr1EthBalance = await hre.ethers.provider.getBalance(addr1.address);
    const contractTokenBalance = await bifkn314.getTokensInContract();
    const contractEthBalance = await hre.ethers.provider.getBalance(
      bifkn314Address
    );
    const accruedTokenFactoryFees = await bifkn314.accruedTokenFactoryFees();
    const accruedNativeFactoryFees = await bifkn314.accruedNativeFactoryFees();
    const accruedTokenTradingFees = await bifkn314.accruedTokenTradingFees();
    const accruedNativeTradingFees = await bifkn314.accruedNativeTradingFees();

    // check the balances
    expect(addr1TokenBalance).to.be.gt(0);
    expect(addr1EthBalance).to.be.gt(0);
    expect(contractTokenBalance).to.be.gt(0);
    expect(contractEthBalance).to.be.gt(0);
    expect(accruedTokenFactoryFees).to.gt(0);
    expect(accruedNativeFactoryFees).to.gt(0);
    expect(accruedTokenTradingFees).to.be.gt(0);
    expect(accruedNativeTradingFees).to.be.gt(0);
  });

  // it should add liquidity and then lock the liquidity in BiFKN314Locker
  it("Should add liquidity and then lock the liquidity in BIFKN314Locker", async function () {
    const tokenAmount = hre.ethers.parseEther("100000");
    const ethAmount = hre.ethers.parseEther("10");

    await bifkn314
      .connect(addr1)
      .addLiquidity(tokenAmount, addr1, deadline, { value: ethAmount });

    // lock the liquidity
    const bifkn314Locker = await hre.ethers.getContractFactory(
      "BIFKN314Locker"
    );
    const bifkn314LockerContract = await bifkn314Locker.deploy(
      owner.address,
      owner.address
    );
    const bifkn314LockerAddress = await bifkn314LockerContract.getAddress();

    // approve the bifkn314 contract to spend LP tokens
    const lpBalance = await bifkn314LP.balanceOf(addr1.address);
    const lock1 = lpBalance / 2n;
    const lock2 = lpBalance - lock1;

    await bifkn314LP.connect(addr1).approve(bifkn314LockerAddress, lpBalance);

    await bifkn314LockerContract
      .connect(addr1)
      .lockTokens(bifkn314LP, lock1, 1n);

    await bifkn314LockerContract
      .connect(addr1)
      .lockTokens(bifkn314LP, lock2, 2n);
    // get lock ids
    const lockIds = await bifkn314LockerContract.getUserLocks(addr1.address);
    // get the lock
    const lock1Info = await bifkn314LockerContract.getLockDetails(lockIds[0]);
    const lock2Info = await bifkn314LockerContract.getLockDetails(lockIds[1]);
    // expect the lock[0] to be the bifkn314LP address
    expect(lock1Info[0]).to.equal(bifkn314LPAddress);
    // expect the lock[1] to be the lpBalance - the fees
    const fees = await bifkn314LockerContract.FEE_RATE();
    expect(lock1Info[1]).to.equal(lock1 - (lock1 * fees) / BigInt(10000));

    // expect the lock[2] to be the fees
    expect(lock2Info[1]).to.equal(lock2 - (lock2 * fees) / BigInt(10000));

    // get lock details by token
    const tokenLocks = await bifkn314LockerContract.getLockDetailsByToken(
      bifkn314LPAddress
    );

    // try to unlock tokens
    await expect(
      bifkn314LockerContract.connect(addr1).claimUnlockedTokens(lockIds[0])
    ).to.be.revertedWithCustomError(bifkn314LockerContract, "LockNotExpired");

    // expect balance of addr1 to be 0
    expect(await bifkn314LP.balanceOf(addr1.address)).to.equal(0);
    // extend lock duration by 1 day
    await bifkn314LockerContract
      .connect(addr1)
      .extendLockDuration(lockIds[0], 2n);
    const lock1InfoExtended = await bifkn314LockerContract.getLockDetails(
      lockIds[0]
    );
    // move time forward by 2 days
    await time.increase(time.duration.days(2));
    // try to unlock tokens and expect a revert
    await expect(
      bifkn314LockerContract.connect(addr1).claimUnlockedTokens(lockIds[0])
    ).to.be.revertedWithCustomError(bifkn314LockerContract, "LockNotExpired");

    // move time forward by 1 day
    await time.increase(time.duration.days(1));
    await bifkn314LockerContract.connect(addr1).claimUnlockedTokens(lockIds[0]);

    // expect balance of addr1 to be greater than 0
    expect(await bifkn314LP.balanceOf(addr1.address)).to.be.gt(0);

    // try to have addr1 claim the same lock again
    await expect(
      bifkn314LockerContract.connect(addr1).claimUnlockedTokens(lockIds[0])
    ).to.be.revertedWithCustomError(
      bifkn314LockerContract,
      "UnauthorizedLockId"
    );

    // transfer some tokens to addr2 from addr1
    await bifkn314
      .connect(addr1)
      .transfer(addr2.address, hre.ethers.parseEther("10000"));

    //mine a block to update the state
    await hre.network.provider.send("evm_mine");

    // deadline + 4 days
    const deadline1 = deadline + 4 * 86400;

    // get amount of eth needed to add liquidity for 10000 tokens based on the contract reserves
    const reserves = await bifkn314.getReserves();
    const nativeAmountNeeded =
      (hre.ethers.parseEther("10000") * reserves[0]) / reserves[1];

    // add liquidity with addr2
    await bifkn314
      .connect(addr2)
      .addLiquidity(hre.ethers.parseEther("10000"), addr2, deadline1, {
        value: nativeAmountNeeded,
      });

    // approve the bifkn314 contract to spend LP tokens
    const lpBalance2 = await bifkn314LP.balanceOf(addr2.address);
    const lock3 = lpBalance2 / 2n;
    const lock4 = lpBalance2 - lock3;

    await bifkn314LP.connect(addr2).approve(bifkn314LockerAddress, lpBalance2);

    // lock the liquidity
    await bifkn314LockerContract
      .connect(addr2)
      .lockTokens(bifkn314LP, lock3, 1n);

    await bifkn314LockerContract
      .connect(addr2)
      .lockTokens(bifkn314LP, lock4, 2n);

    // get lock ids
    const lockIds2 = await bifkn314LockerContract.getUserLocks(addr2.address);
    // get the lock
    const lock3Info = await bifkn314LockerContract.getLockDetails(lockIds2[0]);
    // addr1 tries to unlock addr2 lockid[0]
    await expect(
      bifkn314LockerContract.connect(addr1).claimUnlockedTokens(lockIds2[0])
    ).to.be.revertedWithCustomError(
      bifkn314LockerContract,
      "UnauthorizedLockId"
    );
  });

  // it should create a new BIFKN314WrapperFactory and deploy a new BIFKN314Wrapper
  it("Should create a new BIFKN314WrapperFactory and deploy a new BIFKN314Wrapper", async function () {
    // deploy initial bifkn314wrapper contract
    const initialBifkn314wrapper = await new BIFKN314Wrapper__factory(
      owner
    ).deploy();
    const bifkn314WrapperFactory = await new BIFKN314WrapperFactory__factory(
      owner
    ).deploy(
      await bifkn314Factory.getAddress(),
      await initialBifkn314wrapper.getAddress(),
      zeroAddress
    );

    await bifkn314WrapperFactory.addCuratedToken(addr1.address, bifkn314);

    // deploy a new bifkn314wrapper contract
    const newBifkn314wrapper = await bifkn314WrapperFactory
      .connect(addr1)
      .createWrapper(
        bifkn314,
        "H3F3",
        "H3F3",
        await bifkn314.totalSupply(),
        addr2,
        0,
        0,
        "",
        {
          value: hre.ethers.parseEther("1"),
        }
      );
  });

  // it should deploy a new BIFKN314 token, deploy the BIFKNChefV1 contract,
  // send 50% of the BIFKN314 supply to the BIFKNChefV1 contract, and then
  // stake the remaining 50% of the BIFKN314 supply
  it("Should receive the correct rewards from staking", async function () {
    const block = await hre.ethers.provider.getBlock("latest");
    const currentTimestamp = block?.timestamp;
    const futureTimestamp = currentTimestamp ? currentTimestamp + 10 : 0;

    // deploy bifkncv1 contract
    const bifkncv1 = await new BIFKNChefV1__factory(owner).deploy(
      owner.address,
      bifkn314Address,
      hre.ethers.parseEther("1"),
      // need current timestamp
      futureTimestamp
    );

    const bifkncv1Address = await bifkncv1.getAddress();

    // send 50% of the bifkn314 supply to bifkncv1 contract
    const bifkn314Supply = await bifkn314.totalSupply();
    const bifkn314Balance = await bifkn314.balanceOf(addr1.address);
    const bifkn314Balance2 = await bifkn314.balanceOf(bifkncv1Address);

    await bifkn314
      .connect(addr1)
      .transfer(bifkncv1Address, bifkn314Supply / 2n);

    // expect the bifkn314 balance of owner to be 50% of the initial balance
    expect(await bifkn314.balanceOf(addr1.address)).to.equal(
      bifkn314Balance - bifkn314Supply / 2n
    );

    // expect the bifkn314 balance of bifkncv1 to be 50% of the initial balance
    expect(await bifkn314.balanceOf(bifkncv1Address)).to.equal(
      bifkn314Supply / 2n
    );

    // approve bifkncv1 to spend bifkn314
    await bifkn314.connect(addr1).approve(bifkncv1Address, bifkn314Supply / 2n);

    await time.increaseTo(futureTimestamp);

    // stake the remaining 50% of the bifkn314 supply
    await bifkncv1.connect(addr1).stake(0, bifkn314Supply / 2n);

    await time.increase(time.duration.seconds(100));

    console.log("apexPerSecond", await bifkncv1.apexPerSecond());

    console.log(
      "V1 pending reward after 100 seconds: ",
      await bifkncv1.connect(addr1).pendingReward(0, addr1.address)
    );

    await time.increase(time.duration.seconds(100));

    console.log(
      "V1 pending reward after 200 seconds: ",
      await bifkncv1.connect(addr1).pendingReward(0, addr1.address)
    );
  });

  it("Should receive the correct rewards and incentives from staking", async function () {
    const block = await hre.ethers.provider.getBlock("latest");
    const currentTimestamp = block?.timestamp;
    const futureTimestamp = currentTimestamp ? currentTimestamp + 10 : 0;

    // deploy bifkncv2 contract
    const bifkncv2 = await new BIFKNChefV2__factory(owner).deploy(
      owner.address,
      bifkn314Address,
      hre.ethers.parseEther("1"),
      // need current timestamp
      futureTimestamp
    );

    await bifkn314Factory
      .connect(owner)
      .deployBIFKN314(
        "B1",
        "B1",
        hre.ethers.parseEther("1000000"),
        owner.address,
        0,
        0,
        "",
        { value: hre.ethers.parseEther("1") }
      );

    // call to get the last bifkn314 address from the factory contract via the all314s array
    const bifkn314RewardAddress = await bifkn314Factory.allTokens(
      (await bifkn314Factory.allTokensLength()) - 1n
    );

    const bifkn314RewardToken = BIFKN314__factory.connect(
      bifkn314RewardAddress,
      owner
    );

    const bifknRewarder = await new BIFKNRewarder__factory(owner).deploy(
      await bifkncv2.getAddress(),
      bifkn314Address, // stake token
      bifkn314RewardAddress, // reward token
      hre.ethers.parseEther("0.5"),
      futureTimestamp
    );

    await bifkncv2.updatePoolSettings(
      0n,
      1000n,
      1n,
      await bifknRewarder.getAddress(),
      true
    );

    const bifkncv2Address = await bifkncv2.getAddress();
    const bifkn314RewarderAddress = await bifknRewarder.getAddress();

    // send 50% of the bifkn314 supply to bifkncv1 contract
    const bifkn314Supply = await bifkn314.totalSupply();
    const bifkn314RewardTokenSupply = await bifkn314RewardToken.totalSupply();
    const bifkn314Balance = await bifkn314.balanceOf(addr1.address);
    const bifkn314Balance2 = await bifkn314.balanceOf(bifkncv2Address);

    // approve tokens for spending
    await bifkn314RewardToken
      .connect(owner)
      .approve(bifkn314RewarderAddress, bifkn314RewardTokenSupply);

    // deposit the reward token
    await bifknRewarder.depositRewardToken(bifkn314RewardTokenSupply);

    // expect teh balance of the reward token to be equal to the total supply in the rewarder contract
    expect(
      await bifkn314RewardToken.balanceOf(bifkn314RewarderAddress)
    ).to.equal(bifkn314RewardTokenSupply);

    await bifkn314
      .connect(addr1)
      .transfer(bifkncv2Address, bifkn314Supply / 2n);

    // expect the bifkn314 balance of owner to be 50% of the initial balance
    expect(await bifkn314.balanceOf(addr1.address)).to.equal(
      bifkn314Balance - bifkn314Supply / 2n
    );

    // expect the bifkn314 balance of bifkncv1 to be 50% of the initial balance
    expect(await bifkn314.balanceOf(bifkncv2Address)).to.equal(
      bifkn314Supply / 2n
    );

    // approve bifkncv1 to spend bifkn314
    await bifkn314.connect(addr1).approve(bifkncv2Address, bifkn314Supply / 2n);

    await time.increaseTo(futureTimestamp);

    // stake the remaining 50% of the bifkn314 supply
    const stakeAmount = bifkn314Supply / 2n;
    await bifkncv2.connect(addr1).stake(0, stakeAmount);
    await time.increase(time.duration.seconds(100));

    console.log(
      "V2 pending reward after 100 seconds: ",
      await bifkncv2.connect(addr1).pendingReward(0, addr1.address)
    );
    console.log(
      "V2 pending incentive after 100 seconds: ",
      await bifknRewarder.connect(addr1).pendingIncentives(addr1.address)
    );

    await time.increase(time.duration.seconds(100));

    console.log(
      "V2 pending reward after 200 seconds: ",
      await bifkncv2.connect(addr1).pendingReward(0, addr1.address)
    );
    console.log(
      "V2 pending incentive after 200 seconds: ",
      await bifknRewarder.connect(addr1).pendingIncentives(addr1.address)
    );

    // unstake the bifkn314 tokens
    console.log(
      "balance of rewarder: ",
      await bifkn314RewardToken.balanceOf(bifkn314RewarderAddress)
    );

    console.log("poolinfo:", await bifknRewarder.poolInfo());

    await bifkncv2.connect(addr1).unstake(0, stakeAmount);
    // mine a block to update the state
    await hre.network.provider.send("evm_mine");

    // expect balances to be equal to the expected rewards
    console.log(
      "bifkn314 balance of addr1 after unstake: ",
      await bifkn314.balanceOf(addr1.address)
    );

    console.log(
      "bifkn314RewardToken balance of addr1 after unstake: ",
      await bifkn314RewardToken.balanceOf(addr1.address)
    );

    console.log(
      "balance of rewarder after unstake: ",
      await bifkn314RewardToken.balanceOf(bifkn314RewarderAddress)
    );

    await time.increase(time.duration.seconds(100));

    console.log(
      "V2 pending reward after 300 seconds: ",
      await bifkncv2.connect(addr1).pendingReward(0, addr1.address)
    );
  });
});
