// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ApexPremierAccess
/// @notice Handles role-based access control for the Apex Premier system
/// @dev Extends OpenZeppelin's AccessControl contract
contract ApexPremierAccess is AccessControl {
    /// @notice Role identifier for admin privileges
    /// @dev Computed as keccak256("ADMIN_ROLE")
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    /// @notice Sets up initial roles when contract is deployed
    /// @dev Grants both DEFAULT_ADMIN_ROLE and ADMIN_ROLE to contract deployer
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
    }

    /// @notice Checks if an account has admin privileges
    /// @param account The address to check for admin role
    /// @return bool True if account has admin role, false otherwise
    function isAdmin(address account) public view returns (bool) {
        return hasRole(ADMIN_ROLE, account);
    }
}
