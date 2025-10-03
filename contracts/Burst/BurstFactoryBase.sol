// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./BurstDistributor.sol";
import "./interfaces/IRouterBase.sol";
import "./interfaces/IBurstToken.sol";
import "../interfaces/IBIFKN314FactoryV2.sol";

/**
 * @title BurstFactoryBase
 * @dev This contract is responsible for creating and managing instances of Burst contracts.
 * It provides the necessary functions to deploy new Burst contracts and keep track of them.
 *
 * The contract uses multiple OpenZeppelin upgradeable modules:
 * - Initializable: To support the initialization pattern for upgradeable contracts.
 * - UUPSUpgradeable: To support the UUPS (Universal Upgradeable Proxy Standard) pattern.
 * - AccessControlUpgradeable: To manage role-based access control.
 * - ReentrancyGuardUpgradeable: To prevent reentrant calls.
 * - PausableUpgradeable: To allow pausing and unpausing of contract functions.
 *
 * The contract also uses SafeERC20 for safe interactions with ERC20 tokens.
 *
 * Key functionalities include:
 * - Creating new Burst tokens with or without an initial buy.
 * - Managing liquidity pools for Uni, Aero, and Burst.
 * - Setting and managing various parameters like fees, allocations, and epochs.
 * - Handling the launch process of new tokens, including setting up liquidity and distributing rewards.
 *
 * The contract emits several events to track important actions such as token creation, curve creation, and token swaps.
 *
 * The contract also defines multiple custom errors for better error handling and readability.
 */

