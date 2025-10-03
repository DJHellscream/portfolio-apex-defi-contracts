// SPDX-License-Identifier: Unlicensed
pragma solidity ^0.8.20;

import "./DEXHelperV2.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/proxy/Clones.sol";

contract Master is
    Initializable,
    UUPSUpgradeable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable
{
    using SafeERC20 for IERC20;

    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");
    bytes32 public constant REVENUE_COLLECTOR_ROLE =
        keccak256("REVENUE_COLLECTOR_ROLE");
    bytes32 public constant DEPLOYER_ROLE = keccak256("DEPLOYER_ROLE");

    address public ARBITRAGEUR;

    address public dexHelperImplementation;
    address[] public arbitrageContracts;
    mapping(address => bool) public isArbitrageContract;
    mapping(address => uint256) public contractIndex; // Store the index of each contract in the array

    // ALL NEW STATE VARIABLES MUST BE ADDED BELOW THIS LINE

    uint256[50] private __gap; // reserve 50 slots for future state variables

    error FailedToSendNativeCurrency(address recipient, uint256 amount);
    error InvalidAddress(address recipient);
    error InsufficientNativeFunds(uint256 balance, uint256 totalAmount);
    error InvalidRange();
    error OutOfBounds();
    error DuplicateAddress(address duplicate);
    error ContractNotFound(address contractAddress);

    event ArbitrageContractDeployed(address indexed contractAddress);
    event ArbitrageContractAdded(address indexed contractAddress);
    event ArbitrageContractRemoved(address indexed contractAddress);
    event NativeDistributed(uint256 amount, uint8 start, uint8 end);
    event TokensCollected(address token, uint256 amount);
    event NativeCollected(uint256 amount);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() initializer {}

    function initialize() public initializer {
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        dexHelperImplementation = 0xED9E142A9601b023eD1783eFE8653337AeBcF9Ab;
        ARBITRAGEUR = 0x305e00C6C4e7FfDe0c72ce7A95A22eb025f1feBE;

        _grantRole(UPGRADER_ROLE, msg.sender);
        _grantRole(REVENUE_COLLECTOR_ROLE, msg.sender);
        _grantRole(DEPLOYER_ROLE, msg.sender);
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // Add a new arbitrage contract to the list
    function addArbitrageContract(
        address arbitrageContract
    ) public onlyRole(REVENUE_COLLECTOR_ROLE) {
        _addArbitrageContract(arbitrageContract);
    }

    function addArbitrageContracts(
        address[] calldata arbitrageContracts_
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        for (uint i = 0; i < arbitrageContracts_.length; i++) {
            _addArbitrageContract(arbitrageContracts_[i]);
        }
    }

    // Remove an arbitrage contract from the list
    function removeArbitrageContract(
        address arbitrageContract
    ) public onlyRole(REVENUE_COLLECTOR_ROLE) {
        if (!isArbitrageContract[arbitrageContract])
            revert ContractNotFound(arbitrageContract);

        // Find the index of the contract to remove
        uint256 index = contractIndex[arbitrageContract];
        address lastContract = arbitrageContracts[
            arbitrageContracts.length - 1
        ];

        arbitrageContracts[index] = lastContract; // Move last contract to the removed spot
        contractIndex[lastContract] = index; // Update the index of the moved contract

        arbitrageContracts.pop(); // Remove the last element
        delete contractIndex[arbitrageContract]; // Clean up the mapping
        delete isArbitrageContract[arbitrageContract];

        emit ArbitrageContractRemoved(arbitrageContract);
    }

    function distributeNativeToArbitrageContracts(
        uint256 amount,
        uint8 start,
        uint8 end
    ) external payable onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 value = msg.value > 0 ? msg.value : amount;
        _distributeNativeToArbitrageContracts(value, start, end);
        emit NativeDistributed(value, start, end);
    }

    function distributeNativeToArbitrageContracts(
        uint256 amount
    ) external payable onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 value = msg.value > 0 ? msg.value : amount;

        _distributeNativeToArbitrageContracts(
            value,
            0,
            uint8(arbitrageContracts.length - 1)
        );
        emit NativeDistributed(value, 0, uint8(arbitrageContracts.length - 1));
    }

    // Withdraw AVAX from all arbitrage contracts to this master contract
    function collectAllNative() external onlyRole(REVENUE_COLLECTOR_ROLE) {
        for (uint i = 0; i < arbitrageContracts.length; i++) {
            DEXHelperV2(payable(arbitrageContracts[i])).withdrawAllNative(
                address(this)
            );
        }
        emit NativeCollected(address(this).balance);
    }

    // Withdraw tokens from all arbitrage contracts to this master contract
    function collectAllTokens(
        IERC20 token
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 initialBalance = token.balanceOf(address(this));
        for (uint i = 0; i < arbitrageContracts.length; i++) {
            DEXHelperV2(payable(arbitrageContracts[i])).withdrawAllTokens(
                token,
                address(this)
            );
        }

        uint256 totalTokensCollected = token.balanceOf(address(this)) -
            initialBalance;
        emit TokensCollected(address(token), totalTokensCollected);
    }

    // Distribute collected funds to a specified recipient
    function withdrawNative(
        address recipient
    ) external nonReentrant onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 balance = address(this).balance;

        if (balance == 0) return;

        if (recipient == address(0)) revert InvalidAddress(recipient);

        (bool success, ) = payable(recipient).call{value: balance}("");
        if (!success) revert FailedToSendNativeCurrency(recipient, balance);
    }

    function withdrawTokens(
        IERC20 token,
        address recipient
    ) external nonReentrant onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 balance = IERC20(token).balanceOf(address(this));

        if (balance == 0) return;

        if (recipient == address(0)) revert InvalidAddress(recipient);

        IERC20(token).safeTransfer(recipient, balance); // Transfer tokens back to the caller
    }

    function deployArbitrageContract() external onlyRole(DEPLOYER_ROLE) {
        if (dexHelperImplementation == address(0))
            revert InvalidAddress(dexHelperImplementation);

        address arbitrageContract = Clones.clone(dexHelperImplementation);
        if (isArbitrageContract[arbitrageContract]) {
            revert DuplicateAddress(arbitrageContract);
        }
        DEXHelperV2(payable(arbitrageContract)).initialize(
            address(this),
            ARBITRAGEUR
        );
        _addArbitrageContract(arbitrageContract);
        emit ArbitrageContractDeployed(arbitrageContract);
    }

    function setBIFKNV2Implementation(
        address bifknV2Implementation_
    ) external onlyRole(DEPLOYER_ROLE) {
        if (bifknV2Implementation_ == address(0))
            revert InvalidAddress(bifknV2Implementation_);
        dexHelperImplementation = bifknV2Implementation_;
    }

    function setArbitrageur(
        address arbitrageur
    ) external onlyRole(DEPLOYER_ROLE) {
        if (arbitrageur == address(0)) revert InvalidAddress(arbitrageur);
        ARBITRAGEUR = arbitrageur;
    }

    function getArbitrageContracts() external view returns (address[] memory) {
        return arbitrageContracts;
    }

    function _distributeNativeToArbitrageContracts(
        uint256 amount,
        uint8 start,
        uint8 end
    ) internal {
        if (amount == 0) return;
        require(
            arbitrageContracts.length > 0,
            "No arbitrage contracts to distribute to"
        );
        if (end >= arbitrageContracts.length) revert OutOfBounds();
        if (end < start) revert InvalidRange();

        uint256 numContracts = end - start + 1;
        require(numContracts > 0, "Invalid range");
        uint256 amountPerContract = amount / numContracts;
        uint256 remainder = amount % numContracts;

        for (uint i = start; i <= end; i++) {
            uint256 amountToSend = amountPerContract;

            // Send the remainder to the last contract in the range
            if (i == end) {
                amountToSend += remainder;
            }

            (bool success, ) = payable(arbitrageContracts[i]).call{
                value: amountToSend
            }("");
            if (!success) {
                revert FailedToSendNativeCurrency(
                    arbitrageContracts[i],
                    amountToSend
                );
            }
        }
    }

    function _addArbitrageContract(address arbitrageContract) internal {
        if (
            arbitrageContract == address(0) ||
            arbitrageContract == address(this)
        ) {
            revert InvalidAddress(arbitrageContract);
        }
        if (isArbitrageContract[arbitrageContract])
            revert DuplicateAddress(arbitrageContract);

        arbitrageContracts.push(arbitrageContract);
        contractIndex[arbitrageContract] = arbitrageContracts.length - 1; // Store index in the mapping
        isArbitrageContract[arbitrageContract] = true;
        emit ArbitrageContractAdded(arbitrageContract);
    }

    /**
     * @dev Required by UUPSUpgradeable to authorize upgrades.
     */
    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyRole(UPGRADER_ROLE) {}

    // Allow this contract to receive native currency
    receive() external payable {}
}
