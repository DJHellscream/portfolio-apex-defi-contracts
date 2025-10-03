import {
  time,
  loadFixture,
} from "@nomicfoundation/hardhat-toolbox/network-helpers";
import hre from "hardhat";
import { expect } from "chai";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import {
  ApexPremier,
  ApexPremier__factory,
  ApexPremierAccess,
  ApexPremierAccess__factory,
  ApexPremierDistributor,
  ApexPremierDistributor__factory,
  ApexPremierFactory,
  ApexPremierFactory__factory,
  ApexPremierLiquidityManager,
  ApexPremierLiquidityManager__factory,
  BIFKN314,
  BIFKN314__factory,
  BIFKN314FactoryV2,
  BIFKN314FactoryV2__factory,
} from "../typechain-types";
import { parseEventArgs } from "./eventHelpers";
import {
  PhaseParametersStruct,
  PremierParametersStruct,
  VestingStruct,
} from "../typechain-types/contracts/ApexPremier/ApexPremier";

enum PremierState {
  Uninitialized, // Initial state before initialize() is called
  Initialized, // Contract is initialized but premier parameters not set
  ParametersSet, // Premier parameters are set but not ready for review
  InReview, // Ready for review, waiting for admin approval
  Approved, // Admin approved, waiting for token deposit
  TokensDeposited, // Tokens deposited, waiting for sale to start
  Active, // Sale is actively accepting participants
  Ended, // Sale period has ended
  FundsWithdrawn, // Raised funds have been withdrawn
  Completed, // All operations completed
}

enum PremierPhase {
  Whitelist,
  Staking,
  Public,
}

const BASIS_POINTS_DIVISOR = 10000;
const currentTimestamp = async () => {
  const block = await time.latest();
  return block;
};
const daysToSeconds = (days: number) => Math.round(days * 86400);
const daysFromNowInSeconds = async (days: number) =>
  (await currentTimestamp()) + daysToSeconds(days);
const tokensToWei = (tokens: number) =>
  hre.ethers.parseEther(tokens.toString());
const weiToTokens = (wei: bigint) => hre.ethers.formatEther(wei);
const weiToTokensNumber = (wei: bigint) => Number(hre.ethers.formatEther(wei));
// input of 10 should be the same as 1000
const percentToBasisPoints = (percent: number) =>
  BASIS_POINTS_DIVISOR / percent;

