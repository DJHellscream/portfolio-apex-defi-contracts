// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BIFKN314Locker is Ownable(msg.sender), ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant FEE_RATE = 100; // 1%
    uint256 public constant EXTEND_LOCK_DURATION_FEE_RATE = 50; // 0.5%
    uint256 public maxLocksPerUser;
    address public feeTo;
    address public feeToSetter;

    /**
     * @dev Represents a locked  (Liquidity Provider) token.
     *
     * Each locked  token has the following properties:
     * - `token`: The address of the token being locked.
     * - `amount`: The amount of tokens being locked.
     * - `unlockTime`: The timestamp when the tokens can be unlocked.
     * - `owner`: The address of the user who owns the locked tokens.
     */
    struct LockedToken {
        IERC20 token;
        uint256 amount;
        uint256 unlockTime;
        uint256 totalLockDuration;
        address owner;
        uint256 lockId;
        bool claimed;
    }

    // Mapping from lock ID to the owner's address
    mapping(uint256 => address) public lockOwner;

    // Mapping from user address to an array of lock IDs
    mapping(address => uint256[]) public userLockIds;

    // Array to store all locks
    LockedToken[] public lockedTokens;

    event LockTokens(address indexed user, uint256 lockId, uint256 unlockTime);
    event ExtendLockDuration(
        address indexed user,
        uint256 lockId,
        uint256 additionalDuration
    );
    event ClaimUnlockedTokens(address indexed user, uint256 lockId);
    event TransferLockOwnership(
        uint256 indexed lockId,
        address indexed oldOwner,
        address indexed newOwner
    );

    error AmountMustBeGreaterThanZero();
    error InvalidLockId();
    error UnauthorizedLockId();
    error InvalidAddress(address address_);
    error OnlyFeeToSetter(address caller);
    error LockNotExpired(uint256 unlockTime, uint256 currentTime);
    error AlreadyClaimed();
    error InvalidMaxLocksPerUser();
    error MaxLocksPerUserReached();

    /**
     * @dev Modifier to restrict access to the `onlyFeeToSetter` function.
     * It ensures that only the `feeToSetter` address can execute the function.
     * Reverts with an error message if the caller is not the `feeToSetter`.
     */
    modifier onlyFeeToSetter() {
        if (_msgSender() != feeToSetter) revert OnlyFeeToSetter(_msgSender());
        _;
    }

    /**
     * @dev Initializes the contract with the specified feeTo and feeToSetter addresses.
     * @param _feeTo The address where the fees will be sent to.
     * @param _feeToSetter The address that is allowed to update the feeTo address.
     */
    constructor(address _feeTo, address _feeToSetter) {
        if (_feeTo == address(0)) {
            revert InvalidAddress(_feeTo);
        }
        if (_feeToSetter == address(0)) {
            revert InvalidAddress(_feeToSetter);
        }
        feeTo = _feeTo;
        feeToSetter = _feeToSetter;
        maxLocksPerUser = 200;
    }

    /**
     * @dev Updates the feeTo address.
     * @param _feeTo The address where the fees will be sent to.
     */
    function setFeeTo(address _feeTo) external onlyFeeToSetter {
        if (_feeTo == address(0)) {
            revert InvalidAddress(_feeTo);
        }

        feeTo = _feeTo;
    }

    /**
     * @dev Updates the feeToSetter address.
     * @param _feeToSetter The address that is allowed to update the feeTo address.
     */
    function setFeeToSetter(address _feeToSetter) external onlyFeeToSetter {
        if (_feeToSetter == address(0)) {
            revert InvalidAddress(_feeToSetter);
        }

        feeToSetter = _feeToSetter;
    }

    /**
     * @dev Locks tokens in the contract for a specified duration.
     * @param _token The token to lock.
     * @param _amount The amount of tokens to lock.
     * @param _daysToLock The number of days to lock the tokens for.
     */
    function lockTokens(
        IERC20 _token,
        uint256 _amount,
        uint256 _daysToLock
    ) external nonReentrant {
        if (_amount == 0) {
            revert AmountMustBeGreaterThanZero();
        }
        if (_daysToLock == 0) {
            revert AmountMustBeGreaterThanZero();
        }
        address sender = _msgSender();

        if (userLockIds[sender].length >= maxLocksPerUser) {
            revert MaxLocksPerUserReached();
        }

        uint256 unlockTime = block.timestamp + (_daysToLock * 1 days);
        uint256 fee = (_amount * FEE_RATE) / 10000; // 1% fee
        uint256 amountAfterFee = _amount - fee;

        uint256 lockId = lockedTokens.length; // Lock ID is the index of the lock in the array
        LockedToken memory newLock = LockedToken({
            token: _token,
            amount: amountAfterFee,
            unlockTime: unlockTime,
            totalLockDuration: _daysToLock,
            owner: sender,
            lockId: lockId,
            claimed: false
        });

        lockedTokens.push(newLock);
        userLockIds[sender].push(lockId);
        lockOwner[lockId] = sender;

        _token.safeTransferFrom(sender, feeTo, fee); // Transfer fee to feeTo address
        _token.safeTransferFrom(sender, address(this), amountAfterFee); // Transfer tokens to this contract

        emit LockTokens(sender, lockId, unlockTime);
    }

    /**
     * Allows users to extend the lock duration of specific locked tokens by ID.
     * @param _lockId The unique identifier of the locked position to extend.
     * @param _additionalDurationInDays The additional duration in days to extend the lock period.
     */
    function extendLockDuration(
        uint256 _lockId,
        uint256 _additionalDurationInDays
    ) public nonReentrant {
        if (_additionalDurationInDays == 0)
            revert AmountMustBeGreaterThanZero();

        address sender = _msgSender();

        if (_lockId >= lockedTokens.length) {
            revert InvalidLockId();
        }
        if (lockOwner[_lockId] != sender) {
            revert UnauthorizedLockId();
        }
        if (lockedTokens[_lockId].claimed) {
            revert AlreadyClaimed();
        }

        LockedToken storage lock = lockedTokens[_lockId];

        uint256 fee = (lock.amount * EXTEND_LOCK_DURATION_FEE_RATE) / 10000; // 0.5% fee
        // if the lock is already expired, the additional duration will be added to the current time
        if (block.timestamp >= lock.unlockTime) {
            lock.unlockTime =
                block.timestamp +
                (_additionalDurationInDays * 1 days);
            // if the lock is expired, duration can be extended for the original fee
            // This is to encourage users to extend the lock duration before the lock expires
            fee = (lock.amount * FEE_RATE) / 10000; // 1% fee
        } else {
            // if the lock is not expired, the additional duration will be added to the current unlock time
            // for the extend lock duration fee of 0.5%
            lock.unlockTime += (_additionalDurationInDays * 1 days);
        }

        // update the total lock duration
        lock.totalLockDuration += _additionalDurationInDays;
        lock.amount -= fee;
        lock.token.safeTransfer(feeTo, fee); // Transfer fee to feeTo address

        emit ExtendLockDuration(sender, _lockId, _additionalDurationInDays);
    }

    /**
     * @dev Allows the lock owner to claim unlocked tokens.
     * @param _lockId The ID of the lock.
     */
    function claimUnlockedTokens(uint256 _lockId) public nonReentrant {
        address sender = _msgSender();

        if (_lockId >= lockedTokens.length) {
            revert InvalidLockId();
        }
        if (lockOwner[_lockId] != sender) {
            revert UnauthorizedLockId();
        }
        if (lockedTokens[_lockId].claimed) {
            revert AlreadyClaimed();
        }
        LockedToken storage lock = lockedTokens[_lockId];

        if (block.timestamp < lock.unlockTime) {
            revert LockNotExpired(lock.unlockTime, block.timestamp);
        }

        if (block.timestamp >= lock.unlockTime) {
            lockOwner[_lockId] = address(0);
            lock.claimed = true;
            lock.token.safeTransfer(sender, lock.amount);

            emit ClaimUnlockedTokens(sender, _lockId);
        }
    }

    /**
     * @dev Claims all unlocked tokens for the caller.
     * This function transfers the unlocked tokens to the caller's address.
     * Only tokens associated with the caller's lock IDs and whose unlock time has passed will be claimed.
     * Emits a `ClaimUnlockedTokens` event for each successfully claimed token.
     */

    function claimAllUnlockedTokens() public nonReentrant {
        address sender = _msgSender();
        uint256[] memory lockIds = userLockIds[sender];
        uint256 lockIdsLength = lockIds.length;

        for (uint256 i = 0; i < lockIdsLength; i++) {
            uint256 lockId = lockIds[i];
            LockedToken storage lock = lockedTokens[lockId];

            // if the lock is claimed, it cannot be claimed again
            if (!lock.claimed && block.timestamp >= lock.unlockTime) {
                lockOwner[lockId] = address(0);
                lock.claimed = true;
                lock.token.safeTransfer(sender, lock.amount);

                emit ClaimUnlockedTokens(sender, lockId);
            }
        }
    }

    /**
     * @dev Transfers the ownership of a lock to a new owner.
     * @param _lockId The ID of the lock to transfer ownership.
     * @param _newOwner The address of the new owner.
     * @notice This function can only be called by the current owner of the lock.
     * @notice The new owner cannot be the zero address.
     * @notice If the lock ID is invalid or the caller is not the current owner, the function will revert.
     * @notice The lock ownership is updated, and the lock is added to the new owner's list of locks.
     * @notice The lock is removed from the old owner's list of locks.
     * @notice Emits a TransferLockOwnership event with the lock ID, the current owner, and the new owner.
     */
    function transferLockOwnership(
        uint256 _lockId,
        address _newOwner
    ) public nonReentrant {
        if (_newOwner == address(0)) revert InvalidAddress(_newOwner);
        if (_newOwner == _msgSender()) revert InvalidAddress(_newOwner);
        address sender = _msgSender();

        if (_lockId >= lockedTokens.length) {
            revert InvalidLockId();
        }
        if (lockOwner[_lockId] != sender) {
            revert UnauthorizedLockId();
        }
        // if the lock is claimed, it cannot be transferred
        if (lockedTokens[_lockId].claimed) {
            revert AlreadyClaimed();
        }

        lockOwner[_lockId] = _newOwner; // Update lock owner
        userLockIds[_newOwner].push(_lockId); // Add lock to new owner
        // Remove lock from old owner
        uint256[] storage oldOwnerLockIds = userLockIds[sender];
        uint256 oldOwnerLockIdsLength = oldOwnerLockIds.length;
        for (uint256 i = 0; i < oldOwnerLockIdsLength; i++) {
            if (oldOwnerLockIds[i] == _lockId) {
                oldOwnerLockIds[i] = oldOwnerLockIds[oldOwnerLockIdsLength - 1];
                oldOwnerLockIds.pop();
                break;
            }
        }

        emit TransferLockOwnership(_lockId, sender, _newOwner);
    }

    /**
     * @dev Returns the lock IDs for a given user.
     * @param _user The address of the user.
     * @return _lockIDs An array of lock IDs.
     */
    function getUserLocks(
        address _user
    ) external view returns (uint256[] memory _lockIDs) {
        return userLockIds[_user];
    }

    /**
     * @dev Retrieves the details of a specific lock.
     * @param _lockId The ID of the lock to retrieve details for.
     * @return _lockDetails The details of the lock as a `LockedToken` struct.
     */
    function getLockDetails(
        uint256 _lockId
    ) external view returns (LockedToken memory _lockDetails) {
        return lockedTokens[_lockId];
    }

    /**
     * @dev Retrieves all lock details for a given user.
     * @param _user The address of the user.
     * @return _lockDetails An array of LockedToken structs representing the lock details.
     */
    function getAllLockDetailsForUser(
        address _user
    ) external view returns (LockedToken[] memory _lockDetails) {
        uint256[] memory lockIds = userLockIds[_user];
        uint256 lockIdsLength = lockIds.length; // Cached length for gas optimization
        LockedToken[] memory locks = new LockedToken[](lockIdsLength);

        for (uint256 i = 0; i < lockIdsLength; i++) {
            locks[i] = lockedTokens[lockIds[i]];
        }

        return locks;
    }

    /**
     * @dev Retrieves the lock details for a specific user and token.
     * @param _user The address of the user.
     * @param _token The address of the token.
     * @return _lockDetails An array of LockedToken structs representing the lock details.
     */
    function getLockDetailsByUserAndToken(
        address _user,
        IERC20 _token
    ) external view returns (LockedToken[] memory _lockDetails) {
        uint256[] memory lockIds = userLockIds[_user];
        uint256 relevantLocksCount = 0;
        uint256 lockIdsLength = lockIds.length;

        // First pass: Count relevant locks
        for (uint256 i = 0; i < lockIdsLength; i++) {
            if (lockedTokens[lockIds[i]].token == _token) {
                relevantLocksCount++;
            }
        }

        // Allocate array of the correct size
        LockedToken[] memory relevantLocks = new LockedToken[](
            relevantLocksCount
        );

        // Second pass: Populate the array
        uint256 counter = 0;
        for (uint256 i = 0; i < lockIdsLength; i++) {
            if (lockedTokens[lockIds[i]].token == _token) {
                relevantLocks[counter] = lockedTokens[lockIds[i]];
                counter++;
            }
        }

        return relevantLocks;
    }

    /**
     * @dev Retrieves the lock details for a specific token.
     * @param _token The ERC20 token for which to retrieve the lock details.
     * @return _lockDetails An array of LockedToken structs representing the lock details.
     */
    function getLockDetailsByToken(
        IERC20 _token
    ) external view returns (LockedToken[] memory _lockDetails) {
        uint256 lockCount = lockedTokens.length;
        uint256 relevantLocksCount = 0;

        // First pass: Count relevant locks
        for (uint256 i = 0; i < lockCount; i++) {
            if (lockedTokens[i].token == _token) {
                relevantLocksCount++;
            }
        }

        // Allocate array of the correct size
        LockedToken[] memory relevantLocks = new LockedToken[](
            relevantLocksCount
        );

        // Second pass: Populate the array
        uint256 counter = 0;
        for (uint256 i = 0; i < lockCount; i++) {
            if (lockedTokens[i].token == _token) {
                relevantLocks[counter] = lockedTokens[i];
                counter++;
            }
        }

        return relevantLocks;
    }

    /**
     * @dev Returns the number of locks for a given user.
     * @param _user The address of the user.
     * @return _count The number of locks.
     */
    function getUserLocksCount(
        address _user
    ) external view returns (uint256 _count) {
        return userLockIds[_user].length;
    }

    /**
     * @dev Returns the length of the `lockedTokens` array.
     * @return The length of the `lockedTokens` array.
     */
    function lockedTokensLength() external view returns (uint256) {
        return lockedTokens.length;
    }

    /**
     * @dev Retrieves an array of locked tokens.
     * @return An array of LockedToken structs representing the locked tokens.
     */
    function getLockedTokens() external view returns (LockedToken[] memory) {
        return lockedTokens;
    }

    /**
     * @dev Sets the maximum number of locks per user.
     * @param _maxLocksPerUser The maximum number of locks per user.
     */
    function setMaxLocksPerUser(uint256 _maxLocksPerUser) external onlyOwner {
        if (_maxLocksPerUser == 0) revert InvalidMaxLocksPerUser();
        maxLocksPerUser = _maxLocksPerUser;
    }
}
