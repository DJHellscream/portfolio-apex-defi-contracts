// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "./ApexPremier.sol";

/// @title ApexPremierFactory
/// @notice Factory contract for deploying and managing ApexPremier sale contracts
/// @dev Uses OpenZeppelin's Clones pattern for gas-efficient deployment
contract ApexPremierFactory is
    Initializable,
    UUPSUpgradeable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable
{
    /// @notice Role for managing contract parameters and removing premiers
    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");
    /// @notice Role for upgrading the contract implementation
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");
    /// @notice Role for deploying new premier contracts
    bytes32 public constant PREMIER_DEPLOYER_ROLE =
        keccak256("PREMIER_DEPLOYER_ROLE");
    /// @notice Maximum allowed launch fee (50 AVAX)
    uint256 public constant MAX_LAUNCH_FEE = 50 ether;
    /// @notice Maximum allowed fee percentage (5%)
    uint256 public constant MAX_FEE_PERCENTAGE = 500;
    /// @notice Maximum allowed treasury fee percentage (100%)
    uint256 public constant MAX_TREASURY_FEE_PERCENTAGE = 10000;

    /// @notice Array of all deployed ApexPremier contracts
    address[] public allApexPremier;
    /// @notice Implementation contract for ApexPremier
    ApexPremier public premierImplementation;
    /// @notice Implementation address for access control
    address public accessImplementation;
    /// @notice Current launch fee in AVAX
    uint256 public launchFee;
    /// @notice Current fee percentage (in basis points)
    uint256 public feePercentage;
    /// @notice Current treasury fee percentage (in basis points)
    uint256 public treasuryFeePercentage;
    /// @notice Address receiving the revenue
    address public revenue;
    /// @notice Address receiving the treasury fees
    address public treasury;

    /// @notice Mapping of moderator address to their premier contracts
    mapping(address => address[]) public premierByModerator;
    /// @notice Mapping of deployer address to their premier contracts
    mapping(address => address[]) public premierByDeployer;

    /**
     * All new state variables must be added below this line.
     * =====================================================
     */
    /// @notice Mapping of premier address to its index in allApexPremier array
    mapping(address => uint256) public premierToIndex;

    /// @dev Reserved storage slots for future state variables
    uint256[49] private __gap;

    /// @notice Emitted when a new premier contract is deployed
    event PremierDeployed(
        address indexed contractAddress,
        address indexed premierModerator
    );
    /// @notice Emitted when a premier contract is removed
    event PremierRemoved(address indexed premier);

    /// @notice Error thrown when implementation address is invalid
    error InvalidImplementation(string message);
    /// @notice Error thrown when fee percentage is invalid
    error InvalidFeePercentage();
    /// @notice Error thrown when premier contract is not found
    error PremierNotFound();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initializes the contract with initial parameters
    /// @param revenue_ Address to receive revenue
    /// @param treasury_ Address to receive treasury fees
    /// @param premierImplementation_ Address of the ApexPremier implementation
    /// @param accessImplementation_ Address of the access control implementation
    function initialize(
        address revenue_,
        address treasury_,
        address premierImplementation_,
        address accessImplementation_
    ) public initializer {
        __AccessControl_init();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();

        if (premierImplementation_ == address(0)) {
            revert InvalidImplementation(
                "Premier implementation cannot be zero address"
            );
        }

        premierImplementation = ApexPremier(payable(premierImplementation_));
        accessImplementation = accessImplementation_;
        launchFee = 10 ether;
        feePercentage = 250; // 2.5%
        treasuryFeePercentage = 1000; // 10% of the fees
        revenue = revenue_;
        treasury = treasury_;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MANAGER_ROLE, msg.sender);
        _grantRole(UPGRADER_ROLE, msg.sender);
        _grantRole(PREMIER_DEPLOYER_ROLE, msg.sender);
    }

    /// @notice Deploys a new ApexPremier contract
    /// @param token_ The ERC20 token to be sold
    /// @param name_ Name of the premier sale
    /// @param premierModerator Address of the moderator for the sale
    /// @return Address of the newly deployed premier contract
    function deployApexPremier(
        IERC20 token_,
        string memory name_,
        address premierModerator
    ) external onlyRole(PREMIER_DEPLOYER_ROLE) nonReentrant returns (address) {
        address premierClone = Clones.clone(address(premierImplementation));

        ApexPremier(payable(premierClone)).initialize(
            name_,
            address(token_),
            premierModerator,
            accessImplementation,
            launchFee,
            feePercentage,
            treasuryFeePercentage,
            revenue,
            treasury
        );

        premierToIndex[premierClone] = allApexPremier.length;
        allApexPremier.push(premierClone);
        premierByDeployer[msg.sender].push(premierClone);
        premierByModerator[premierModerator].push(premierClone);
        emit PremierDeployed(premierClone, premierModerator);
        return premierClone;
    }

    /// @notice Returns the total number of deployed premier contracts
    function getAllPremierLength() external view returns (uint256) {
        return allApexPremier.length;
    }

    /// @notice Returns array of all deployed premier contracts
    function getAllPremier() external view returns (address[] memory) {
        return allApexPremier;
    }

    /// @notice Returns array of premier contracts for a specific moderator
    /// @param premierModerator Address of the moderator
    function getPremierByModerator(
        address premierModerator
    ) external view returns (address[] memory) {
        return premierByModerator[premierModerator];
    }

    /// @notice Returns array of premier contracts for a specific deployer
    /// @param deployer Address of the deployer
    function getPremierByDeployer(
        address deployer
    ) external view returns (address[] memory) {
        return premierByDeployer[deployer];
    }

    /// @notice Updates the premier implementation address
    /// @param newImplementation Address of the new implementation
    function updateApexPremier(
        address newImplementation
    ) external onlyRole(MANAGER_ROLE) {
        premierImplementation = ApexPremier(payable(newImplementation));
    }

    /// @notice Updates the launch fee
    /// @param newLaunchFee New launch fee amount
    function updateLaunchFee(
        uint256 newLaunchFee
    ) external onlyRole(MANAGER_ROLE) {
        if (newLaunchFee > MAX_LAUNCH_FEE) {
            revert InvalidLaunchFee();
        }
        launchFee = newLaunchFee;
    }

    /// @notice Updates the fee percentage
    /// @param newFeePercentage New fee percentage in basis points
    function updateFeePercentage(
        uint256 newFeePercentage
    ) external onlyRole(MANAGER_ROLE) {
        if (newFeePercentage > MAX_FEE_PERCENTAGE) {
            revert InvalidFeePercentage();
        }
        feePercentage = newFeePercentage;
    }

    /// @notice Updates the treasury fee percentage
    /// @param newTreasuryFeePercentage New treasury fee percentage in basis points
    function updateTreasuryFeePercentage(
        uint256 newTreasuryFeePercentage
    ) external onlyRole(MANAGER_ROLE) {
        if (newTreasuryFeePercentage > MAX_TREASURY_FEE_PERCENTAGE) {
            revert InvalidFeePercentage();
        }
        treasuryFeePercentage = newTreasuryFeePercentage;
    }

    /// @notice Updates the revenue address
    /// @param newRevenue New revenue address
    function updateRevenue(address newRevenue) external onlyRole(MANAGER_ROLE) {
        if (newRevenue == address(0)) {
            revert InvalidAddress();
        }
        revenue = newRevenue;
    }

    /// @notice Updates the treasury address
    /// @param newTreasury New treasury address
    function updateTreasury(
        address newTreasury
    ) external onlyRole(MANAGER_ROLE) {
        if (newTreasury == address(0)) {
            revert InvalidAddress();
        }
        treasury = newTreasury;
    }

    /// @notice Removes a premier contract from tracking
    /// @param premier Address of the premier contract to remove
    function removePremier(address premier) external onlyRole(MANAGER_ROLE) {
        uint256 index = premierToIndex[premier];

        // Check if premier exists (if index is 0, also verify it's not the first element)
        if (index == 0 && allApexPremier[0] != premier) {
            revert PremierNotFound();
        }

        uint256 lastIndex = allApexPremier.length - 1;
        address lastPremier = allApexPremier[lastIndex];

        // Move the last element to the removed position (unless it's the last element)
        if (index != lastIndex) {
            allApexPremier[index] = lastPremier;
            premierToIndex[lastPremier] = index;
        }

        // Remove the last element and clean up the mapping
        allApexPremier.pop();
        delete premierToIndex[premier];

        emit PremierRemoved(premier);
    }

    /// @notice Internal function to authorize contract upgrades
    /// @param newImplementation Address of the new implementation
    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyRole(UPGRADER_ROLE) {}
}