contract BurstFactoryBase is
    Initializable,
    UUPSUpgradeable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    PausableUpgradeable
{
    using SafeERC20 for IERC20;

    address public constant DEAD_ADDRESS =
        0x000000000000000000000000000000000000dEaD;

    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");
    bytes32 public constant FEE_TO_SETTER_ROLE =
        keccak256("FEE_TO_SETTER_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");

    uint256 public constant BASIS_POINTS = 10000; // Representing 100%
    uint256 public constant MAX_CREATOR_REWARDS = 1 ether;
    uint256 public constant MAX_LAUNCH_FEE = 1 ether;
    uint256 public constant MIN_BUY = 0.0001 ether;
    uint256 public constant MAX_INITIAL_BUY = 1 ether;

    struct Curve {
        uint256[] distribution;
        uint256[] binStepScaleFactor; // Precomputed scaling for each bin.
        uint256 percentOfLP; // 500 = 5%
        uint256 avaxAtLaunch;
        uint256 basePrice;
    }

    struct Token {
        address creator;
        uint8 curveIndex;
        uint256 currentIndex;
        uint256 currentValue;
        uint256 initialSupply;
        bool hasLaunched;
        uint256 launchTime;
    }

    /**
     * @dev Instance of the IBIFKN314Factory interface.
     * This variable holds a reference to the BIFKN314 factory contract.
     */
    IBIFKN314FactoryV2 public bifknFactory;

    // Addresses grouped together
    address public AERO_ROUTER;
    address public UNI_ROUTER;
    address public feeTo;
    address public feeToSetter;
    address public launchFeeTo;

    // uint256 grouped together to minimize storage slots used
    uint256 public launchFee;
    uint256 public creatorRewards;
    uint256 public feeRate; // 50 = 0.5%
    uint256 public creatorFeeRate; // 50 = 0.5%
    uint256 public percentDistributedPerEpoch; // 50 = 0.5%
    uint256 public epochsToWithdraw; // number of epochs to withdraw
    uint256 public burstAllocation; // in basis points, e.g., 5000 for 50%
    uint256 public aeroAllocation; // e.g., 2500 for 25%
    uint256 public uniAllocation; // e.g., 2500 for 25%

    // Other types and structures
    address[] public allTokens;

    mapping(uint8 => Curve) public curves;
    mapping(address => Token) public tokens;
    mapping(address => address) public tokenToNursery;

    /**
     * All new state variables must be added below this line.
     * =====================================================
     */

    /**
     * @dev This private state variable reserves 50 slots for future state variables.
     */
    uint256[50] private __gap; // reserve 50 slots for future state variables

    event TokenCreated(
        address indexed token,
        address indexed creator,
        bool whitelistEnabled,
        uint256 curveIndex
    );

    event CurveCreated(uint indexed curveIndex);

    event BurstSwap(
        address indexed token,
        address indexed sender,
        uint256 amount0In,
        uint256 amount0Out,
        uint256 amount1In,
        uint256 amount1Out
    );

    event CurveCompleted(
        address indexed token0,
        address indexed dist,
        address aeroLP,
        address uniLP
    );

    error TotalSupplyTooLow(uint256 totalSupply);
    error CurveDoesNotExist();
    error CurveAlreadyInUse();
    error FractionTooLow();
    error FractionTooHigh();
    error InvalidBin();
    error InvalidTotalDistribution();
    error NotEnoughFunds();
    error TooMuchFunds();
    error InvalidAddress();
    error InvalidFeeRate();
    error FailedToSendNativeCurrency();
    error InvalidAmount();
    error TokenDoesNotExist();
    error SlippageLimit();
    error AlreadyLaunched();
    error CreatorRewardsTooHigh();
    error LaunchFeeTooHigh();
    error InvalidAllocations();
    error DivisionByZero();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() initializer {}

    function initialize(
        IBIFKN314FactoryV2 _bifknFactory,
        address aeroRouter_,
        address uniswapRouter_
    ) public initializer {
        __AccessControl_init();
        __ReentrancyGuard_init();
        __Pausable_init();
        __UUPSUpgradeable_init();

        if (
            address(_bifknFactory) == address(0) ||
            aeroRouter_ == address(0) ||
            uniswapRouter_ == address(0)
        ) {
            revert InvalidAddress();
        }

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MANAGER_ROLE, msg.sender);
        _grantRole(FEE_TO_SETTER_ROLE, msg.sender);
        _grantRole(UPGRADER_ROLE, msg.sender);

        setLiquidityAllocations(3400, 3300, 3300);

        feeTo = msg.sender;
        feeRate = 75; // 0.75%
        creatorFeeRate = 25; // 0.25%
        feeToSetter = msg.sender;
        launchFee = 0.25 ether;
        creatorRewards = 0.5 ether;
        launchFeeTo = msg.sender;

        AERO_ROUTER = aeroRouter_;
        UNI_ROUTER = uniswapRouter_;

        percentDistributedPerEpoch = 25; // 0.25%
        epochsToWithdraw = 6;

        bifknFactory = _bifknFactory;

        pause();
    }

    /**
     * @notice Creates a new burst token with the specified parameters.
     * @param tokenName The name of the token.
     * @param tokenSymbol The symbol of the token.
     * @param totalSupply_ The total supply of the token.
     * @param tradingFee The trading fee associated with the token.
     * @param metadataURI The URI pointing to the token's metadata.
     * @param curveIndex_ The index of the bonding curve to be used.
     * @return burstAddress The address of the newly created burst token.
     */
    function burstToken(
        string memory tokenName,
        string memory tokenSymbol,
        uint256 totalSupply_,
        uint256 tradingFee,
        string memory metadataURI,
        uint8 curveIndex_
    ) external whenNotPaused nonReentrant returns (address burstAddress) {
        burstAddress = _burstTokenInternal(
            tokenName,
            tokenSymbol,
            totalSupply_,
            tradingFee,
            metadataURI,
            curveIndex_
        );
    }

    /**
     * @notice Creates a new burst token with an initial buy.
     * @dev This function creates a new burst token and performs an initial buy operation.
     * It ensures that the provided funds are within the acceptable range and calculates
     * the token distribution based on the provided curve.
     *
     * @param tokenName The name of the new token.
     * @param tokenSymbol The symbol of the new token.
     * @param totalSupply_ The total supply of the new token.
     * @param tradingFee The trading fee for the new token.
     * @param metadataURI The metadata URI for the new token.
     * @param curveIndex_ The index of the curve to be used for token distribution.
     *
     * @return burstAddress The address of the newly created burst token.
     *
     * @notice Reverts if the provided funds are less than 0.01 ether or more than 10 ether.
     * @notice Reverts if there is a division by zero error during the token distribution calculation.
     *
     * Emits a {BurstSwap} event indicating the details of the swap operation.
     */
    function burstTokenWithInitialBuy(
        string memory tokenName,
        string memory tokenSymbol,
        uint256 totalSupply_,
        uint256 tradingFee,
        string memory metadataURI,
        uint8 curveIndex_
    )
        external
        payable
        whenNotPaused
        nonReentrant
        returns (address burstAddress)
    {
        if (msg.value < MIN_BUY) revert NotEnoughFunds();
        if (msg.value > MAX_INITIAL_BUY) revert TooMuchFunds();

        burstAddress = _burstTokenInternal(
            tokenName,
            tokenSymbol,
            totalSupply_,
            tradingFee,
            metadataURI,
            curveIndex_
        );

        Token storage t = tokens[burstAddress];
        uint256 _fee = (msg.value * (feeRate + creatorFeeRate)) / BASIS_POINTS;
        uint256 availableValue = msg.value - _fee;

        (
            uint256 amount0Out,
            uint256 amount1Used,
            bool launchReady
        ) = _buyTokens(t, availableValue);

        address sender = _msgSender();

        // Set the max wallet exempt for the creator
        // This is to allow the creator to receive the tokens without hitting the max wallet limit
        IBurstToken(burstAddress).setMaxWalletExempt(sender, true);
        IERC20(burstAddress).safeTransfer(sender, amount0Out);
        _transferNative(feeTo, _fee);

        emit BurstSwap(burstAddress, sender, 0, amount0Out, msg.value, 0);

        if (launchReady) {
            _transferNative(sender, availableValue - amount1Used);
            _launchToken(burstAddress);
        }
    }

    /**
     * @notice Allows users to buy tokens with AVAX.
     * @dev This function handles the purchase of tokens using AVAX, ensuring various checks and balances.
     *      It calculates the amount of tokens to be transferred based on precomputed prices and distribution curves.
     *      The function also handles fees and ensures the token is launched if the purchase completes the distribution.
     * @param token_ The address of the token being purchased.
     * @param minBin The minimum bin index to prevent slippage.
     * @custom:modifier nonReentrant Ensures the function cannot be reentered.
     * @custom:revert TokenDoesNotExist If the token does not exist.
     * @custom:revert AlreadyLaunched If the token has already been launched.
     * @custom:revert NotEnoughFunds If the sent value is less than 0.01 ether.
     * @custom:revert SlippageLimit If the current index is greater than the minimum bin index.
     * @custom:event BurstSwap Emitted when a token swap occurs.
     */
    function buy(address token_, uint8 minBin) external payable nonReentrant {
        Token storage t = tokens[token_];
        if (t.initialSupply == 0) revert TokenDoesNotExist();
        if (t.hasLaunched) revert AlreadyLaunched();
        if (msg.value < MIN_BUY) revert NotEnoughFunds();
        if (t.currentIndex > minBin) revert SlippageLimit();

        uint256 _fee = (msg.value * feeRate) / BASIS_POINTS;
        uint256 _creatorFee = (msg.value * creatorFeeRate) / BASIS_POINTS;
        uint256 availableValue = msg.value - _fee - _creatorFee;

        (
            uint256 amount0Out,
            uint256 amount1Used,
            bool launchReady
        ) = _buyTokens(t, availableValue);

        address sender = _msgSender();

        IERC20(token_).safeTransfer(sender, amount0Out);
        _transferNative(feeTo, _fee); // Transfer fee
        _transferNative(t.creator, _creatorFee); // Transfer creator fee

        emit BurstSwap(token_, sender, 0, amount0Out, msg.value, 0);

        if (launchReady) {
            _transferNative(sender, availableValue - amount1Used);
            _launchToken(token_);
        }
    }

    /**
     * @notice Sells a specified amount of token_ in exchange for AVAX.
     * @dev This function transfers the specified amount of token_ from the sender to the contract,
     *      calculates the corresponding amount of AVAX to be received based on precomputed prices,
     *      and transfers the AVAX to the sender after deducting fees.
     * @param token_ The ERC20 token to be sold.
     * @param amount0In The amount of token_ to be sold.
     * @param minBin The minimum bin index to ensure slippage control.
     * @custom:modifier nonReentrant Ensures that the function cannot be reentered.
     * @custom:revert TokenDoesNotExist If the token does not exist in the contract.
     * @custom:revert AlreadyLaunched If the token has already launched.
     * @custom:revert SlippageLimit If the current index is less than the minimum bin index.
     * @custom:revert InvalidAmount If the amount of token_ to be sold is zero.
     * @custom:event BurstSwap Emitted after a successful swap, providing details of the transaction.
     */
    function sell(
        IERC20 token_,
        uint256 amount0In,
        uint8 minBin
    ) external nonReentrant {
        Token storage t = tokens[address(token_)];
        address sender = _msgSender();
        if (t.initialSupply == 0) revert TokenDoesNotExist();
        if (t.hasLaunched) revert AlreadyLaunched();
        if (t.currentIndex < minBin) revert SlippageLimit();
        if (amount0In == 0) revert InvalidAmount();

        // Transfer original tokens from user to contract
        token_.safeTransferFrom(_msgSender(), address(this), amount0In);

        uint256[] memory arr = curves[t.curveIndex].distribution;
        uint256[] memory binStepScaleFactor = curves[t.curveIndex]
            .binStepScaleFactor; // scale factor for each bin step
        uint256 basePrice = curves[t.curveIndex].basePrice;
        uint256 amount1Out;
        uint256 amount0Used;
        uint256 i = t.currentIndex;
        while (amount0Used < amount0In) {
            if (binStepScaleFactor[i] == 0) revert DivisionByZero();
            uint256 amountPerAVAX = t.initialSupply / binStepScaleFactor[i];
            uint256 amountLeft = amount0In - amount0Used;
            uint256 amount0InBin = t.currentValue;
            uint256 amount0InBinMax = (arr[i] * t.initialSupply) / BASIS_POINTS;
            if (amount0InBin + amountLeft <= amount0InBinMax) {
                amount1Out += (amountLeft * basePrice) / amountPerAVAX;
                t.currentValue += amountLeft; // Update storage once
                break;
            } else {
                uint256 fillBin = amount0InBinMax - amount0InBin;
                amount0Used += fillBin;
                amount1Out += (fillBin * basePrice) / amountPerAVAX;
                i--;
                t.currentValue = 0; // Update storage once
            }
        }
        t.currentIndex = i;
        uint256 _fee = (amount1Out * feeRate) / BASIS_POINTS;
        uint256 _creatorFee = (amount1Out * creatorFeeRate) / BASIS_POINTS;
        _transferNative(feeTo, _fee); // Transfer fee
        _transferNative(t.creator, _creatorFee); // Transfer creator fee
        _transferNative(sender, amount1Out - _fee - _creatorFee); // Transfer remaining amount
        emit BurstSwap(address(token_), sender, amount0In, 0, 0, amount1Out);
    }

    /**
     * @notice Creates a new pricing curve at the specified index.
     * @dev Only callable by users with the MANAGER_ROLE.
     * @param index The index at which the curve will be stored.
     * @param lists An array of distribution values for each bin.
     * @param basePriceInETH The base price in whole numbers (e.g., 10000 = 1 AVAX).
     * @param incrementFactor The percentage increment for each subsequent bin (20 = 20% increase).
     * @custom:reverts CurveAlreadyInUse If a curve already exists at the specified index.
     * @custom:reverts InvalidBin If any value in the lists array is zero.
     * @custom:reverts InvalidTotalDistribution If the total distribution does not equal 10,000 basis points.
     * @custom:reverts FractionTooLow If the calculated fraction is less than 1,000 basis points.
     * @custom:reverts FractionTooHigh If the calculated fraction is greater than 9,000 basis points.
     * @custom:emits CurveCreated Emitted when a new curve is successfully created.
     */
    function createCurve(
        uint8 index,
        uint256[] memory lists,
        uint256 basePriceInETH, // 100000 = 1 ETH
        uint256 incrementFactor // 20 = 20% increase step for each bin
    ) external onlyRole(MANAGER_ROLE) {
        if (curves[index].percentOfLP > 0) revert CurveAlreadyInUse();

        uint256 totalDistribution = 0;
        // Convert basePriceInAVAX to wei
        // This is because the input parameter is 100000 = 1 ETH
        // This is to convert it to wei for calculations and more refined control
        // over the base price. This means that it can be reduced to fractions instead of whole numbers.
        // e.g. 1000 = 1 AVAX, 500 = 0.5 AVAX, 250 = 0.25 AVAX etc.
        uint256 basePrice = (basePriceInETH * 1 ether) / 100000;
        uint256 cumulativeValue = 0;

        uint256 length = lists.length;
        uint256[] memory prices = new uint256[](length);
        // Calculate cumulative value and store precomputed prices
        for (uint256 i = 0; i < length; i++) {
            if (lists[i] == 0) revert InvalidBin();
            totalDistribution += lists[i];
            uint256 price = (basePrice * (100 + (i * incrementFactor))) / 100;
            prices[i] = (100 + (incrementFactor * i));
            cumulativeValue += lists[i] * price;
        }

        // Ensure the total distribution equals 10,000 (in basis points)
        if (totalDistribution != BASIS_POINTS)
            revert InvalidTotalDistribution();

        // Calculate the price for the last non-zero bin
        uint256 lastNonZeroPrice = (basePrice *
            (((length - 1) * incrementFactor) + 100)) / 100;

        // Calculate the required market cap based on the last non-zero bin value and total tokens
        uint256 requiredMarketCap = totalDistribution * lastNonZeroPrice;
        uint256 fraction = (BASIS_POINTS * requiredMarketCap) /
            (requiredMarketCap + cumulativeValue);
        if (fraction < 1000) revert FractionTooLow();
        if (fraction > 9000) revert FractionTooHigh();
        curves[index] = Curve(
            lists,
            prices,
            fraction,
            cumulativeValue / 100,
            basePrice
        );
        emit CurveCreated(index);
    }

    /**
     * @notice Retrieves the curve data for a given index.
     * @param index The index of the curve to retrieve.
     * @return distribution An array representing the distribution of the curve.
     * @return binStepScaleFactor An array representing the bin step scale factor of the curve.
     * @return percentOfLP The percentage of LP (Liquidity Provider) tokens.
     * @return avaxAtLaunch The amount of AVAX at the launch of the curve.
     * @return basePrice The base price of the curve.
     */
    function getCurve(
        uint8 index
    )
        public
        view
        returns (
            uint256[] memory distribution,
            uint256[] memory binStepScaleFactor,
            uint256 percentOfLP,
            uint256 avaxAtLaunch,
            uint256 basePrice
        )
    {
        Curve storage curve = curves[index];
        return (
            curve.distribution,
            curve.binStepScaleFactor,
            curve.percentOfLP,
            curve.avaxAtLaunch,
            curve.basePrice
        );
    }

    /**
     * @notice View function to get details of each bin for a specific token.
     * @dev This function returns the number of tokens and corresponding AVAX value in each bin.
     * @param token_ The address of the token for which to get bin details.
     * @return binTokens An array representing each bin's remaining token count.
     * @return binAVAX An array representing each bin's accumulated AVAX value.
     */
    function getBinDetails(
        address token_
    )
        external
        view
        returns (uint256[] memory binTokens, uint256[] memory binAVAX)
    {
        Token storage t = tokens[token_];
        Curve storage c = curves[t.curveIndex];

        uint256 length = c.distribution.length;
        binTokens = new uint256[](length);
        binAVAX = new uint256[](length);

        for (uint256 i = 0; i < length; i++) {
            // This is the scaled base price in AVAX according to the bin index and scale factor
            // It represents the price of the bin in AVAX that will be multiplied by the distribution
            // to get the full bin AVAX value
            uint256 scaledBasePriceInAvax = (c.basePrice *
                c.binStepScaleFactor[i]) / 100;
            uint256 fullBinAVAX = (c.distribution[i] * scaledBasePriceInAvax) /
                100;
            uint256 fullBinTokens = (c.distribution[i] * t.initialSupply) /
                BASIS_POINTS;

            if (i < t.currentIndex) {
                // If the bin is fully purchased, tokens are 0 and AVAX is full
                binTokens[i] = 0;
                binAVAX[i] = fullBinAVAX;
            } else if (i == t.currentIndex) {
                // For the current bin, calculate remaining tokens and accumulated AVAX
                binTokens[i] = t.currentValue;
                if (binTokens[i] > 0) {
                    uint256 tokensSold = fullBinTokens - t.currentValue;
                    uint256 avaxPerToken = (fullBinAVAX * 1 ether) /
                        fullBinTokens;

                    binAVAX[i] =
                        (tokensSold * avaxPerToken + 1 ether - 1) /
                        1 ether;
                } else {
                    binAVAX[i] = 0;
                }
            } else {
                // For future bins, tokens are full, AVAX is 0
                binTokens[i] = fullBinTokens;
                binAVAX[i] = 0;
            }
        }
    }

    /**
     * @notice Returns the total number of tokens.
     * @dev This function provides the length of the allTokens array.
     * @return The length of the allTokens array.
     */
    function allTokensLength() external view returns (uint) {
        return allTokens.length;
    }

    /**
     * @dev Returns an array of all BIFKN314 Tokens.
     * @return An array of addresses representing all BIFKN314 Tokens.
     */
    function getAllTokens() public view returns (address[] memory) {
        return allTokens;
    }

    /**
     * @dev Sets the address to which fees will be sent.
     * Can only be called by the feeToSetter.
     * @param feeTo_ The address to set as the feeTo address.
     */
    function setFeeTo(address feeTo_) external onlyRole(FEE_TO_SETTER_ROLE) {
        if (feeTo_ == address(0)) revert InvalidAddress();
        feeTo = feeTo_;
    }

    /**
     * @dev Sets the address to which launch fees will be sent.
     * Can only be called by the feeToSetter.
     * @param launchFeeTo_ The address to set as the launchFeeTo address.
     */
    function setLaunchFeeTo(
        address launchFeeTo_
    ) external onlyRole(FEE_TO_SETTER_ROLE) {
        if (launchFeeTo_ == address(0)) revert InvalidAddress();
        launchFeeTo = launchFeeTo_;
    }

    /**
     * @dev Sets the address of the fee setter.
     * Can only be called by the current fee setter.
     * @param feeToSetter_ The address of the new fee setter.
     */
    function setFeeToSetter(
        address feeToSetter_
    ) external onlyRole(FEE_TO_SETTER_ROLE) {
        if (feeToSetter_ == address(0)) revert InvalidAddress();
        feeToSetter = feeToSetter_;
    }

    /**
     * @dev Sets the fee rate for the contract. The fee rate is used to calculate the fee for each transaction.
     * @param feeRate_ The new fee rate to be set.
     * Requirements:
     * - `feeRate_` must be less than or equal to 200. Which is 2.0%.
     * Modifiers:
     * - `onlyFeeToSetter`: Only the fee to setter can call this function.
     */
    function setFeeRate(
        uint256 feeRate_
    ) external onlyRole(FEE_TO_SETTER_ROLE) {
        if (feeRate_ > 200) revert InvalidFeeRate();

        feeRate = feeRate_;
    }

    /**
     * @dev Sets the fee rate for the token creators. The fee rate is used to calculate the fee for each transaction.
     * @param creatorFeeRate_ The new fee rate to be set.
     * Requirements:
     * - `creatorFeeRate_` must be less than or equal to 100. Which is 1.0%.
     * Modifiers:
     * - `onlyFeeToSetter`: Only the fee to setter can call this function.
     */
    function setCreatorFeeRate(
        uint256 creatorFeeRate_
    ) external onlyRole(FEE_TO_SETTER_ROLE) {
        if (creatorFeeRate_ > 100) revert InvalidFeeRate();

        creatorFeeRate = creatorFeeRate_;
    }

    /**
     * @notice Sets the number of epochs required to withdraw.
     * @dev Only callable by users with the MANAGER_ROLE.
     * @param epochsToWithdraw_ The number of epochs required to withdraw.
     */
    function setEpochsToWithdraw(
        uint256 epochsToWithdraw_
    ) external onlyRole(MANAGER_ROLE) {
        epochsToWithdraw = epochsToWithdraw_;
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
     * @notice Sets the creator rewards.
     * @dev Only callable by users with the MANAGER_ROLE.
     * @param creatorRewards_ The new value for creator rewards.
     * @custom:reverts CreatorRewardsTooHigh If the creator rewards exceed the maximum allowed value.
     */
    function setCreatorRewards(
        uint256 creatorRewards_
    ) external onlyRole(MANAGER_ROLE) {
        if (creatorRewards_ > MAX_CREATOR_REWARDS)
            revert CreatorRewardsTooHigh();
        creatorRewards = creatorRewards_;
    }

    /**
     * @notice Sets the launch fee for the contract.
     * @dev This function can only be called by an account with the MANAGER_ROLE.
     *      If the provided launch fee exceeds 10 ether, the transaction will revert with LaunchFeeTooHigh error.
     * @param launchFee_ The new launch fee to be set.
     */
    function setLaunchFee(uint256 launchFee_) external onlyRole(MANAGER_ROLE) {
        if (launchFee_ > MAX_LAUNCH_FEE) revert LaunchFeeTooHigh();
        launchFee = launchFee_;
    }

    /**
     * @notice Sets the allocations for Uni, Aero, and Burst.
     * @dev The sum of uniAllocation_, aeroAllocation_ and burstAllocation_ must equal BASIS_POINTS.
     * @param burstAllocation_ The allocation for Burst. Can not be 0
     * @param aeroAllocation_ The allocation for Aerodrome.
     * @param uniAllocation_ The allocation for Uniswap.
     * @custom:modifier onlyRole(MANAGER_ROLE) Ensures that only an account with the MANAGER_ROLE can call this function.
     * @custom:error InvalidAllocations Thrown if the sum of the provided allocations does not equal BASIS_POINTS.
     */
    function setLiquidityAllocations(
        uint256 burstAllocation_,
        uint256 aeroAllocation_,
        uint256 uniAllocation_
    ) public onlyRole(MANAGER_ROLE) {
        if (burstAllocation_ == 0) revert InvalidAllocations();
        if (
            burstAllocation_ + aeroAllocation_ + uniAllocation_ != BASIS_POINTS
        ) {
            revert InvalidAllocations();
        }
        burstAllocation = burstAllocation_;
        aeroAllocation = aeroAllocation_;
        uniAllocation = uniAllocation_;
    }

    /**
     * @notice Launches a new token by setting up liquidity pools and distributing rewards.
     * @dev This function is called internally to handle the token launch process.
     * It performs the following steps:
     * 1. Checks if the token has already been launched.
     * 2. Retrieves the creator's address for the token.
     * 3. Creates a BurstDistributor contract for the token.
     * 4. Calculates the initial balance of the token and the amount of AVAX required for the launch.
     * 5. Verifies allocation percentages to ensure they are correct.
     * 6. Adds liquidity to Uni, Aero, and Burst pools.
     * 7. Creates a BIFKNChefV2 pool for the Burst liquidity token.
     * 8. Sets reward tokens in the BurstDistributor contract.
     * 9. Completes the curve and transfers ownership to the creator.
     * 10. Marks the token as launched and stores the distributor address.
     * 11. Transfers the creator rewards and launch fee.
     * 12. Emits the CurveCompleted event.
     * @param token_ The address of the token to be launched.
     * @custom:reverts AlreadyLaunched If the token has already been launched.
     */
    function _launchToken(address token_) internal {
        if (tokens[token_].hasLaunched) revert AlreadyLaunched();

        address creator = tokens[token_].creator;

        BurstDistributor dist = _createBurstDistributor(token_);
        address distributor = address(dist);
        uint256 initialBalance = IERC20(token_).balanceOf(address(this));
        uint256 avaxToLaunch = _calculateAvaxToLaunch(token_);

        // Verify allocation percentages
        _verifyAllocations();

        address aeroPair = _handleLiquidity(
            token_,
            initialBalance,
            avaxToLaunch,
            DEAD_ADDRESS,
            aeroAllocation,
            AERO_ROUTER
        );

        address uniPair = _handleLiquidity(
            token_,
            initialBalance,
            avaxToLaunch,
            DEAD_ADDRESS,
            uniAllocation,
            UNI_ROUTER
        );

        uint256 amountBurstLP = _handleLiquidityForBurst(
            token_,
            initialBalance,
            avaxToLaunch,
            distributor
        );

        address burstLP = IBurstToken(token_).liquidityToken();

        dist.setRewardTokens(burstLP, amountBurstLP);

        // Complete the curve and transfer ownership
        IBurstToken(token_).completeTheCurve();
        IBurstToken(token_).setMaxWalletExempt(distributor, true);
        IBurstToken(token_).setFeeCollector(creator);
        IBurstToken(token_).setTradingEnabled();
        IBurstToken(token_).transferOwnership(creator);

        tokens[token_].hasLaunched = true;
        tokenToNursery[token_] = distributor;
        // Transfer the creator rewards and launch fee
        _transferNative(creator, creatorRewards);
        _transferNative(launchFeeTo, launchFee);
        emit CurveCompleted(token_, distributor, aeroPair, uniPair);
    }

    /**
     * @dev Internal function to create a new BurstDistributor contract.
     * @param token_ The address of the token to be distributed by the BurstDistributor.
     * @return A new instance of the BurstDistributor contract.
     */
    function _createBurstDistributor(
        address token_
    ) internal returns (BurstDistributor) {
        return new BurstDistributor(token_, percentDistributedPerEpoch);
    }

    /**
     * @dev Calculates the amount of AVAX required to launch a token.
     * @param token_ The address of the token for which the AVAX amount is being calculated.
     * @return The amount of AVAX required to launch the token, after subtracting creator rewards and launch fee.
     */
    function _calculateAvaxToLaunch(
        address token_
    ) internal view returns (uint256) {
        uint256 avaxAtLaunch = curves[tokens[token_].curveIndex].avaxAtLaunch;
        if (avaxAtLaunch < creatorRewards + launchFee)
            revert LaunchFeeTooHigh();

        return avaxAtLaunch - creatorRewards - launchFee;
    }

    /**
     * @dev Verifies that the sum of all allocations
     * equals the predefined BASIS_POINTS. If the sum does not match, it reverts with
     * an InvalidAllocations error.
     *
     * This function is intended to be used internally and provides a safeguard to ensure
     * that the allocations are correctly set.
     */
    function _verifyAllocations() internal view {
        if (aeroAllocation + uniAllocation + burstAllocation != BASIS_POINTS) {
            revert InvalidAllocations();
        }
    }

    /**
     * @notice Handles adding liquidity.
     * @dev This function calculates the amount of AVAX and tokens to be added to the pool and calls the internal function to add liquidity.
     * @param token_ The address of the token to be added to the liquidity pool.
     * @param initialBalance The initial balance of the token.
     * @param avaxToLaunch The total amount of AVAX allocated for the launch.
     * @param toAddress The address to receive the liquidity tokens.
     * @return pair The address of the liquidity pool pair.
     */
    function _handleLiquidity(
        address token_,
        uint256 initialBalance,
        uint256 avaxToLaunch,
        address toAddress,
        uint256 allocation_,
        address router_
    ) internal returns (address pair) {
        if (allocation_ == 0) return address(0);

        uint256 avaxForLaunch = (avaxToLaunch * allocation_) / BASIS_POINTS;
        uint256 tokenForLaunch = (initialBalance * allocation_) / BASIS_POINTS;

        if (router_ == AERO_ROUTER) {
            return
                _addLiquidityToAerodrome(
                    token_,
                    tokenForLaunch,
                    avaxForLaunch,
                    toAddress
                );
        } else if (router_ == UNI_ROUTER) {
            return
                _addLiquidityToUni(
                    token_,
                    tokenForLaunch,
                    avaxForLaunch,
                    toAddress
                );
        }
    }

    /**
     * @dev Handles the liquidity for a burst event by calculating the amount of AVAX and tokens to be allocated
     *      for the burst and then adding the liquidity.
     * @param token_ The address of the token for which liquidity is being handled.
     * @param initialBalance The initial balance of the token.
     * @param avaxToLaunch The amount of AVAX to be used for the launch.
     * @param toAddress The address to receive the liquidity tokens.
     */
    function _handleLiquidityForBurst(
        address token_,
        uint256 initialBalance,
        uint256 avaxToLaunch,
        address toAddress
    ) internal returns (uint256 amountBurstLP) {
        uint256 avaxForBurst = (avaxToLaunch * burstAllocation) / BASIS_POINTS;
        uint256 tokenForBurst = (initialBalance * burstAllocation) /
            BASIS_POINTS;
        amountBurstLP = _addLiquidityToBurst(
            token_,
            tokenForBurst,
            avaxForBurst,
            toAddress
        );
    }

    /**
     * @dev Internal function to add liquidity to a Burst token.
     * @param token The address of the Burst token.
     * @param amountToken The amount of Burst tokens to add as liquidity.
     * @param amountAVAX The amount of AVAX to add as liquidity.
     * @param toAddress The address to receive the liquidity tokens.
     */
    function _addLiquidityToBurst(
        address token,
        uint256 amountToken,
        uint256 amountAVAX,
        address toAddress
    ) internal returns (uint256 amountBurstLP) {
        amountBurstLP = IBurstToken(token).addLiquidity{value: amountAVAX}(
            amountToken,
            toAddress,
            block.timestamp + 1 minutes // 1 minute from now
        );
    }

    /**
     * @dev Internal function to add liquidity to the Uniswap liquidity pool.
     *
     * This function interacts with the Uniswap Router to add liquidity for a given token and AVAX.
     * If the liquidity pair does not exist, it creates a new pair.
     *
     * @param token The address of the token to add liquidity for.
     * @param amountToken The amount of the token to add as liquidity.
     * @param amountAVAX The amount of AVAX to add as liquidity.
     * @param toAddress The address to receive the liquidity tokens.
     *
     * @return basePair The address of the liquidity pair.
     */
    function _addLiquidityToUni(
        address token,
        uint256 amountToken,
        uint256 amountAVAX,
        address toAddress
    ) internal returns (address basePair) {
        IRouterBase baseRouter = IRouterBase(UNI_ROUTER);
        address baseFactory = baseRouter.factory();
        address weth = baseRouter.WETH();
        basePair = IFactoryBase(baseFactory).getPair(token, weth);
        if (basePair == address(0)) {
            basePair = IFactoryBase(baseFactory).createPair(token, weth);
        }

        IBurstToken(token).setMaxWalletExempt(basePair, true);

        baseRouter.addLiquidityETH{value: amountAVAX}(
            token,
            amountToken,
            0, // slippage is unavoidable
            0, // slippage is unavoidable
            toAddress,
            block.timestamp + 1 minutes // 1 minute from now
        );
    }

    /**
     * @dev Internal function to add liquidity to the Aerodrome liquidity pool.
     *
     * This function interacts with the Aerodrome Router to add liquidity for a given token and AVAX.
     * If the liquidity pair does not exist, it creates a new pair.
     *
     * @param token The address of the token to add liquidity for.
     * @param amountToken The amount of the token to add as liquidity.
     * @param amountAVAX The amount of AVAX to add as liquidity.
     * @param toAddress The address to receive the liquidity tokens.
     *
     * @return aeroPool The address of the liquidity pair.
     */
    function _addLiquidityToAerodrome(
        address token,
        uint256 amountToken,
        uint256 amountAVAX,
        address toAddress
    ) internal returns (address aeroPool) {
        IRouterBaseAero AeroRouter = IRouterBaseAero(AERO_ROUTER);
        address defaultFactory = AeroRouter.defaultFactory();

        AeroRouter.addLiquidityETH{value: amountAVAX}(
            token,
            false, // stable
            amountToken,
            0, // slippage is unavoidable
            0, // slippage is unavoidable
            toAddress,
            block.timestamp + 1 minutes // 1 minute from now
        );

        aeroPool = AeroRouter.poolFor(
            token,
            AeroRouter.weth(),
            false,
            defaultFactory
        );

        IBurstToken(token).setMaxWalletExempt(aeroPool, true);
    }

    /**
     * @dev Internal function to create a new Burst token.
     * @param tokenName The name of the token.
     * @param tokenSymbol The symbol of the token.
     * @param totalSupply_ The total supply of the token.
     * @param tradingFee The trading fee for the token.
     * @param metadataURI The metadata URI for the token.
     * @param curveIndex_ The index of the curve to be used for the token.
     * @return burstAddress The address of the newly created Burst token.
     *
     * Requirements:
     * - The curve index must exist (percent >= 5000).
     * - The total supply must be at least 1 ether.
     *
     * Emits a {TokenCreated} event.
     */
    function _burstTokenInternal(
        string memory tokenName,
        string memory tokenSymbol,
        uint256 totalSupply_,
        uint256 tradingFee,
        string memory metadataURI,
        uint8 curveIndex_
    ) internal returns (address burstAddress) {
        (uint256[] memory distribution, , uint256 percent, , ) = getCurve(
            curveIndex_
        );
        if (percent < 5000) revert CurveDoesNotExist();
        if (totalSupply_ < 1 ether) revert TotalSupplyTooLow(totalSupply_);

        address sender = _msgSender();

        // Deploy the new Burst token
        (burstAddress, ) = bifknFactory.deployBurst(
            tokenName,
            tokenSymbol,
            totalSupply_,
            address(this), // set the burst factory as the owner
            tradingFee,
            0, // set max wallet to 0
            metadataURI,
            0 // default salt to 0  (no salt)
        );

        IBurstToken(burstAddress).initializeBurstToken(address(this));
        IBurstToken(burstAddress).setMaxWalletExempt(address(this), true);

        allTokens.push(burstAddress);
        uint256 supply = uint256((totalSupply_ * percent) / BASIS_POINTS);
        tokens[burstAddress].initialSupply = supply;
        tokens[burstAddress].currentValue =
            (supply * distribution[0]) /
            BASIS_POINTS;
        tokens[burstAddress].curveIndex = curveIndex_;
        tokens[burstAddress].creator = sender;
        tokens[burstAddress].launchTime = block.timestamp;

        IERC20(burstAddress).approve(AERO_ROUTER, type(uint256).max);
        IERC20(burstAddress).approve(UNI_ROUTER, type(uint256).max);

        emit TokenCreated(burstAddress, sender, false, curveIndex_);
    }

    /**
     * @dev Internal function to handle the purchase of tokens based on a bonding curve.
     * @param t The token storage object containing details about the token.
     * @param value The amount of value (e.g., AVAX) used to buy tokens.
     * @return amount0Out The amount of tokens purchased.
     * @return amount1Used The amount of value used in the purchase.
     * @return launchReady A boolean indicating if the token launch is ready.
     *
     * This function calculates the amount of tokens that can be purchased with the given value
     * based on the bonding curve parameters. It iterates through the curve's distribution and
     * bin step scale factors to determine the amount of tokens that can be bought at each step.
     * The function updates the token's current value and index as tokens are purchased.
     * If the purchase exhausts the available tokens in the current bin, it moves to the next bin.
     * The function returns the total amount of tokens purchased, the total value used, and a
     * boolean indicating if the token launch is ready (i.e., if the end of the curve is reached).
     */
    function _buyTokens(
        Token storage t,
        uint256 value
    )
        private
        returns (uint256 amount0Out, uint256 amount1Used, bool launchReady)
    {
        uint256[] memory arr = curves[t.curveIndex].distribution;
        uint256[] memory binStepScaleFactor = curves[t.curveIndex]
            .binStepScaleFactor;
        uint256 basePrice = curves[t.curveIndex].basePrice;
        uint256 i = t.currentIndex;

        while (amount1Used < value) {
            if (binStepScaleFactor[i] == 0) revert DivisionByZero();
            uint256 amountPerAVAX = t.initialSupply / binStepScaleFactor[i];
            uint256 valueLeft = value - amount1Used;
            uint256 amount0InBin = t.currentValue;

            if (amount0InBin > (valueLeft * amountPerAVAX) / basePrice) {
                uint256 usedValue = valueLeft;
                uint256 outputAmount = (amountPerAVAX * valueLeft) / basePrice;

                amount1Used += usedValue;
                amount0Out += outputAmount;
                t.currentValue = amount0InBin - outputAmount;
                break;
            } else {
                uint256 usedValue = (amount0InBin * basePrice) / amountPerAVAX;

                amount1Used += usedValue;
                amount0Out += amount0InBin;
                i++;
                if (i < arr.length) {
                    t.currentValue = (arr[i] * t.initialSupply) / BASIS_POINTS;
                } else {
                    break;
                }
            }
        }

        t.currentIndex = i;
        launchReady = (i >= arr.length);
        return (amount0Out, amount1Used, launchReady);
    }

    /**
     * @dev Internal function to transfer native currency to a specified address.
     * @param to The address to transfer the native currency to.
     * @param amount The amount of native currency to transfer.
     * @notice If the transfer fails, the transaction will revert.
     */
    function _transferNative(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (to == address(0)) revert InvalidAddress();

        if (amount > address(this).balance) {
            amount = address(this).balance;
        }
        (bool success, ) = payable(to).call{value: amount}("");
        if (!success) revert FailedToSendNativeCurrency();
    }

    /**
     * @dev Required by UUPSUpgradeable to authorize upgrades.
     */
    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyRole(UPGRADER_ROLE) {}
}
