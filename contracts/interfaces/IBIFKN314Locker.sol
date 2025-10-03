// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IBIFKN314Locker {
    struct LockedToken {
        IERC20 token;
        uint256 amount;
        uint256 unlockTime;
        uint256 totalLockDuration;
        address owner;
        uint256 lockId;
        bool claimed;
    }

    event LockLiquidity(
        address indexed user,
        uint256 lockId,
        uint256 unlockTime
    );
    event UnlockLiquidity(address indexed user, uint256 lockId);

    function lockTokens(
        IERC20 token,
        uint256 amount,
        uint256 daysToLock
    ) external;

    function extendLockDuration(
        uint256 lockId,
        uint256 additionalDuration
    ) external;

    function claimUnlockedTokens(uint256 lockId) external;

    function claimAllUnlockedTokens() external;

    function transferLockOwnership(uint256 _lockId, address _newOwner) external;

    function getUserLocks(
        address user
    ) external view returns (uint256[] memory);

    function getLockDetails(
        uint256 lockId
    ) external view returns (LockedToken memory);

    function getAllLockDetailsForUser(
        address user
    ) external view returns (LockedToken[] memory);

    function getLockDetailsByUserAndToken(
        address user,
        address token
    ) external view returns (LockedToken[] memory);

    function getLockDetailsByToken(
        address token
    ) external view returns (LockedToken[] memory);

    function getUserLocksCount(address user) external view returns (uint256);

    function lockedTokensLength() external view returns (uint256);

    function getLockedTokens() external view returns (LockedToken[] memory);
}