describe("ApexPremier", function () {
  const bifkn314FactoryAddress = "0x754A0c42C35562eE7a41eb824d14bc1259820f01";

  const apexRevenueWallet = "0x5974d0a7cab5b7fd7ef4b9493b9c7dddca1be4a8";

  const apexTreasuryWallet = "0xbba86a95257f0803e6c7d53d3036172654ad017c";

  const premierTeamWallet = "0x5568938Bf4188Bb868Dbf31614091062C4a44B1E";

  const wrapperFactoryAddress = "0x39aB4aabAd7656f94E32ebD90547C3c4a183f4B4";

  const apexAddress = "0x98B172A09102869adD73116FC92A0A60BFF4778F";

  const bifknChefAddress = "0x5995876c9C6e2C23C1C5fc902661127fF9ed38D3";

  const traderJoeRouter = "0x60aE616a2155Ee3d9A68541Ba4544862310933d4";

  const pharaohRouter = "0xAAA45c8F5ef92a000a121d102F4e89278a711Faa";

  const pangolinRouter = "0xE54Ca86531e17Ef3616d22Ca28b0D458b6C89106";

  let deadAddress = "0x000000000000000000000000000000000000dEaD";
  let zeroAddress = "0x0000000000000000000000000000000000000000";
  let tradingFees = 100; // 1%
  let maxWalletPercent = 0;
  let deadline = 0;
  const NUM_ADDRESSES = 2000;
  let generatedAddresses: string[] = [];
  const apptTotalSupply = tokensToWei(1000000);
  const maxAvaxPerParticipant = tokensToWei(5);

  const delay = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  async function deployPremierFixture() {
    const [admin, premierModerator] = await hre.ethers.getSigners();

    // Deploy the ApexPremierAccess contract first
    const apexPremierAccess = (await new ApexPremierAccess__factory(
      admin
    ).deploy()) as ApexPremierAccess;
    const adminAccess = await apexPremierAccess.waitForDeployment();
    const adminAccessAddress = await adminAccess.getAddress();
    // console.log(`ApexPremierAccess deployed at: ${adminAccessAddress}`);

    // Deploy the ApexPremierDistributor
    const apexPremierDistributor = (await new ApexPremierDistributor__factory(
      admin
    ).deploy()) as ApexPremierDistributor;
    await apexPremierDistributor.waitForDeployment();
    const distributorImplementationAddress =
      await apexPremierDistributor.getAddress();
    // console.log(
    //   `ApexPremierDistributor deployed at: ${distributorImplementationAddress}`
    // );

    // Deploy ApexPremierLiquidityManager
    const apexPremierLiquidityManager =
      (await new ApexPremierLiquidityManager__factory(admin).deploy(
        adminAccess,
        bifknChefAddress,
        wrapperFactoryAddress,
        distributorImplementationAddress,
        traderJoeRouter,
        pharaohRouter,
        pangolinRouter
      )) as ApexPremierLiquidityManager;
    await apexPremierLiquidityManager.waitForDeployment();
    const liquidityManagerAddress =
      await apexPremierLiquidityManager.getAddress();
    // console.log(
    //   `ApexPremierLiquidityManager deployed at: ${liquidityManagerAddress}`
    // );

    // Deploy ApexPremier
    const apexPremierImplementation = (await new ApexPremier__factory(
      admin
    ).deploy()) as ApexPremier;
    await apexPremierImplementation.waitForDeployment();
    const apexPremierImplementationAddress =
      await apexPremierImplementation.getAddress();
    // console.log(`ApexPremier deployed at: ${apexPremierImplementationAddress}`);

    // Deploy ApexPremierFactory (UUPS)
    const APEXPREMIERFACTORY_CONTRACT = await hre.ethers.getContractFactory(
      "ApexPremierFactory"
    );
    const apexPremierFactoryProxy = await hre.upgrades.deployProxy(
      APEXPREMIERFACTORY_CONTRACT,
      [
        apexRevenueWallet,
        apexTreasuryWallet,
        apexPremierImplementationAddress,
        adminAccessAddress,
      ],
      { kind: "uups", initializer: "initialize" }
    );
    await apexPremierFactoryProxy.waitForDeployment();
    const apexPremierFactoryAddress =
      await apexPremierFactoryProxy.getAddress();
    // console.log(
    //   `ApexPremierFactoryProxy deployed at: ${apexPremierFactoryAddress}`
    // );

    // Cast the deployed proxy to the correct type
    const apexPremierFactoryTyped = ApexPremierFactory__factory.connect(
      apexPremierFactoryAddress,
      admin
    ) as ApexPremierFactory;

    const bifkn314FactoryTyped = BIFKN314FactoryV2__factory.connect(
      bifkn314FactoryAddress,
      admin
    ) as BIFKN314FactoryV2;

    // Deploy BIFKN314
    // console.log("Deploying BIFKN314");
    await bifkn314FactoryTyped.deployBIFKN314(
      "Apex Premier Token",
      "APPT",
      apptTotalSupply,
      premierModerator.address,
      tradingFees,
      maxWalletPercent,
      ""
    );

    // console.log("Getting BIFKN314 address");
    // call to get the last bifkn314 address from the factory contract via the all314s array
    const apexPremierTokenAddress = await bifkn314FactoryTyped.allTokens(
      (await bifkn314FactoryTyped.allTokensLength()) - 1n
    );
    // console.log(`Apex Premier Token deployed at: ${apexPremierTokenAddress}`);

    const deadlineBlock = await hre.ethers.provider.getBlock("latest");
    const deadlineTimestamp = deadlineBlock?.timestamp;
    const deadline = deadlineTimestamp ? deadlineTimestamp + 100 : 0;

    // Add liquidity to BIFKN314
    const appToken = BIFKN314__factory.connect(
      apexPremierTokenAddress,
      premierModerator
    ) as BIFKN314;
    await appToken.addLiquidity(
      hre.ethers.parseEther("500000"),
      premierModerator.address,
      deadline,
      { value: hre.ethers.parseEther("1000") }
    );
    // console.log("Added liquidity to BIFKN314");

    const oneTokenInWei = BigInt(10) ** BigInt(await appToken.decimals());
    // console.log("oneTokenInWei", oneTokenInWei);

    // Deploy ApexPremier
    const tx = await apexPremierFactoryTyped.deployApexPremier(
      apexPremierTokenAddress,
      await appToken.name(),
      premierModerator.address
    );
    await tx.wait();
    // console.log("Deployed Apex Premier");

    const apexPremierAddress = await apexPremierFactoryTyped.allApexPremier(
      (await apexPremierFactoryTyped.getAllPremierLength()) - 1n
    );
    // console.log(`Apex Premier deployed at: ${apexPremierAddress}`);

    const apexPremier = ApexPremier__factory.connect(
      apexPremierAddress,
      admin
    ) as ApexPremier;

    const apexPremierFactory = ApexPremierFactory__factory.connect(
      apexPremierFactoryAddress,
      admin
    ) as ApexPremierFactory;

    const bifkn314Factory = BIFKN314FactoryV2__factory.connect(
      bifkn314FactoryAddress,
      admin
    ) as BIFKN314FactoryV2;

    const fixture = {
      apexPremier,
      apexPremierFactory,
      bifkn314Factory,
      apexPremierTokenAddress,
      oneTokenInWei,
      premierModerator,
      admin,
    };

    return fixture;
  }

  async function premierStateParametersSetWithVestingFixture() {
    const fixture = await loadFixture(deployPremierFixture);

    const premierParameters = {} as PremierParametersStruct;
    const vestingParameters = {} as VestingStruct;
    const publicPhaseParameters = {} as PhaseParametersStruct;
    const whitelistPhaseParameters = {} as PhaseParametersStruct;
    const stakingPhaseParameters = {} as PhaseParametersStruct;

    premierParameters.token = fixture.apexPremierTokenAddress;
    premierParameters.name = "Premier 1";
    premierParameters.teamWallet = premierTeamWallet;
    premierParameters.startTime = await daysFromNowInSeconds(1); // 1 day
    premierParameters.duration = await daysFromNowInSeconds(2); // 2 days
    premierParameters.tokenPriceInAvax = tokensToWei(0.001);
    premierParameters.amountOfTokensToSell = tokensToWei(10000);
    // premierParameters.maxAvaxPerParticipant = maxAvaxPerParticipant;

    vestingParameters.hasVesting = true;
    vestingParameters.totalDuration = daysToSeconds(14); // 14 days
    vestingParameters.cliffDuration = daysToSeconds(7); // 7 days
    vestingParameters.tgePercentage = percentToBasisPoints(10); // 10%
    vestingParameters.cliffAccumulates = true;

    publicPhaseParameters.minAvax = tokensToWei(0.01);
    publicPhaseParameters.maxAvax = maxAvaxPerParticipant;
    whitelistPhaseParameters.minAvax = tokensToWei(0.01);
    whitelistPhaseParameters.maxAvax = maxAvaxPerParticipant;
    stakingPhaseParameters.minAvax = tokensToWei(0.01);
    stakingPhaseParameters.maxAvax = maxAvaxPerParticipant;

    await fixture.apexPremier
      .connect(fixture.premierModerator)
      .setPremierParameters(
        premierParameters,
        vestingParameters,
        publicPhaseParameters,
        whitelistPhaseParameters
      );

    await fixture.apexPremier
      .connect(fixture.premierModerator)
      .addWhitelistedAddresses([
        fixture.admin.address,
        fixture.premierModerator.address,
      ]);

    await fixture.apexPremier
      .connect(fixture.admin)
      .addStakingAddresses([fixture.admin.address]);

    await fixture.apexPremier
      .connect(fixture.admin)
      .setStakingPhaseParameters(stakingPhaseParameters);

    return {
      fixture,
      premierParameters,
      vestingParameters,
      publicPhaseParameters,
      whitelistPhaseParameters,
    };
  }

  async function premierStateInReviewFixture() {
    const { fixture } = await loadFixture(
      premierStateParametersSetWithVestingFixture
    );

    await fixture.apexPremier
      .connect(fixture.premierModerator)
      .setReadyForReview({
        value: tokensToWei(10),
      });

    return fixture;
  }

  async function premierStateApprovedFixture() {
    const fixture = await loadFixture(premierStateInReviewFixture);

    await fixture.apexPremier.connect(fixture.admin).approvePremier(true);

    return fixture;
  }

  async function premierStateApproveDeniedFixture() {
    const fixture = await loadFixture(premierStateInReviewFixture);

    const tx = fixture.apexPremier.connect(fixture.admin).approvePremier(false);

    return { fixture, tx };
  }

  async function premierStateTokensDepositedFixture() {
    const fixture = await loadFixture(premierStateApprovedFixture);

    // Approve the premier contract to transfer tokens
    const appToken = BIFKN314__factory.connect(
      fixture.apexPremierTokenAddress,
      fixture.premierModerator
    ) as BIFKN314;
    const premierParameters = await fixture.apexPremier.premier();

    await appToken.approve(
      fixture.apexPremier.getAddress(),
      premierParameters.amountOfTokensToSell
    );

    // Deposit tokens
    await fixture.apexPremier.connect(fixture.premierModerator).depositTokens();

    return fixture;
  }

  async function premierStateSaleActiveSomeTokensBoughtFixture() {
    const fixture = await loadFixture(premierStateTokensDepositedFixture);

    // wait for the sale start time
    const premierParameters = await fixture.apexPremier.premier();
    const startTime = Number(premierParameters.startTime);
    // Move the chain forward to the start time
    await time.increaseTo(startTime);

    const tx = await fixture.apexPremier
      .connect(fixture.premierModerator)
      .participate({
        value: maxAvaxPerParticipant,
      });

    const receipt = await tx.wait();

    let amountBought = 0;
    const args = parseEventArgs(receipt, fixture.apexPremier, "Participated");
    if (args) {
      amountBought = args.amountBought;
    }

    const premierState = await fixture.apexPremier.premierState();
    expect(premierState).to.equal(PremierState.Active);
    expect(amountBought).to.be.greaterThan(0);

    return { fixture, amountBought };
  }

  async function premierStateSaleActiveFixture() {
    const fixture = await loadFixture(premierStateTokensDepositedFixture);

    const premierParameters = await fixture.apexPremier.premier();
    const startTime = Number(premierParameters.startTime);

    await time.increaseTo(startTime + 1);

    return fixture;
  }

  async function premierStateSaleEndedAllTokensSoldFixture() {
    const fixture = await loadFixture(premierStateSaleActiveFixture);

    // moderator buys max avax per participant
    await fixture.apexPremier.connect(fixture.premierModerator).participate({
      value: maxAvaxPerParticipant,
    });

    // admin buys max avax per participant
    await fixture.apexPremier.connect(fixture.admin).participate({
      value: maxAvaxPerParticipant,
    });

    // verify the sale state is SaleEnded
    const premierState = await fixture.apexPremier.premierState();
    expect(premierState).to.equal(PremierState.Ended);

    return fixture;
  }

  async function premierStateFundsWithdrawnFixture() {
    const fixture = await loadFixture(
      premierStateSaleEndedAllTokensSoldFixture
    );

    await fixture.apexPremier
      .connect(fixture.premierModerator)
      .withdrawRaisedFunds();

    return fixture;
  }

  async function premierStateVestingInitializedFixture() {
    const fixture = await loadFixture(premierStateFundsWithdrawnFixture);

    await fixture.apexPremier
      .connect(fixture.premierModerator)
      .initializeVestingModerator();

    const vestingParameters = await fixture.apexPremier.vesting();

    if (!vestingParameters.hasVesting) {
      throw new Error("Vesting is not enabled");
    }

    // Verify the vesting is initialized
    const vestingInitialized = await fixture.apexPremier.vestingInitialized();
    expect(vestingInitialized).to.equal(true);

    // Verify the vesting start time is set
    const vestingStart = await fixture.apexPremier.vestingStart();
    expect(vestingStart).to.be.greaterThan(0);

    // Verify the vesting parameters are set
    expect(vestingParameters.hasVesting).to.equal(true);
    expect(vestingParameters.totalDuration).to.be.greaterThan(0);
    expect(vestingParameters.cliffDuration).to.be.greaterThan(0);
    expect(vestingParameters.tgePercentage).to.be.greaterThan(0);
    expect(vestingParameters.cliffAccumulates).to.equal(true);

    return { fixture, vestingStart, vestingParameters };
  }

  async function premierStateNoVestingSomeTokensSoldFixture() {
    const { fixture } = await loadFixture(
      premierStateSaleActiveSomeTokensBoughtFixture
    );

    await fixture.apexPremier.connect(fixture.admin).updateVestingParameters({
      hasVesting: false,
      totalDuration: 0,
      cliffDuration: 0,
      tgePercentage: 0,
      cliffAccumulates: false,
    });

    const vestingParameters = await fixture.apexPremier.vesting();

    if (vestingParameters.hasVesting) {
      throw new Error("Vesting is enabled");
    }

    // Verify the vesting is not initialized
    const vestingInitialized = await fixture.apexPremier.vestingInitialized();
    expect(vestingInitialized).to.equal(false);

    return fixture;
  }

  async function premierStateNoVestingAllTokensSoldFixture() {
    const fixture = await loadFixture(
      premierStateSaleEndedAllTokensSoldFixture
    );

    // try to update vesting parameters should revert with SaleEnded
    await expect(
      fixture.apexPremier.connect(fixture.admin).updateVestingParameters({
        hasVesting: true,
        totalDuration: 0,
        cliffDuration: 0,
        tgePercentage: 0,
        cliffAccumulates: false,
      })
    ).to.be.revertedWithCustomError(fixture.apexPremier, "Ended");

    // try to update vesting parameters as moderator should revert with NotAdmin
    await expect(
      fixture.apexPremier
        .connect(fixture.premierModerator)
        .updateVestingParameters({
          hasVesting: true,
          totalDuration: 0,
          cliffDuration: 0,
          tgePercentage: 0,
          cliffAccumulates: false,
        })
    ).to.be.revertedWithCustomError(fixture.apexPremier, "NotAdmin");

    return fixture;
  }

  describe("Factory", function () {
    it("Should return ApexPremier address from ApexPremierFactory", async function () {
      const fixture = await loadFixture(deployPremierFixture);

      const length = await fixture.apexPremierFactory.getAllPremierLength();
      const premierAddress = await fixture.apexPremierFactory.allApexPremier(
        length - 1n
      );

      expect(premierAddress).to.equal(await fixture.apexPremier.getAddress());
    });
  });

  describe("State Transitions", function () {
    it("Should transition from Initialized to ParametersSet with vesting and verify parameters", async function () {
      const {
        fixture,
        premierParameters,
        vestingParameters,
        publicPhaseParameters,
        whitelistPhaseParameters,
      } = await loadFixture(premierStateParametersSetWithVestingFixture);

      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.ParametersSet);

      const premierParametersContract = await fixture.apexPremier.premier();
      const premierParametersContractPublicPhaseParameters =
        await fixture.apexPremier.publicPhaseParameters();
      const premierParametersContractWhitelistPhaseParameters =
        await fixture.apexPremier.whitelistPhaseParameters();
      expect(premierParametersContract.token).to.equal(
        fixture.apexPremierTokenAddress
      );
      expect(premierParametersContract.teamWallet).to.equal(premierTeamWallet);
      expect(premierParametersContract.startTime).to.equal(
        premierParameters.startTime
      );
      expect(premierParametersContract.duration).to.equal(
        premierParameters.duration
      );
      expect(premierParametersContract.tokenPriceInAvax).to.equal(
        premierParameters.tokenPriceInAvax
      );
      expect(premierParametersContract.amountOfTokensToSell).to.equal(
        premierParameters.amountOfTokensToSell
      );
      expect(premierParametersContractPublicPhaseParameters.maxAvax).to.equal(
        publicPhaseParameters.maxAvax
      );
      expect(
        premierParametersContractWhitelistPhaseParameters.minAvax
      ).to.equal(whitelistPhaseParameters.minAvax);

      const vestingParametersContract = await fixture.apexPremier.vesting();
      expect(vestingParametersContract.hasVesting).to.equal(true);
      expect(vestingParametersContract.totalDuration).to.equal(
        vestingParameters.totalDuration
      );
      expect(vestingParametersContract.cliffDuration).to.equal(
        vestingParameters.cliffDuration
      );
      expect(vestingParametersContract.tgePercentage).to.equal(
        vestingParameters.tgePercentage
      );
      expect(vestingParametersContract.cliffAccumulates).to.equal(
        vestingParameters.cliffAccumulates
      );
    });

    it("Should transition from ParametersSet to InReview", async function () {
      const fixture = await loadFixture(premierStateInReviewFixture);

      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.InReview);
    });

    it("Should transition from InReview to Approved", async function () {
      const fixture = await loadFixture(premierStateApprovedFixture);

      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.Approved);
    });

    it("Should transition from InReview to ParametersSet and return launch fee", async function () {
      const { fixture, tx } = await loadFixture(
        premierStateApproveDeniedFixture
      );

      const balance = await hre.ethers.provider.getBalance(
        fixture.premierModerator.address
      );

      // Deny the approval this is done after the first balance check
      // So we can verify the fee was returned to the moderator
      (await tx).wait();

      const balanceAfter = await hre.ethers.provider.getBalance(
        fixture.premierModerator.address
      );
      expect(balanceAfter).to.greaterThanOrEqual(balance + tokensToWei(10));

      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.ParametersSet);
    });

    it("Should transition from Approved to TokensDeposited", async function () {
      const fixture = await loadFixture(premierStateTokensDepositedFixture);

      // check balance of the premier contract
      const appToken = BIFKN314__factory.connect(
        fixture.apexPremierTokenAddress,
        fixture.premierModerator
      ) as BIFKN314;
      const premierBalance = await appToken.balanceOf(
        fixture.apexPremier.getAddress()
      );
      const amountOfTokensToSell = (await fixture.apexPremier.premier())
        .amountOfTokensToSell;

      // Verify the balance of the premier contract is the amount of tokens to sell
      expect(premierBalance).to.equal(amountOfTokensToSell);

      // Verify the state is TokensDeposited
      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.TokensDeposited);
    });

    it("Should transition from TokensDeposited to SaleActive", async function () {
      const { fixture } = await loadFixture(
        premierStateSaleActiveSomeTokensBoughtFixture
      );

      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.Active);
    });

    describe("Sale State Transitions", function () {
      it("Should transition to SaleEnded state when sale duration ends naturally", async function () {
        const fixture = await loadFixture(premierStateSaleActiveFixture);

        const premier = await fixture.apexPremier.premier();

        // Move time forward to the end of the sale duration
        await time.increaseTo(premier.startTime + premier.duration);

        // withdraw funds to move state forward
        await fixture.apexPremier
          .connect(fixture.premierModerator)
          .withdrawRaisedFunds();

        // Verify the sale state is now SaleEnded
        const saleState = await fixture.apexPremier.premierState();
        expect(saleState).to.be.greaterThanOrEqual(PremierState.Ended);
      });

      it("Should transition to SaleEnded state when all tokens are sold", async function () {
        const fixture = await loadFixture(
          premierStateSaleEndedAllTokensSoldFixture
        );

        // Verify the sale state is now SaleEnded
        const saleState = await fixture.apexPremier.premierState();
        expect(saleState).to.equal(PremierState.Ended);
      });
    });

    describe("Invalid State Transitions", function () {
      it("Should revert when trying to increase sale duration before approval", async function () {
        const fixture = await loadFixture(deployPremierFixture);

        // Attempt to increase sale duration before the sale is approved
        await expect(
          fixture.apexPremier.connect(fixture.admin).increaseSaleDuration(3600)
        ).to.be.revertedWithCustomError(fixture.apexPremier, "InvalidState");
      });

      it("Should revert when trying to set sale duration after sale ended", async function () {
        const fixture = await loadFixture(
          premierStateSaleEndedAllTokensSoldFixture
        );

        // Attempt to set sale duration after the sale has ended
        await expect(
          fixture.apexPremier.connect(fixture.admin).setSaleDuration(7200)
        ).to.be.revertedWithCustomError(fixture.apexPremier, "InvalidState");
      });

      it("Should be able to increase sale duration before sale ends", async function () {
        const { fixture } = await loadFixture(
          premierStateSaleActiveSomeTokensBoughtFixture
        );

        const saleStart = (await fixture.apexPremier.premier()).startTime;
        const saleDuration = (await fixture.apexPremier.premier()).duration;

        // move time forward to  just before the end of the sale
        await time.increaseTo(Number(saleStart) + Number(saleDuration) - 1);

        // verify sale state is SaleActive
        const saleState = await fixture.apexPremier.premierState();
        expect(saleState).to.equal(PremierState.Active);

        await fixture.apexPremier
          .connect(fixture.admin)
          .increaseSaleDuration(7200);

        // move time forward past what would have been the end of the sale
        await time.increaseTo(Number(saleStart) + Number(saleDuration) + 1);

        // verify sale state is still SaleActive
        const saleStateAfter = await fixture.apexPremier.premierState();
        expect(saleStateAfter).to.equal(PremierState.Active);

        const premier = await fixture.apexPremier.premier();
        expect(premier.duration).to.equal(Number(saleDuration) + 7200);

        // purchase rest of the tokens
        await fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(5),
        });

        // verify sale state is SaleEnded
        const saleStateAfterPurchase = await fixture.apexPremier.premierState();
        expect(saleStateAfterPurchase).to.equal(PremierState.Ended);

        // move time forward to the end of the sale
        await time.increaseTo(Number(saleStart) + Number(premier.duration));

        // withdraw funds to move state forward
        await fixture.apexPremier
          .connect(fixture.premierModerator)
          .withdrawRaisedFunds();

        // verify sale state is SaleEnded
        const saleStateAfterEnd = await fixture.apexPremier.premierState();
        expect(saleStateAfterEnd).to.equal(PremierState.FundsWithdrawn);
      });
    });
  });

  describe("Token Purchases", function () {
    it("Should buy the correct amount of tokens using max avax per participant", async function () {
      const { fixture, amountBought } = await loadFixture(
        premierStateSaleActiveSomeTokensBoughtFixture
      );

      const premierParameters = await fixture.apexPremier.premier();

      const tokensSold = premierParameters.totalTokenSold;
      const avaxRaised = premierParameters.totalAvaxRaised;
      const expectedAmountBought =
        (maxAvaxPerParticipant * fixture.oneTokenInWei) /
        premierParameters.tokenPriceInAvax;

      expect(tokensSold).to.equal(expectedAmountBought);
      expect(amountBought).to.equal(expectedAmountBought);
      expect(avaxRaised).to.equal(maxAvaxPerParticipant);
    });

    it("Should not allow too small of a buy in", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: tokensToWei(0.001),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "InvalidAmount");
    });

    it("Should not allow participation after max avax per participant is reached", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // Do initial participation to max out the allowed amount
      await fixture.apexPremier.connect(fixture.premierModerator).participate({
        value: maxAvaxPerParticipant,
      });

      // Try to participate again with any amount
      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");

      // Try to participate again with max avax per participant
      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: maxAvaxPerParticipant,
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");
    });

    it("Should not allow more tokens to be sold than the tokensToSell", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      const premierParameters = await fixture.apexPremier.premier();

      // First buyer buys most of the tokens
      await fixture.apexPremier.connect(fixture.premierModerator).participate({
        value: tokensToWei(4.99),
      });

      // First buyer tries to buy a small amount more
      await fixture.apexPremier.connect(fixture.premierModerator).participate({
        value: tokensToWei(0.01),
      });

      // First buyer tries to buy again - should fail
      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: tokensToWei(1),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");

      // Second buyer buys remaining tokens
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: tokensToWei(5),
      });

      // ensure contract is sale ended
      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.Ended);

      // Try to buy after all tokens are sold - should fail
      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: tokensToWei(1),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "Ended");

      // expect total avax raised to equal the amount of tokens sold * token price in avax
      const totalAvaxRaised = (await fixture.apexPremier.premier())
        .totalAvaxRaised;
      const amountOfTokensSold = (await fixture.apexPremier.premier())
        .totalTokenSold;
      const tokenPriceInAvax = (await fixture.apexPremier.premier())
        .tokenPriceInAvax;
      expect(totalAvaxRaised).to.equal(
        (amountOfTokensSold * tokenPriceInAvax) / fixture.oneTokenInWei
      );
      expect(amountOfTokensSold).to.equal(
        premierParameters.amountOfTokensToSell
      );
    });

    it("Should not allow participation for whitelist phase after max avax per participant is reached", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // Do initial participation to max out the allowed amount
      await fixture.apexPremier.connect(fixture.premierModerator).participate({
        value: maxAvaxPerParticipant,
      });

      // Try to participate again with any amount
      await expect(
        fixture.apexPremier.connect(fixture.premierModerator).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");
    });

    it("Should not allow participation for staking phase after max avax per participant is reached", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // Do initial participation to max out the allowed amount
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: maxAvaxPerParticipant,
      });

      // Try to participate again with any amount
      await expect(
        fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");
    });

    it("Should not allow participation for public phase after max avax per participant is reached", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // Do initial participation to max out the allowed amount
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: maxAvaxPerParticipant,
      });

      // Try to participate again with any amount
      await expect(
        fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");
    });

    it("Should not allow participation if not whitelisted", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // remove the admin from the whitelist
      await fixture.apexPremier
        .connect(fixture.premierModerator)
        .removeWhitelistedAddresses([fixture.admin.address]);

      // Try to participate with any amount as admin
      await expect(
        fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "NotEligible");
    });

    it("Should not allow participation if not staking", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      await fixture.apexPremier
        .connect(fixture.admin)
        .setPhase(PremierPhase.Staking);

      // remove the admin from the staking addresses
      await fixture.apexPremier
        .connect(fixture.admin)
        .removeStakingAddresses([fixture.admin.address]);

      // Try to participate with any amount
      await expect(
        fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(0.01),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "NotEligible");
    });

    it("Should allow participation of the rest of the allocation if not fully contributed", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      // Try to participate with any amount
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: tokensToWei(0.01),
      });

      // move sale to staking phase
      await fixture.apexPremier
        .connect(fixture.admin)
        .setPhase(PremierPhase.Staking);

      // Try to participate with any amount
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: tokensToWei(0.01),
      });

      // try to participate again with too much
      await expect(
        fixture.apexPremier.connect(fixture.admin).participate({
          value: tokensToWei(7),
        })
      ).to.be.revertedWithCustomError(fixture.apexPremier, "AmountExceedsCap");

      // move to public phase
      await fixture.apexPremier
        .connect(fixture.admin)
        .setPhase(PremierPhase.Public);

      // Participate with the rest of the allocation
      // get max for public phase and amount already contributed
      // calculate the rest of the allocation
      // participate with the rest of the allocation
      const maxForPublicPhase = (
        await fixture.apexPremier.publicPhaseParameters()
      ).maxAvax;
      const amountAlreadyContributed = await fixture.apexPremier.participants(
        fixture.admin
      );
      const restOfAllocation =
        maxForPublicPhase - amountAlreadyContributed.amountAvaxContributed;
      // Should emit Participated event
      const tx = await fixture.apexPremier.connect(fixture.admin).participate({
        value: restOfAllocation,
      });
      const receipt = await tx.wait();

      const args = parseEventArgs(receipt, fixture.apexPremier, "Participated");
      expect(args).to.not.be.undefined;
      expect(args?.amountSpent).to.equal(restOfAllocation);
    });
  });

  describe("Sale Completion", function () {
    it("Should complete the sale and allow withdrawal of raised funds", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      const premierParameters = await fixture.apexPremier.premier();
      const tokensToSell = premierParameters.amountOfTokensToSell;
      const tokenPriceInAvax = premierParameters.tokenPriceInAvax;

      // Calculate the total AVAX needed to buy all tokens
      const totalAvaxNeeded =
        (tokensToSell * tokenPriceInAvax) / fixture.oneTokenInWei;

      // Split the total AVAX needed between admin and premierModerator
      const adminContribution = totalAvaxNeeded / 2n;
      const moderatorContribution = totalAvaxNeeded - adminContribution;

      // Admin buys half of the tokens
      await fixture.apexPremier.connect(fixture.admin).participate({
        value: adminContribution,
      });

      // PremierModerator buys the remaining half of the tokens
      await fixture.apexPremier.connect(fixture.premierModerator).participate({
        value: moderatorContribution,
      });

      // Verify the sale state is SaleEnded
      const premierState = await fixture.apexPremier.premierState();
      expect(premierState).to.equal(PremierState.Ended);

      // Get initial balances
      const teamBalanceBefore = await hre.ethers.provider.getBalance(
        premierTeamWallet
      );
      const revenueBalanceBefore = await hre.ethers.provider.getBalance(
        apexRevenueWallet
      );
      const treasuryBalanceBefore = await hre.ethers.provider.getBalance(
        apexTreasuryWallet
      );
      const contractBalanceBefore = await hre.ethers.provider.getBalance(
        fixture.apexPremier.getAddress()
      );

      // Withdraw the raised funds
      await fixture.apexPremier
        .connect(fixture.premierModerator)
        .withdrawRaisedFunds();

      // Get final balances
      const teamBalanceAfter = await hre.ethers.provider.getBalance(
        premierTeamWallet
      );
      const revenueBalanceAfter = await hre.ethers.provider.getBalance(
        apexRevenueWallet
      );
      const treasuryBalanceAfter = await hre.ethers.provider.getBalance(
        apexTreasuryWallet
      );
      const contractBalanceAfter = await hre.ethers.provider.getBalance(
        fixture.apexPremier.getAddress()
      );

      // Calculate actual differences
      const teamDifference = teamBalanceAfter - teamBalanceBefore;
      const revenueDifference = revenueBalanceAfter - revenueBalanceBefore;
      const treasuryDifference = treasuryBalanceAfter - treasuryBalanceBefore;
      // Get total raised for verification
      const totalAvaxRaised = (await fixture.apexPremier.premier())
        .totalAvaxRaised;

      // For 10 AVAX example:
      // Team should get 9.75 AVAX (97.5%)
      // Revenue should get 0.225 AVAX (2.25%)
      // Treasury should get 0.025 AVAX (0.25%)

      // get the revenue fee and treasury fee
      const revenuePercent = await fixture.apexPremier.feePercentage();
      const treasuryPercent = await fixture.apexPremier.treasuryFeePercentage();

      const revenueFee = (totalAvaxRaised * revenuePercent) / 10000n;
      const treasuryFee = (revenueFee * treasuryPercent) / 10000n;

      // Verify exact amounts
      expect(teamDifference).to.equal(totalAvaxRaised - revenueFee); // 97.5%
      expect(revenueDifference).to.equal(revenueFee - treasuryFee); // 2.25%
      expect(treasuryDifference).to.equal(treasuryFee); // 0.25%
      expect(contractBalanceAfter).to.equal(
        contractBalanceBefore - totalAvaxRaised
      );

      // Verify the sale state is FundsWithdrawn
      expect(await fixture.apexPremier.premierState()).to.equal(
        PremierState.FundsWithdrawn
      );

      // Verify total distribution equals total raised
      expect(teamDifference + revenueDifference + treasuryDifference).to.equal(
        totalAvaxRaised
      );
    });
  });

  describe("Withdrawal of Raised Funds", function () {
    it("Should not allow withdrawal of raised funds by non-moderator", async function () {
      const fixture = await loadFixture(premierStateSaleActiveFixture);

      await expect(
        fixture.apexPremier.connect(fixture.admin).withdrawRaisedFunds()
      ).to.be.revertedWithCustomError(fixture.apexPremier, "NotModerator");
    });

    it("Should not allow withdrawal of raised funds before the sale is ended", async function () {
      const fixture = await loadFixture(
        premierStateSaleActiveSomeTokensBoughtFixture
      );

      await expect(
        fixture.fixture.apexPremier
          .connect(fixture.fixture.premierModerator)
          .withdrawRaisedFunds()
      ).to.be.revertedWithCustomError(fixture.fixture.apexPremier, "NotEnded");
    });

    it("Should be able to withdraw raised funds after the sale is ended", async function () {
      const fixture = await loadFixture(
        premierStateSaleEndedAllTokensSoldFixture
      );

      await fixture.apexPremier
        .connect(fixture.premierModerator)
        .withdrawRaisedFunds();

      // Verify the sale state is FundsWithdrawn
      expect(await fixture.apexPremier.premierState()).to.equal(
        PremierState.FundsWithdrawn
      );
    });
  });

  describe("Vesting", function () {
    it("Should initialize vesting", async function () {
      const fixture = await loadFixture(premierStateFundsWithdrawnFixture);

      // Verify the sale state is FundsWithdrawn
      expect(await fixture.apexPremier.premierState()).to.equal(
        PremierState.FundsWithdrawn
      );

      await fixture.apexPremier
        .connect(fixture.premierModerator)
        .initializeVestingModerator();

      // Verify the vesting is initialized
      expect(await fixture.apexPremier.vestingInitialized()).to.equal(true);
    });

    it("Should vest tokens after the sale is ended", async function () {
      const { fixture, vestingStart, vestingParameters } = await loadFixture(
        premierStateVestingInitializedFixture
      );

      // Move time forward past the cliff
      await time.increaseTo(
        vestingStart + vestingParameters.cliffDuration + 1n
      );

      // Check releasable amount is greater than 0
      const releasableAmount = await fixture.apexPremier.releasableAmount(
        fixture.premierModerator
      );
      expect(releasableAmount).to.be.greaterThan(0);

      const appToken = BIFKN314__factory.connect(
        fixture.apexPremierTokenAddress,
        fixture.premierModerator
      ) as BIFKN314;

      // get balance before
      const balanceBefore = await appToken.balanceOf(fixture.premierModerator);

      // Release the tokens
      const tx = await fixture.apexPremier.releaseVestedTokens(
        fixture.premierModerator
      );
      const receipt = await tx.wait();

      const argsModerator = parseEventArgs(
        receipt,
        fixture.apexPremier,
        "TokensClaimed"
      );
      if (!argsModerator) console.log("Failed to parse TokensClaimed event");
      const amountClaimedModerator = argsModerator?.amount;

      // get balance after
      const balanceAfter = await appToken.balanceOf(fixture.premierModerator);

      // check tokens released
      const participant = await fixture.apexPremier.participants(
        fixture.premierModerator
      );

      expect(participant.tokensReleased).to.equal(
        BigInt(amountClaimedModerator)
      );
      // check that the balance increased by the releasable amount
      expect(balanceAfter).to.equal(
        balanceBefore + BigInt(amountClaimedModerator)
      );

      // Check the releasable amount is 0
      const releasableAmountAfter = await fixture.apexPremier.releasableAmount(
        fixture.premierModerator.address
      );
      expect(releasableAmountAfter).to.equal(0);

      // now check admin
      // Move time forward past the cliff
      await time.increaseTo(
        vestingStart + vestingParameters.cliffDuration + 500n
      );

      // Check releasable amount is greater than 0
      const releasableAmountAdmin = await fixture.apexPremier.releasableAmount(
        fixture.admin
      );
      expect(releasableAmountAdmin).to.be.greaterThan(0);

      // get balance before
      const balanceBeforeAdmin = await appToken.balanceOf(fixture.admin);

      // Release the tokens
      const txAdmin = await fixture.apexPremier.releaseVestedTokens(
        fixture.admin
      );
      const receiptAdmin = await txAdmin.wait();

      const args = parseEventArgs(
        receiptAdmin,
        fixture.apexPremier,
        "TokensClaimed"
      );
      if (!args) console.log("Failed to parse TokensClaimed event");
      const amountClaimedAdmin = args?.amount;

      // get balance after
      const balanceAfterAdmin = await appToken.balanceOf(fixture.admin);

      // check tokens released
      const participantAdmin = await fixture.apexPremier.participants(
        fixture.admin
      );

      expect(participantAdmin.tokensReleased).to.equal(
        BigInt(amountClaimedAdmin)
      );
      // check that the balance increased by the releasable amount
      expect(balanceAfterAdmin).to.equal(
        balanceBeforeAdmin + BigInt(amountClaimedAdmin)
      );

      // Check the releasable amount is 0
      const releasableAmountAfterAdmin =
        await fixture.apexPremier.releasableAmount(fixture.admin.address);
      expect(releasableAmountAfterAdmin).to.equal(0);
    });

    describe("Vesting during cliff period", function () {
      it("Should only release TGE percentage during cliff", async function () {
        const { fixture, vestingStart, vestingParameters } = await loadFixture(
          premierStateVestingInitializedFixture
        );

        // Move time to middle of cliff
        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration / 2n
        );

        const participant = await fixture.apexPremier.participants(
          fixture.admin
        );
        const releasableAmount = await fixture.apexPremier.releasableAmount(
          fixture.admin
        );

        // Verify only TGE percentage is available
        const expectedAmount =
          (vestingParameters.tgePercentage * participant.amountTokenBought) /
          10000n;
        expect(releasableAmount).to.equal(expectedAmount);
      });

      it("Should not allow additional claims during cliff after TGE claim", async function () {
        const { fixture, vestingStart, vestingParameters } = await loadFixture(
          premierStateVestingInitializedFixture
        );

        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration / 2n
        );

        const releasableAmount = await fixture.apexPremier.releasableAmount(
          fixture.admin
        );

        // Claim TGE tokens
        const tx = await fixture.apexPremier.releaseVestedTokens(fixture.admin);
        const receipt = await tx.wait();
        const args = parseEventArgs(
          receipt,
          fixture.apexPremier,
          "TokensClaimed"
        );

        // Verify claimed amount matches releasable amount
        expect(args?.amount).to.equal(releasableAmount);

        await time.increase(1);

        // Should not be able to claim again during cliff
        await expect(
          fixture.apexPremier.releaseVestedTokens(fixture.admin)
        ).to.be.revertedWithCustomError(fixture.apexPremier, "NoTokensDue");
      });
    });

    describe("Vesting after cliff period", function () {
      it("Should allow additional token claims after cliff ends", async function () {
        const { fixture, vestingStart, vestingParameters } = await loadFixture(
          premierStateVestingInitializedFixture
        );

        // Claim TGE tokens during cliff
        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration / 2n
        );
        await fixture.apexPremier.releaseVestedTokens(fixture.admin);

        // Move past cliff and claim again
        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration + 500n
        );
        const tx = await fixture.apexPremier.releaseVestedTokens(fixture.admin);
        const receipt = await tx.wait();
        const args = parseEventArgs(
          receipt,
          fixture.apexPremier,
          "TokensClaimed"
        );

        expect(args?.amount).to.be.greaterThan(0);
      });
    });

    describe("Vesting at end of period", function () {
      it("Should release all remaining tokens at end of vesting", async function () {
        const { fixture, vestingStart, vestingParameters } = await loadFixture(
          premierStateVestingInitializedFixture
        );

        // Do initial claims
        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration / 2n
        );
        const tx1 = await fixture.apexPremier.releaseVestedTokens(
          fixture.admin
        );
        const receipt1 = await tx1.wait();
        const claim1 = parseEventArgs(
          receipt1,
          fixture.apexPremier,
          "TokensClaimed"
        )?.amount;

        await time.increaseTo(
          vestingStart + vestingParameters.cliffDuration + 500n
        );
        const tx2 = await fixture.apexPremier.releaseVestedTokens(
          fixture.admin
        );
        const receipt2 = await tx2.wait();
        const claim2 = parseEventArgs(
          receipt2,
          fixture.apexPremier,
          "TokensClaimed"
        )?.amount;

        // Move to end and claim final amount
        await time.increaseTo(
          vestingStart + vestingParameters.totalDuration + 500n
        );
        const tx3 = await fixture.apexPremier.releaseVestedTokens(
          fixture.admin
        );
        const receipt3 = await tx3.wait();
        const claim3 = parseEventArgs(
          receipt3,
          fixture.apexPremier,
          "TokensClaimed"
        )?.amount;

        const participant = await fixture.apexPremier.participants(
          fixture.admin
        );

        // Verify all tokens were released
        expect(claim1 + claim2 + claim3).to.equal(participant.tokensReleased);
        expect(participant.tokensReleased).to.equal(
          participant.amountTokenBought
        );

        // Verify no more tokens are available
        expect(
          await fixture.apexPremier.releasableAmount(fixture.admin)
        ).to.equal(0);

        // Verify cannot claim again
        await expect(
          fixture.apexPremier.releaseVestedTokens(fixture.admin)
        ).to.be.revertedWithCustomError(fixture.apexPremier, "NoTokensDue");
      });
    });

    it("Should not be able to release tokens before the cliff other than the TGE percentage", async function () {
      const { fixture, vestingStart, vestingParameters } = await loadFixture(
        premierStateVestingInitializedFixture
      );

      // Move time to middle of cliff
      await time.increaseTo(
        vestingStart + vestingParameters.cliffDuration / 2n
      );

      const participant = await fixture.apexPremier.participants(fixture.admin);
      // check that release amount is equal to 10% of the tokens bought
      const releasableAmount = await fixture.apexPremier.releasableAmount(
        fixture.admin
      );
      const tgePercentage = vestingParameters.tgePercentage;
      const amountTokenBought = participant.amountTokenBought;
      const expectedAmount = (tgePercentage * amountTokenBought) / 10000n;
      expect(releasableAmount).to.equal(expectedAmount);

      const tx = await fixture.apexPremier.releaseVestedTokens(fixture.admin);
      const receipt = await tx.wait();

      const args = parseEventArgs(
        receipt,
        fixture.apexPremier,
        "TokensClaimed"
      );
      if (!args) console.log("Failed to parse TokensClaimed event");
      const amountClaimed = args?.amount;

      // should all be the same
      expect(amountClaimed).to.equal(releasableAmount).to.equal(expectedAmount);

      // after claim, should not be able to release again
      await expect(
        fixture.apexPremier.releaseVestedTokens(fixture.admin)
      ).to.be.revertedWithCustomError(fixture.apexPremier, "NoTokensDue");

      // move time forward past the cliff
      await time.increaseTo(
        vestingStart + vestingParameters.cliffDuration + 500n
      );

      // should be able to release again
      const tx2 = await fixture.apexPremier.releaseVestedTokens(fixture.admin);
      const receipt2 = await tx2.wait();

      const args2 = parseEventArgs(
        receipt2,
        fixture.apexPremier,
        "TokensClaimed"
      );
      if (!args2) console.log("Failed to parse TokensClaimed event");
      const amountClaimed2 = args2?.amount;
      expect(amountClaimed2).to.be.greaterThan(0);

      // move time to end of vesting
      await time.increaseTo(
        vestingStart + vestingParameters.totalDuration + 500n
      );

      // claim all tokens
      const tx3 = await fixture.apexPremier.releaseVestedTokens(fixture.admin);
      const receipt3 = await tx3.wait();

      const args3 = parseEventArgs(
        receipt3,
        fixture.apexPremier,
        "TokensClaimed"
      );
      if (!args3) console.log("Failed to parse TokensClaimed event");
      const amountClaimed3 = args3?.amount;

      const participantAfterClaims = await fixture.apexPremier.participants(
        fixture.admin
      );
      // total should equal released
      expect(amountClaimed3 + amountClaimed2 + amountClaimed).to.equal(
        participantAfterClaims.tokensReleased
      );

      // check releasable amount is 0
      const releasableAmountAfter = await fixture.apexPremier.releasableAmount(
        fixture.admin
      );
      expect(releasableAmountAfter).to.equal(0);

      // try to release tokens again and expect no tokens due
      await expect(
        fixture.apexPremier.releaseVestedTokens(fixture.admin)
      ).to.be.revertedWithCustomError(fixture.apexPremier, "NoTokensDue");
    });

    describe("Vesting not set", function () {
      it("Should not have vesting enabled if not set", async function () {
        const fixture = await loadFixture(
          premierStateNoVestingSomeTokensSoldFixture
        );

        const vestingParameters = await fixture.apexPremier.vesting();
        expect(vestingParameters.hasVesting).to.be.false;
      });

      it("Should get full amount of tokens if no vesting is set", async function () {
        const fixture = await loadFixture(
          premierStateNoVestingSomeTokensSoldFixture
        );

        // Admin needs to buy the rest of the tokens
        const tx = await fixture.apexPremier
          .connect(fixture.admin)
          .participate({
            value: maxAvaxPerParticipant,
          });
        const receipt = await tx.wait();

        const args = parseEventArgs(
          receipt,
          fixture.apexPremier,
          "Participated"
        );
        if (!args) console.log("Failed to parse Participated event");
        const amountTokenBought = args?.amountBought;

        const participant = await fixture.apexPremier.participants(
          fixture.admin
        );
        expect(participant.amountTokenBought).to.equal(amountTokenBought);

        // verify all tokens are sold
        const totalSold = (await fixture.apexPremier.premier()).totalTokenSold;
        const totalTokensToSell = (await fixture.apexPremier.premier())
          .amountOfTokensToSell;

        expect(totalSold).to.equal(totalTokensToSell);

        // releaseVestedTokens should be called an receive all tokens
        const tx2 = await fixture.apexPremier.releaseVestedTokens(
          fixture.admin
        );
        const receipt2 = await tx2.wait();

        const args2 = parseEventArgs(
          receipt2,
          fixture.apexPremier,
          "TokensClaimed"
        );
        if (!args2) console.log("Failed to parse TokensClaimed event");
        const amountClaimed = args2?.amount;
        expect(amountClaimed).to.equal(participant.amountTokenBought);

        // try to release tokens again and expect no tokens due
        await expect(
          fixture.apexPremier.releaseVestedTokens(fixture.admin)
        ).to.be.revertedWithCustomError(fixture.apexPremier, "NoTokensDue");

        // check balance of admin
        const appToken = BIFKN314__factory.connect(
          fixture.apexPremierTokenAddress,
          fixture.admin
        ) as BIFKN314;

        const balance = await appToken.balanceOf(fixture.admin);
        expect(balance).to.equal(participant.amountTokenBought);
      });

      it("Should not be able to update vesting parameters after sale ended and if not admin", async function () {
        const fixture = await loadFixture(
          premierStateNoVestingAllTokensSoldFixture
        );
      });
    });
  });
});
