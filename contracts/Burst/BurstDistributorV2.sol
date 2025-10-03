// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./interfaces/IBurstDistributorV2.sol";
import "./interfaces/IBurstFactory.sol";

/**
 * @title BurstDistributor
 * @dev This contract distributes Burst LP rewards to stakers. Users can stake tokens to earn Burst LP rewards,
 * with rewards accumulating continuously and requiring a 6-epoch delay for withdrawals.
 */
contract BurstDistributorV2 is IBurstDistributorV2, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 private constant ACC_REWARD_PRECISION = 1e18;
    uint256 public constant EPOCH_DURATION = 6 hours;

    // Token being staked by users
    address public stakeToken;
    // Reward token (Burst LP) distributed to stakers
    address public burstLP;
    // Factory address that controls this contract
    address public burstFactory;
    // Percentage of rewards distributed per epoch (e.g., 25 = 0.25%)
    uint256 public percentPerEpoch;
    // Start time of the reward distribution
    uint256 public startTime;
    // Total amount of tokens staked by all users
    uint256 public totalShares;
    // Total Burst LP rewards available for distribution
    uint256 public totalBurstLPRewards;
    // Accumulated rewards per share, scaled to prevent precision issues
    uint256 public accRewardPerShare;
    // Last time rewards were calculated
    uint256 public lastRewardTime;
    // Indicates whether the contract has been initialized
    bool public initialized;
    // Total rewards distributed so far
    uint256 public totalRewardsDistributed;

    struct Share {
        uint256 amount; // Amount of tokens staked by the user
        uint256 rewardDebt; // Rewards already paid out to the user
        uint256 lastClaimedEpoch; // Last epoch when rewards were claimed
    }

    // Mapping of user addresses to their staking information
    mapping(address => Share) public shares;

    event Deposit(address indexed sender, uint256 amount);
    event Withdrawal(address indexed sender, uint256 amount);
    event EmergencyWithdrawal(address indexed sender, uint256 amount);
    event ClaimRewards(address indexed sender, uint256 burstLPAmount);

    error Unauthorized(address caller);
    error NotEnoughBalance();
    error WithdrawNotReady();
    error RewardsAlreadySet();
    error InvalidAddress();
    error AmountMustBeGreaterThanZero();
    error NotEnoughShares();
    error AlreadyInitialized();
    error InvalidPercent();

    modifier onlyBurstFactory() {
        if (msg.sender != burstFactory) revert Unauthorized(msg.sender);
        _;
    }

    // Modifier to prevent re-initialization
    modifier onlyOnce() {
        if (initialized) revert AlreadyInitialized();
        _;
    }

    /**
     * @dev Constructor to initialize the staking contract.
     * The Burst Factory contract will call the `initialize` function to set the staking parameters.
     */
    constructor() {
        initialized = true;
    }

    function initialize(
        address stakeToken_,
        uint256 percentPerEpoch_,
        address burstFactory_
    ) external onlyOnce {
        if (burstFactory_ == address(0)) revert InvalidAddress();
        if (stakeToken_ == address(0)) revert InvalidAddress();
        if (percentPerEpoch_ < 1 || percentPerEpoch_ > 50)
            revert InvalidPercent();

        stakeToken = stakeToken_;
        percentPerEpoch = percentPerEpoch_;
        startTime = block.timestamp;
        lastRewardTime = block.timestamp;
        burstFactory = burstFactory_;
        initialized = true;
    }

    /**
     * @dev Set the reward token (Burst LP) and the total amount available for distribution.
     * @param burstLP_ The address of the Burst LP token.
     * @param burstLPAmount The total amount of Burst LP tokens available for rewards.
     */
    function setRewardTokens(
        address burstLP_,
        uint256 burstLPAmount
    ) external onlyBurstFactory {
        if (burstLP_ == address(0)) revert InvalidAddress();
        if (burstLP != address(0)) revert RewardsAlreadySet();
        burstLP = burstLP_;
        totalBurstLPRewards = burstLPAmount;
    }

    /**
     * @dev Deposit stake tokens into the contract.
     * @param amount The amount of tokens to deposit.
     */
    function deposit(uint256 amount) external nonReentrant {
        if (amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }

        _claimRewards(msg.sender);

        IERC20(stakeToken).safeTransferFrom(msg.sender, address(this), amount);
        shares[msg.sender].amount += amount;
        shares[msg.sender].rewardDebt =
            (shares[msg.sender].amount * accRewardPerShare) /
            ACC_REWARD_PRECISION;
        totalShares += amount;
        emit Deposit(msg.sender, amount);
    }

    /**
     * @dev Withdraw staked tokens from the contract. Requires a delay of X epochs since last claim.
     * If the delay is set to 0, users can withdraw immediately.
     * @param amount The amount of tokens to withdraw.
     */
    function withdraw(uint256 amount) external nonReentrant {
        if (amount > shares[msg.sender].amount) {
            revert NotEnoughBalance();
        }
        if (
            shares[msg.sender].lastClaimedEpoch +
                IBurstFactory(burstFactory).epochsToWithdraw() >
            getCurrentEpoch()
        ) {
            revert WithdrawNotReady();
        }
        if (totalShares < amount) revert NotEnoughShares();

        _claimRewards(msg.sender);

        shares[msg.sender].amount -= amount;
        shares[msg.sender].rewardDebt =
            (shares[msg.sender].amount * accRewardPerShare) /
            ACC_REWARD_PRECISION;
        totalShares -= amount;

        IERC20(stakeToken).safeTransfer(msg.sender, amount);
        emit Withdrawal(msg.sender, amount);
    }

    /**
     * @dev Claim accumulated rewards for the caller.
     */
    function claimRewards() external nonReentrant returns (uint256) {
        return _claimRewards(msg.sender);
    }

    /**
     * @dev Emergency withdrawal of staked tokens without claiming rewards.
     */
    function emergencyWithdrawal() external nonReentrant {
        uint256 amount = shares[msg.sender].amount;
        totalShares -= amount;
        shares[msg.sender].amount = 0;
        shares[msg.sender].rewardDebt = 0;
        IERC20(stakeToken).safeTransfer(msg.sender, amount);
        emit EmergencyWithdrawal(msg.sender, amount);
    }

    /**
     * @dev View function to get the pending rewards for a user.
     * @param shareholder The address of the user.
     * @return The amount of pending rewards.
     */
    function getPendingRewards(
        address shareholder
    ) public view returns (uint256) {
        Share memory share = shares[shareholder];
        uint256 adjustedAccRewardPerShare = accRewardPerShare;
        uint256 timeElapsed = block.timestamp - lastRewardTime;

        if (totalShares > 0 && timeElapsed > 0) {
            uint256 rewards = (totalBurstLPRewards *
                percentPerEpoch *
                timeElapsed) / (10000 * EPOCH_DURATION);

            // First check: Don't exceed total planned rewards
            if (totalRewardsDistributed + rewards > totalBurstLPRewards) {
                rewards = totalBurstLPRewards - totalRewardsDistributed;
            }

            // Second check: Don't exceed actual available balance
            uint256 availableRewards = IERC20(burstLP).balanceOf(address(this));
            if (rewards > availableRewards) {
                rewards = availableRewards;
            }

            adjustedAccRewardPerShare +=
                (rewards * ACC_REWARD_PRECISION) /
                totalShares;
        }

        uint256 accumulatedReward = (share.amount * adjustedAccRewardPerShare) /
            ACC_REWARD_PRECISION;
        uint256 pendingRewards = accumulatedReward > share.rewardDebt
            ? accumulatedReward - share.rewardDebt
            : 0;

        return pendingRewards;
    }

    /**
     * @dev Get the current epoch number based on the start time.
     * @return The current epoch number.
     */
    function getCurrentEpoch() public view returns (uint256) {
        return (block.timestamp - startTime) / EPOCH_DURATION;
    }

    /**
     * @dev Internal function to update the reward pool based on elapsed time.
     */
    function _updatePool() internal {
        if (totalShares == 0) {
            lastRewardTime = block.timestamp;
            return;
        }

        uint256 timeElapsed = block.timestamp - lastRewardTime;
        if (timeElapsed > 0) {
            uint256 rewards = (totalBurstLPRewards *
                percentPerEpoch *
                timeElapsed) / (10000 * EPOCH_DURATION);

            // First check: Don't exceed total planned rewards
            if (totalRewardsDistributed + rewards > totalBurstLPRewards) {
                rewards = totalBurstLPRewards - totalRewardsDistributed;
            }

            // Second check: Don't exceed actual available balance
            uint256 availableRewards = IERC20(burstLP).balanceOf(address(this));
            if (rewards > availableRewards) {
                rewards = availableRewards;
            }

            if (rewards > 0) {
                totalRewardsDistributed += rewards;
                accRewardPerShare +=
                    (rewards * ACC_REWARD_PRECISION) /
                    totalShares;
            }

            lastRewardTime = block.timestamp;
        }
    }

    /**
     * @dev Internal function to claim rewards for a user.
     */
    function _claimRewards(address owner) internal returns (uint256 pending) {
        _updatePool();
        pending =
            (shares[owner].amount * accRewardPerShare) /
            ACC_REWARD_PRECISION -
            shares[owner].rewardDebt;

        if (pending > 0) {
            // Check available balance before transfer
            uint256 availableRewards = IERC20(burstLP).balanceOf(address(this));
            if (pending > availableRewards) {
                pending = availableRewards;
            }

            if (pending > 0) {
                shares[owner].rewardDebt =
                    (shares[owner].amount * accRewardPerShare) /
                    ACC_REWARD_PRECISION;
                shares[owner].lastClaimedEpoch = getCurrentEpoch();
                IERC20(burstLP).safeTransfer(owner, pending);
                emit ClaimRewards(owner, pending);
            }
        }
    }
}
