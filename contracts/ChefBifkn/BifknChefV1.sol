// SPDX-License-Identifier: GPL-3.0

pragma solidity 0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title BIFKNChefV1
 * @dev This contract represents a chef contract for APEX tokens.
 * It inherits from AccessControl and ReentrancyGuard contracts.
 * The contract allows users to stake LP tokens in different pools and earn rewards.
 * The contract also has a pool for staking APEX tokens to earn rewards.
 * The rewards are distributed in APEX tokens.
 * The contract owner can add new pools, update the emission rate, and change the developer address.
 * The contract also has a manager role that can update the emission rate and add new pools.
 * The contract owner can also set the development percentage for the rewards.
 * The contract owner can also update the bonus multiplier for rewards.
 * The contract owner can also update the allocation points for a specific pool.
 */
contract BIFKNChefV1 is AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /**
     * @dev Struct representing user information.
     * It stores the amount of tokens the user has deposited and the reward debt.
     */
    struct UserInfo {
        uint256 amount;
        uint256 rewardDebt;
    }

    /**
     * @dev Struct representing a pool in the BifknChefV1 contract.
     * It contains information about the LP token, allocation points, last reward timestamp,
     * and reward token per share.
     */
    struct PoolInfo {
        IERC20 lpToken;
        uint256 allocationPoints;
        uint256 lastRewardTimestamp;
        uint256 rewardTokenPerShare;
        uint256 totalStaked;
    }

    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");

    /**
     * @dev A reference to the apex contract.
     */
    IERC20 public apex;

    /**
     * @dev The address of the dev account.
     */
    address public treasuryAddress;

    /**
     * @dev The amount of apexPerSecond (reward tokens) that will be generated per second.
     * This value is set by the contract owner and can be updated using the `updateEmissionRate` function.
     * This value is used to calculate the rewards for the staking pools.
     */
    uint256 public apexPerSecond;

    /**
     * @dev The `treasuryPercent` variable represents the percentage of rewards allocated to the development team.
     * It is set to 100 by default. Which equals 10% of the total rewards.
     */
    uint256 public treasuryPercent = 100;

    /**
     * @dev The `MAX_TREASURY_PERCENT` constant represents the maximum percentage that can be allocated to the development team.
     * It is set to 100. Which equals 10% of the total rewards.
     */
    uint256 public constant MAX_TREASURY_PERCENT = 100;

    /**
     * @dev The `ONE_HUNDRED_PERCENT` constant represents the total percentage value.
     * It is set to 1000. Which equals 100%.
     */
    uint256 public constant ONE_HUNDRED_PERCENT = 1000;

    /**
     * @dev An array that stores information about different pools.
     */
    PoolInfo[] public poolInfo;

    /**
     * @dev Mapping to track whether a specific ERC20 token is a pool.
     * The key of the mapping is the ERC20 token, and the value is a boolean.
     * If the value is true, the ERC20 token is a pool.
     */
    mapping(IERC20 => bool) public isPool;

    /**
     * @dev A mapping that stores user information for each pool.
     * The key of the mapping is the pool ID, and the value is another mapping.
     * The inner mapping's key is the user's address, and the value is an instance of the UserInfo struct.
     */
    mapping(uint256 => mapping(address => UserInfo)) public userInfo;

    /**
     * @dev The totalAllocation variable represents the total allocation in the contract.
     */
    uint256 public totalAllocation = 0;

    /**
     *  @dev The timestamp when the contract starts.
     */
    uint256 public startTimestamp;

    /**
     *  @dev The bonus multiplier for rewards.
     */
    uint256 public BONUS_MULTIPLIER = 1;

    event Deposit(address indexed user, uint256 indexed poolId, uint256 amount);
    event Withdraw(
        address indexed user,
        uint256 indexed poolId,
        uint256 amount
    );
    event EmergencyWithdraw(
        address indexed user,
        uint256 indexed poolId,
        uint256 amount
    );
    event UpdateEmissionRate(address indexed user, uint256 apexPerSecond);
    event AddPool(
        address indexed user,
        uint256 indexed poolId,
        uint256 allocationPoints,
        IERC20 lpToken
    );
    event UpdatePool(
        uint256 indexed pid,
        uint256 lastRewardTimestamp,
        uint256 lpSupply,
        uint256 rewardTokenPerShare
    );
    event UpdateAllocationPoints(
        uint256 indexed pid,
        uint256 prevAllocPoint,
        uint256 newAllocPoint
    );
    event Harvest(address indexed user, uint256 indexed poolId, uint256 amount);

    error InvalidPoolId(uint256 _poolId);
    error PoolAlreadyExists(uint256 _poolId, IERC20 _lpToken);
    error MustBeValidContract();
    error TryingToWithdrawTooMuch(uint256 _amount, uint256 _userAmount);
    error Unauthorized();
    error InvalidTreasuryAddress();
    error InvalidTreasuryPercent();
    error InvalidAddress();
    error InvalidStartTimestamp();
    error AmountMustBeGreaterThanZero();

    /**
     * @dev Modifier to validate the pool ID.
     * @param _poolId The ID of the pool to validate.
     * @notice This modifier checks if the given pool ID is valid by comparing it to the length of the poolInfo array.
     * If the pool ID is invalid, it reverts with an `InvalidPoolId` error.
     * Otherwise, it continues with the execution of the function.
     */
    modifier validatePool(uint256 _poolId) {
        if (_poolId >= poolInfo.length) {
            revert InvalidPoolId(_poolId);
        }
        _;
    }

    /**
     * @dev Initializes the BifknChefV1 contract with the specified parameters.
     * @param _treasury The address of the developer.
     * @param _apex The APEX contract address.
     * @param _apexPerSecond The amount of APEX tokens to be distributed per second.
     * @param _startTimestamp The timestamp at which the distribution starts.
     */
    constructor(
        address _treasury,
        IERC20 _apex,
        uint256 _apexPerSecond,
        uint256 _startTimestamp
    ) {
        if (_treasury == address(0) || address(_apex) == address(0))
            revert InvalidAddress();

        if (_treasury == address(this)) revert InvalidTreasuryAddress();

        if (_startTimestamp < block.timestamp) revert InvalidStartTimestamp();

        treasuryAddress = _treasury;
        apex = _apex;
        apexPerSecond = _apexPerSecond;
        startTimestamp = _startTimestamp;

        poolInfo.push(
            PoolInfo({
                lpToken: _apex,
                allocationPoints: 1000,
                lastRewardTimestamp: _startTimestamp,
                rewardTokenPerShare: 0,
                totalStaked: 0
            })
        );
        totalAllocation = 1000;

        _grantRole(DEFAULT_ADMIN_ROLE, _msgSender());
        _grantRole(MANAGER_ROLE, _msgSender());
    }

    /**
     * @dev Updates the bonus multiplier for the ChefBifkn contract.
     * Can only be called by an address with the MANAGER_ROLE.
     * @param multiplierNumber The new value for the bonus multiplier.
     */
    function updateMultiplier(
        uint256 multiplierNumber
    ) public onlyRole(MANAGER_ROLE) {
        BONUS_MULTIPLIER = multiplierNumber;
    }

    /**
     * @dev Returns the number of pools in the contract.
     * @return length The number of pools.
     */
    function poolLength() external view returns (uint256 length) {
        return poolInfo.length;
    }

    /**
     * @dev Adds a new pool to the BifknChefV1 contract.
     * @param _allocationPoints The allocation points for the new pool.
     * @param _lpToken The LP token associated with the new pool.
     */
    function addNewPool(
        uint256 _allocationPoints,
        IERC20 _lpToken
    ) public onlyRole(MANAGER_ROLE) {
        if (isPool[_lpToken])
            revert PoolAlreadyExists(poolInfo.length, _lpToken);

        massUpdatePools();

        uint256 lastRewardTimestamp = block.timestamp > startTimestamp
            ? block.timestamp
            : startTimestamp;
        totalAllocation = totalAllocation + _allocationPoints;
        poolInfo.push(
            PoolInfo({
                lpToken: _lpToken,
                allocationPoints: _allocationPoints,
                lastRewardTimestamp: lastRewardTimestamp,
                rewardTokenPerShare: 0,
                totalStaked: 0
            })
        );
        _updateStakingPool();

        isPool[_lpToken] = true;

        emit AddPool(
            _msgSender(),
            poolInfo.length - 1,
            _allocationPoints,
            _lpToken
        );
    }

    /**
     * @dev Updates the allocation points for a specific pool.
     * @param _poolId The ID of the pool to update.
     * @param _allocationPoints The new allocation points for the pool.
     * @notice This function can only be called by the contract owner.
     */
    function updateAllocationPoints(
        uint256 _poolId,
        uint256 _allocationPoints
    ) public onlyRole(MANAGER_ROLE) {
        massUpdatePools();
        uint256 prevAllocPoint = poolInfo[_poolId].allocationPoints;
        poolInfo[_poolId].allocationPoints = _allocationPoints;
        if (prevAllocPoint != _allocationPoints) {
            totalAllocation =
                totalAllocation -
                prevAllocPoint +
                _allocationPoints;
            _updateStakingPool();
        }

        emit UpdateAllocationPoints(_poolId, prevAllocPoint, _allocationPoints);
    }

    /**
     * @dev Calculates the multiplier for a given time range.
     * @param _from The starting time.
     * @param _to The ending time.
     * @return _multiplier The multiplier value.
     */
    function getMultiplier(
        uint256 _from,
        uint256 _to
    ) public view returns (uint256 _multiplier) {
        return (_to - _from) * BONUS_MULTIPLIER;
    }

    /**
     * @dev Calculates the pending reward for a user in a specific pool.
     * @param _poolId The ID of the pool.
     * @param _user The address of the user.
     * @return _pendingReward The amount of pending reward for the user.
     */
    function pendingReward(
        uint256 _poolId,
        address _user
    ) external view returns (uint256 _pendingReward) {
        PoolInfo storage pool = poolInfo[_poolId];
        UserInfo storage user = userInfo[_poolId][_user];
        uint256 rewardTokenPerShare = pool.rewardTokenPerShare;
        uint256 lpSupply = pool.totalStaked;
        if (block.timestamp > pool.lastRewardTimestamp && lpSupply != 0) {
            uint256 multiplier = getMultiplier(
                pool.lastRewardTimestamp,
                block.timestamp
            );
            uint256 totalTokenReward = (multiplier *
                apexPerSecond *
                pool.allocationPoints) / totalAllocation;

            uint256 userTokenReward = (totalTokenReward *
                (ONE_HUNDRED_PERCENT - treasuryPercent)) / ONE_HUNDRED_PERCENT;

            rewardTokenPerShare =
                rewardTokenPerShare +
                (userTokenReward * 1e12) /
                lpSupply;
        }
        return (user.amount * rewardTokenPerShare) / 1e12 - user.rewardDebt;
    }

    /**
     * @dev Updates all the pools in the contract.
     * This function iterates through all the pools and calls the `updatePool` function for each pool.
     * It is a public function that can be called by anyone.
     */
    function massUpdatePools() public {
        uint256 length = poolInfo.length;
        for (uint256 poolId = 0; poolId < length; ++poolId) {
            updatePool(poolId);
        }
    }

    /**
     * @dev Updates the pool rewards for a given pool ID.
     * @param _poolId The ID of the pool to update.
     */
    function updatePool(uint256 _poolId) public validatePool(_poolId) {
        PoolInfo storage pool = poolInfo[_poolId];
        if (block.timestamp <= pool.lastRewardTimestamp) {
            return;
        }
        uint256 lpSupply = pool.totalStaked;
        if (lpSupply == 0) {
            pool.lastRewardTimestamp = block.timestamp;
            return;
        }
        uint256 multiplier = getMultiplier(
            pool.lastRewardTimestamp,
            block.timestamp
        );
        uint256 tokenReward = (multiplier *
            apexPerSecond *
            pool.allocationPoints) / totalAllocation;

        pool.rewardTokenPerShare += (tokenReward * 1e12) / lpSupply;
        pool.lastRewardTimestamp = block.timestamp;

        emit UpdatePool(
            _poolId,
            block.timestamp,
            lpSupply,
            pool.rewardTokenPerShare
        );
    }

    /**
     * @dev Stake LP tokens into a pool.
     * @param _poolId The ID of the pool.
     * @param _amount The amount of LP tokens to stake.
     */
    function stake(
        uint256 _poolId,
        uint256 _amount
    ) public validatePool(_poolId) nonReentrant {
        if (_amount == 0) revert AmountMustBeGreaterThanZero();

        PoolInfo storage pool = poolInfo[_poolId];
        UserInfo storage user = userInfo[_poolId][_msgSender()];
        updatePool(_poolId);
        if (user.amount != 0) {
            uint256 pending = (user.amount * pool.rewardTokenPerShare) /
                1e12 -
                user.rewardDebt;

            if (pending != 0) {
                _safeApexTransfer(_msgSender(), pending);
                emit Harvest(_msgSender(), _poolId, pending);
            }
        }
        if (_amount != 0) {
            pool.lpToken.safeTransferFrom(
                address(_msgSender()),
                address(this),
                _amount
            );
            user.amount += _amount;
            pool.totalStaked += _amount; // Update total staked amount in the pool
        }

        user.rewardDebt = (user.amount * pool.rewardTokenPerShare) / 1e12;
        emit Deposit(_msgSender(), _poolId, _amount);
    }

    /**
     * @dev Allows a user to unstake a specified amount from a pool.
     * @param _poolId The ID of the pool from which the user wants to unstake.
     * @param _amount The amount to unstake from the pool.
     * Requirements:
     * - The user must have at least `_amount` staked in the pool.
     * - The pool must be valid (as determined by the `validatePool` modifier).
     * Effects:
     * - Updates the pool information.
     * - Transfers any pending rewards to the user.
     * - Decreases the user's staked amount by `_amount`.
     * - Transfers the unstaked tokens back to the user.
     * - Updates the user's pending reward.
     * Emits a `Withdraw` event with the user's address, pool ID, and unstaked amount.
     */
    function unstake(
        uint256 _poolId,
        uint256 _amount
    ) public validatePool(_poolId) nonReentrant {
        if (_amount == 0) revert AmountMustBeGreaterThanZero();

        PoolInfo storage pool = poolInfo[_poolId];
        UserInfo storage user = userInfo[_poolId][_msgSender()];
        // If the user tries to withdraw more than they have staked, revert the transaction
        if (user.amount < _amount) {
            revert TryingToWithdrawTooMuch(_amount, user.amount);
        }
        updatePool(_poolId);
        uint256 pending = (user.amount * pool.rewardTokenPerShare) /
            1e12 -
            user.rewardDebt;

        if (pending != 0) {
            _safeApexTransfer(_msgSender(), pending);
            emit Harvest(_msgSender(), _poolId, pending);
        }
        if (_amount != 0) {
            user.amount = user.amount - _amount;
            pool.totalStaked = pool.totalStaked - _amount; // Update total staked amount in the pool
            pool.lpToken.safeTransfer(address(_msgSender()), _amount);
        }
        user.rewardDebt = (user.amount * pool.rewardTokenPerShare) / 1e12;

        emit Withdraw(_msgSender(), _poolId, _amount);
    }

    /**
     * @dev Automatically compounds the rewards for the user in the specified pool.
     * @notice This function updates the pool information, calculates the pending rewards for the user,
     * and adds the pending rewards to the user's amount. It also updates the user's pending reward.
     */
    function autoCompound() public {
        PoolInfo storage pool = poolInfo[0];
        UserInfo storage user = userInfo[0][_msgSender()];
        updatePool(0);
        if (user.amount != 0) {
            uint256 pending = ((user.amount * pool.rewardTokenPerShare) /
                1e12) - user.rewardDebt;

            if (pending != 0) {
                user.amount += pending;
            }
        }
        user.rewardDebt = (user.amount * pool.rewardTokenPerShare) / 1e12;
    }

    /**
     * @dev Allows a user to emergency withdraw their funds from a specific pool.
     * @param _poolId The ID of the pool from which the user wants to withdraw.
     */
    function emergencyWithdraw(uint256 _poolId) public nonReentrant {
        PoolInfo storage pool = poolInfo[_poolId];
        UserInfo storage user = userInfo[_poolId][_msgSender()];
        pool.lpToken.safeTransfer(address(_msgSender()), user.amount);
        user.amount = 0;
        user.rewardDebt = 0;

        emit EmergencyWithdraw(_msgSender(), _poolId, user.amount);
    }

    /**
     * @dev Changes the address of the developer.
     * @param _treasury The new address of the developer.
     */
    function changeTreasury(
        address _treasury
    ) public onlyRole(DEFAULT_ADMIN_ROLE) {
        if (_treasury == address(this)) revert InvalidTreasuryAddress();
        treasuryAddress = _treasury;
    }

    /**
     * @dev Sets the percentage of rewards allocated to the development team.
     * @param _newTreasuryPercent The new development percentage to be set.
     * @notice Only the manager role can call this function.
     * @notice The new development percentage must be less than or equal to 100.
     */
    function setTreasuryPercent(
        uint256 _newTreasuryPercent
    ) public onlyRole(MANAGER_ROLE) {
        if (_newTreasuryPercent > MAX_TREASURY_PERCENT)
            revert InvalidTreasuryPercent();
        treasuryPercent = _newTreasuryPercent;
    }

    /**
     * @dev Updates the emission rate of APEX tokens per second.
     * Can only be called by an address with the MANAGER_ROLE.
     * Mass updates all pools before updating the emission rate.
     * Emits an `UpdateEmissionRate` event.
     * @param _apexPerSecond The new emission rate of APEX tokens per second.
     */
    function updateEmissionRate(
        uint256 _apexPerSecond
    ) public onlyRole(MANAGER_ROLE) {
        massUpdatePools();

        apexPerSecond = _apexPerSecond;

        emit UpdateEmissionRate(_msgSender(), _apexPerSecond);
    }

    /**
     * @dev Returns the information of a pool.
     * @param _poolId The ID of the pool.
     * @return _lpToken The address of the LP token for the pool.
     * @return _allocationPoints The allocation points for the pool.
     * @return _lastRewardTimestamp The timestamp of the last reward.
     * @return _rewardTokenPerShare The amount of reward tokens per share.
     */
    function getPoolInfo(
        uint256 _poolId
    )
        public
        view
        returns (
            address _lpToken,
            uint256 _allocationPoints,
            uint256 _lastRewardTimestamp,
            uint256 _rewardTokenPerShare,
            uint256 _totalStaked
        )
    {
        return (
            address(poolInfo[_poolId].lpToken),
            poolInfo[_poolId].allocationPoints,
            poolInfo[_poolId].lastRewardTimestamp,
            poolInfo[_poolId].rewardTokenPerShare,
            poolInfo[_poolId].totalStaked
        );
    }

    /**
     * @dev Updates the staking pool allocation points.
     * This function calculates the total allocation points for all pools except the first pool,
     * and assigns one-third of the total allocation points to the first pool.
     * It is an internal function and can only be called from within the contract.
     */
    function _updateStakingPool() internal {
        uint256 length = poolInfo.length;
        uint256 points = 0;
        for (uint256 pid = 1; pid < length; ++pid) {
            points = points + poolInfo[pid].allocationPoints;
        }
        if (points != 0) {
            points = points / 3;
            totalAllocation =
                totalAllocation -
                poolInfo[0].allocationPoints +
                points;
            poolInfo[0].allocationPoints = points;
        }
    }

    /**
     * @dev Safely transfers APEX tokens to a specified address.
     * @param _to The address to transfer APEX tokens to.
     * @param _amount The amount of APEX tokens to transfer.
     */
    function _safeApexTransfer(address _to, uint256 _amount) internal {
        uint256 apexBal = apex.balanceOf(address(this));
        if (_amount > apexBal) {
            _amount = apexBal;
        }
        uint256 devAmount = (_amount * treasuryPercent) / ONE_HUNDRED_PERCENT;
        uint256 userAmount = _amount - devAmount;

        if (devAmount != 0) {
            apex.safeTransfer(treasuryAddress, devAmount);
        }

        if (userAmount != 0) {
            apex.safeTransfer(_to, userAmount);
        }
    }
}
