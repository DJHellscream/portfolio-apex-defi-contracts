// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";

contract xAPEXStaking is
    Initializable,
    UUPSUpgradeable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    PausableUpgradeable
{
    using SafeERC20 for IERC20;

    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");
    IERC20 private _xAPEX;

    uint256 public constant REWARD_PRECISION = 1e24; // Precision factor for reward calculations

    uint256 public totalStaked;
    uint256 public totalAvaxRewarded;
    uint256 public poolStartTime;
    uint256 public accRewardsPerShare; // Accumulated rewards per share, scaled by REWARD_PRECISION
    uint256 public lastRewardBalance; // Last recorded balance of AVAX in the contract

    mapping(address => uint256) public userStaked;
    mapping(address => uint256) public userRewardDebt;

    /**
     * @dev This private state variable reserves 50 slots for future state variables.
     */
    uint256[50] private __gap; // reserve 50 slots for future state variables

    event Stake(address indexed user, uint256 amount);
    event Unstake(address indexed user, uint256 amount);
    event ClaimRewards(address indexed user, uint256 amount);
    event EmergencyWithdraw(address indexed user, uint256 amount);

    error InvalidAPEXVaultAddress();
    error NoRewardsToClaim(address user);
    error AmountMustBeGreaterThanZero();
    error InsufficientStakedBalance(
        address user,
        uint256 amountStaked,
        uint256 amountRequested
    );
    error InsufficientAvaxBalance(uint256 requested, uint256 balance);
    error AvaxTransferFailed(address to, uint256 amount, uint256 balance);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address xAPEX_) public initializer {
        __AccessControl_init();
        __ReentrancyGuard_init();
        __Pausable_init();
        __UUPSUpgradeable_init();

        if (xAPEX_ == address(0)) {
            revert InvalidAPEXVaultAddress();
        }
        _xAPEX = IERC20(xAPEX_);

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MANAGER_ROLE, msg.sender);
    }

    /**
     * @notice Allows a user to stake a specified amount of tokens.
     * @dev This function is protected by the nonReentrant and whenNotPaused modifiers.
     * @param amount The amount of tokens to stake. Must be greater than zero.
     * @custom:reverts AmountMustBeGreaterThanZero if the amount is zero.
     * @custom:reverts SafeERC20: low-level call failed if the transfer fails.
     * @custom:emits Stake event upon successful staking.
     */
    function stake(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }

        // If the pool is empty, set the start time
        if (totalStaked == 0) {
            poolStartTime = block.timestamp;
        }

        _claimRewards(msg.sender);

        _xAPEX.safeTransferFrom(msg.sender, address(this), amount);

        totalStaked += amount;
        userStaked[msg.sender] += amount;
        userRewardDebt[msg.sender] =
            (userStaked[msg.sender] * accRewardsPerShare) /
            REWARD_PRECISION;

        emit Stake(msg.sender, amount);
    }

    /**
     * @notice Unstakes a specified amount of tokens for the caller.
     * @dev This function is protected by the nonReentrant modifier to prevent reentrancy attacks.
     * @param amount The amount of tokens to unstake.
     * @custom:reverts AmountMustBeGreaterThanZero if the unstake amount is zero.
     * @custom:reverts InsufficientStakedBalance if the caller's staked balance is less than the unstake amount.
     * @custom:events Emits an Unstake event upon successful unstaking.
     */
    function unstake(uint256 amount) external nonReentrant {
        if (amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }
        if (userStaked[msg.sender] < amount) {
            revert InsufficientStakedBalance(
                msg.sender,
                userStaked[msg.sender],
                amount
            );
        }

        _claimRewards(msg.sender);

        totalStaked -= amount;
        userStaked[msg.sender] -= amount;
        userRewardDebt[msg.sender] =
            (userStaked[msg.sender] * accRewardsPerShare) /
            REWARD_PRECISION;

        _xAPEX.safeTransfer(msg.sender, amount);

        emit Unstake(msg.sender, amount);
    }

    /**
     * @notice Allows the caller to claim their staking rewards.
     * @dev This function is protected by the nonReentrant modifier to prevent reentrancy attacks.
     * @return The amount of rewards claimed.
     */
    function claimRewards() external nonReentrant returns (uint256) {
        return _claimRewards(msg.sender);
    }

    /**
     * @notice Calculates the pending rewards for a given user.
     * @param user The address of the user to calculate pending rewards for.
     * @return The amount of pending rewards for the user.
     *
     * This function calculates the pending rewards for a user based on the current
     * balance of the contract, the total staked amount, and the user's staked amount.
     * It first checks if there are any rewards available. If there are new rewards
     * and stakers, it updates the accumulated rewards per share. Then, it calculates
     * the pending rewards for the user by considering the user's staked amount and
     * reward debt. Finally, it caps the pending rewards by the current contract balance
     * to ensure that the user does not receive more rewards than available.
     */
    function pendingRewards(address user) external view returns (uint256) {
        uint256 _accRewardsPerShare = accRewardsPerShare;
        uint256 currentBalance = address(this).balance;
        uint256 rewards = currentBalance - lastRewardBalance;

        // Early exit if no rewards are available
        if (currentBalance == 0) {
            return 0;
        }

        // Update _accRewardsPerShare if there are new rewards and stakers
        if (rewards > 0 && totalStaked > 0) {
            _accRewardsPerShare += (rewards * REWARD_PRECISION) / totalStaked;
        }

        // Calculate pending rewards
        uint256 pending = (userStaked[user] * _accRewardsPerShare) /
            REWARD_PRECISION -
            userRewardDebt[user];

        // Cap pending rewards by the current contract balance
        if (pending > currentBalance) {
            pending = currentBalance;
        }

        return pending;
    }

    /**
     * @dev Claims the pending rewards for a given staker.
     *
     * This function updates the rewards, calculates the pending rewards for the staker,
     * and transfers the rewards to the staker if there are any pending rewards.
     *
     * @param staker The address of the staker claiming the rewards.
     * @return The amount of rewards claimed.
     *
     * Emits a {ClaimRewards} event indicating the staker and the amount of rewards claimed.
     */
    function _claimRewards(address staker) internal returns (uint256) {
        _updateRewards();

        uint256 pending = (userStaked[staker] * accRewardsPerShare) /
            REWARD_PRECISION -
            userRewardDebt[staker];

        uint256 rewardBalance = address(this).balance;

        if (pending > rewardBalance) pending = rewardBalance;

        if (pending > 0) {
            userRewardDebt[staker] =
                (userStaked[staker] * accRewardsPerShare) /
                REWARD_PRECISION;

            // Update lastRewardBalance to account for the claimed rewards
            lastRewardBalance -= pending;

            _safeTransferAVAX(staker, pending);

            emit ClaimRewards(staker, pending);
        }

        return pending;
    }

    /**
     * @dev Internal function to update the rewards for stakers.
     *
     * This function calculates the rewards based on the current balance of the contract
     * and the last recorded reward balance. If there are new rewards and there are staked
     * tokens, it updates the accumulated rewards per share.
     *
     * The rewards are calculated as the difference between the current balance and the last
     * recorded reward balance. The accumulated rewards per share are then updated by dividing
     * the rewards by the total staked tokens and multiplying by a precision factor.
     *
     * The last reward balance is then updated to the current balance.
     *
     * Requirements:
     * - `totalStaked` must be greater than 0 to update `accRewardsPerShare`.
     */
    function _updateRewards() internal {
        uint256 currentBalance = address(this).balance;
        uint256 rewards = currentBalance - lastRewardBalance;

        if (rewards > 0 && totalStaked > 0) {
            totalAvaxRewarded += rewards;
            accRewardsPerShare += (rewards * REWARD_PRECISION) / totalStaked;
        }

        lastRewardBalance = currentBalance;
    }

    /**
     * @notice Allows users to withdraw their staked tokens in case of an emergency.
     * @dev This function is protected by the nonReentrant modifier to prevent reentrancy attacks.
     * It transfers the staked amount back to the user and resets their staked amount and reward debt to zero.
     * Emits an {EmergencyWithdraw} event upon successful withdrawal.
     * @custom:requirements The caller must have a staked amount greater than zero.
     * @custom:events Emits an {EmergencyWithdraw} event indicating the user and the amount withdrawn.
     */
    function emergencyWithdraw() public nonReentrant {
        uint256 amount = userStaked[msg.sender];
        if (amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }

        totalStaked -= amount;
        userStaked[msg.sender] = 0;
        userRewardDebt[msg.sender] = 0;

        _xAPEX.safeTransfer(msg.sender, amount);

        emit EmergencyWithdraw(msg.sender, amount);
    }

    /**
     * @notice Allows the manager to withdraw a specified amount of native AVAX from the contract in an emergency situation.
     * @dev This function can only be called by an account with the MANAGER_ROLE and when the contract is paused.
     * @param amount The amount of AVAX to withdraw.
     * @custom:reverts AmountMustBeGreaterThanZero if the amount is zero.
     * @custom:reverts InsufficientAvaxBalance if the contract's AVAX balance is less than the requested amount.
     * @custom:emits EmergencyWithdraw event upon successful withdrawal.
     */
    function emergencyWithdrawNative(
        uint256 amount
    ) external onlyRole(MANAGER_ROLE) whenPaused {
        if (amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }
        if (address(this).balance < amount) {
            revert InsufficientAvaxBalance(amount, address(this).balance);
        }

        _safeTransferAVAX(msg.sender, amount);

        emit EmergencyWithdraw(msg.sender, amount);
    }

    /**
     * @notice Allows the manager to withdraw all native AVAX from the contract in case of an emergency.
     * @dev This function can only be called by an account with the MANAGER_ROLE and when the contract is paused.
     * @dev Uses the _safeTransferAVAX function to transfer the entire balance of the contract to the caller.
     * @dev Emits an EmergencyWithdraw event upon successful withdrawal.
     */
    function emergencyWithdrawAllNative()
        external
        onlyRole(MANAGER_ROLE)
        whenPaused
    {
        _safeTransferAVAX(msg.sender, address(this).balance);

        emit EmergencyWithdraw(msg.sender, address(this).balance);
    }

    /**
     * @dev Returns the IERC20 token interface for the xAPEX token.
     * @return IERC20 interface of the xAPEX token.
     */
    function xAPEX() public view returns (IERC20) {
        return _xAPEX;
    }

    /**
     * @dev Transfers AVAX to a specified address safely.
     * Reverts if the transfer fails.
     *
     * @param to The address to which AVAX will be transferred.
     * @param amount The amount of AVAX to transfer.
     *
     * Requirements:
     * - The contract must have a balance of at least `amount`.
     * - The transfer must succeed, otherwise it reverts with `AvaxTransferFailed`.
     *
     * @custom:throws AvaxTransferFailed if the transfer fails.
     */
    function _safeTransferAVAX(address to, uint256 amount) internal {
        uint256 balance = address(this).balance;

        (bool success, ) = to.call{value: amount}("");
        if (!success) {
            revert AvaxTransferFailed(to, amount, balance);
        }
    }

    /**
     * @dev Pauses the contract.
     * Can only be called by an account with the MANAGER_ROLE.
     */
    function pause() public onlyRole(MANAGER_ROLE) {
        _pause();
    }

    /**
     * @dev Unpauses the contract.
     * Can only be called by an account with the MANAGER_ROLE.
     */
    function unpause() public onlyRole(MANAGER_ROLE) {
        _unpause();
    }

    /**
     * @dev Required by UUPSUpgradeable to authorize upgrades.
     */
    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyRole(MANAGER_ROLE) {}

    /**
     * @notice Receives AVAX and updates rewards dynamically.
     * Any AVAX sent to this contract will be distributed to stakers
     * based on their proportional stake in xAPEX.
     */
    receive() external payable {
        _updateRewards();
    }
}
