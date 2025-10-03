// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

interface IYakMilkToken {
    function getRate() external view returns (uint256); // Returns rggAVAX to ggAVAX rate with 18 decimals
}

interface IERC4626 {
    function convertToAssets(uint256 shares) external view returns (uint256); // ggAVAX to AVAX rate
}

/**
 * @title rggAvaxOracle
 * @notice Oracle contract that provides rggAVAX/USD price feed
 * @dev Calculates: rggAVAX/USD = (ggAVAX/AVAX rate from ERC4626) × (rggAVAX/ggAVAX rate) × (AVAX/USD from Chainlink)
 * @dev Implements Chainlink AggregatorV3Interface for compatibility with existing integrations
 */
contract rggAvaxOracle is AggregatorV3Interface, Ownable {
    // ============ Custom Errors ============

    /// @notice Thrown when the underlying oracle address is zero
    error InvalidOracleAddress();
    /// @notice Thrown when the rggAVAX token address is zero
    error InvalidTokenAddress();
    /// @notice Thrown when the ggAVAX vault address is zero
    error InvalidVaultAddress();
    /// @notice Thrown when the underlying price is invalid (<= 0)
    error InvalidUnderlyingPrice();
    /// @notice Thrown when the owner address is zero
    error InvalidOwnerAddress();
    /// @notice Thrown when price calculation would cause overflow
    error PriceCalculationOverflow();
    /// @notice Thrown when the token rate is zero
    error ZeroRate();
    /// @notice Thrown when the calculated price is zero
    error ZeroPrice();
    /// @notice Thrown when the underlying data is stale
    error StaleData();
    /// @notice Thrown when attempting to set an invalid max staleness value
    error InvalidMaxStaleness();

    // ============ Constants ============

    uint8 public constant DECIMALS = 8; // Standard Chainlink precision
    uint256 public constant RATE_DECIMALS = 1e18; // Rate decimals

    // ============ State Variables ============

    AggregatorV3Interface public immutable underlyingOracle; // Chainlink AVAX/USD feed
    IYakMilkToken public immutable yakMilkToken; // rggAVAX token contract
    IERC4626 public immutable ggAvaxVault; // ggAVAX vault contract
    string private _description; // Price feed description
    /// @notice Maximum allowed staleness for underlying data (configurable, default 24 hours)
    uint256 public maxStaleness;

    // ============ Constructor ============

    /**
     * @notice Constructs the oracle with required addresses and description
     * @param _underlyingOracle Address of the Chainlink AVAX/USD feed
     * @param _yakMilkToken Address of the rggAVAX token contract
     * @param _ggAvaxVault Address of the ggAVAX vault contract
     * @param _desc Description of the price feed
     * @param _owner Initial owner address
     */
    constructor(
        address _underlyingOracle,
        address _yakMilkToken,
        address _ggAvaxVault,
        string memory _desc,
        address _owner
    ) Ownable(_owner) {
        if (_underlyingOracle == address(0)) revert InvalidOracleAddress();
        if (_yakMilkToken == address(0)) revert InvalidTokenAddress();
        if (_ggAvaxVault == address(0)) revert InvalidVaultAddress();
        if (_owner == address(0)) revert InvalidOwnerAddress();

        underlyingOracle = AggregatorV3Interface(_underlyingOracle);
        yakMilkToken = IYakMilkToken(_yakMilkToken);
        ggAvaxVault = IERC4626(_ggAvaxVault);
        _description = _desc;
        maxStaleness = 24 hours; // Initial value based on feed heartbeat
    }

    // ============ External Functions ============

    /**
     * @notice Returns the latest round data, compatible with Chainlink's AggregatorV3Interface
     * @dev Computes rggAVAX/USD as: (ggAVAX/AVAX rate) × (rggAVAX/ggAVAX rate) × (AVAX/USD price)
     * @return roundId Round ID from underlying oracle
     * @return answer Calculated rggAVAX/USD price with 8 decimals
     * @return startedAt Timestamp when round started (from underlying)
     * @return updatedAt Timestamp when round was last updated (from underlying)
     * @return answeredInRound Round ID in which answer was computed (from underlying)
     */
    function latestRoundData()
        external
        view
        override
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        // Fetch underlying AVAX/USD data
        (
            uint80 _roundId,
            int256 _avaxPrice,
            uint256 _startedAt,
            uint256 _updatedAt,
            uint80 _answeredInRound
        ) = underlyingOracle.latestRoundData();

        // Validate underlying data
        if (_avaxPrice <= 0) revert InvalidUnderlyingPrice();
        if (block.timestamp > _updatedAt + maxStaleness) revert StaleData();

        // Get ggAVAX to AVAX rate from ERC4626 vault
        uint256 ggAvaxRate = _getGgAvaxRate();
        if (ggAvaxRate == 0) revert ZeroRate();

        // Get rggAVAX to ggAVAX rate
        uint256 rggAvaxRate = yakMilkToken.getRate();
        if (rggAvaxRate == 0) revert ZeroRate();

        // Calculate rggAVAX/USD price with overflow protection
        uint256 avaxPriceUint = uint256(_avaxPrice);

        // First multiply AVAX price by ggAVAX rate
        if (avaxPriceUint > type(uint256).max / ggAvaxRate) {
            revert PriceCalculationOverflow();
        }
        uint256 ggAvaxUsdPrice = (avaxPriceUint * ggAvaxRate) / RATE_DECIMALS;

        // Then multiply by rggAVAX rate
        if (ggAvaxUsdPrice > type(uint256).max / rggAvaxRate) {
            revert PriceCalculationOverflow();
        }
        uint256 price = (ggAvaxUsdPrice * rggAvaxRate) / RATE_DECIMALS;

        if (price == 0) revert ZeroPrice();

        return (
            _roundId,
            int256(price),
            _startedAt,
            _updatedAt,
            _answeredInRound
        );
    }

    /**
     * @notice Returns the latest price for simpler queries
     * @return Latest rggAVAX/USD price with 8 decimals
     */
    function latestAnswer() external view returns (int256) {
        (, int256 answer, , , ) = this.latestRoundData();
        return answer;
    }

    /**
     * @notice Returns the latest timestamp
     * @return Latest update timestamp from underlying oracle
     */
    function latestTimestamp() external view returns (uint256) {
        (, , , uint256 updatedAt, ) = this.latestRoundData();
        return updatedAt;
    }

    /**
     * @notice Returns the number of decimals in the price feed
     * @return Number of decimals (8)
     */
    function decimals() external pure override returns (uint8) {
        return DECIMALS;
    }

    /**
     * @notice Returns description of the price feed
     * @return Description string
     */
    function description() external view override returns (string memory) {
        return _description;
    }

    /**
     * @notice Returns version of the oracle
     * @return Version number
     */
    function version() external pure override returns (uint256) {
        return 1;
    }

    /**
     * @notice Returns historical round data
     * @dev Delegates to underlying oracle for historical data
     * @param _roundId Round ID to query
     * @return roundId Round ID
     * @return answer Price answer
     * @return startedAt Timestamp when round started
     * @return updatedAt Timestamp when round was updated
     * @return answeredInRound Round ID in which answer was computed
     */
    function getRoundData(
        uint80 _roundId
    )
        external
        view
        override
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        return underlyingOracle.getRoundData(_roundId);
    }

    /**
     * @notice Returns current rggAVAX to ggAVAX exchange rate
     * @return Current exchange rate with 18 decimals
     */
    function getCurrentRate() external view returns (uint256) {
        return yakMilkToken.getRate();
    }

    /**
     * @notice Returns current ggAVAX to AVAX exchange rate
     * @return Current exchange rate with 18 decimals
     */
    function getGgAvaxRate() external view returns (uint256) {
        return _getGgAvaxRate();
    }

    /**
     * @notice Returns the underlying oracle address
     * @return Address of the underlying Chainlink oracle
     */
    function getUnderlyingOracle() external view returns (address) {
        return address(underlyingOracle);
    }

    /**
     * @notice Returns the Yak Milk token contract address
     * @return Address of the Yak Milk token contract
     */
    function getYakMilkToken() external view returns (address) {
        return address(yakMilkToken);
    }

    /**
     * @notice Returns the ggAVAX vault contract address
     * @return Address of the ggAVAX vault contract
     */
    function getGgAvaxVault() external view returns (address) {
        return address(ggAvaxVault);
    }

    // ============ Owner Functions ============

    /**
     * @notice Updates the maximum allowed staleness for underlying data
     * @dev Only callable by owner; bounds prevent invalid settings (min 1 hour, max 7 days)
     * @param _newStaleness New max staleness value in seconds
     */
    function setMaxStaleness(uint256 _newStaleness) external onlyOwner {
        if (_newStaleness < 1 hours || _newStaleness > 7 days)
            revert InvalidMaxStaleness();
        maxStaleness = _newStaleness;
    }

    // ============ Internal Functions ============

    /**
     * @notice Gets the ggAVAX to AVAX exchange rate from the ERC4626 vault
     * @return Exchange rate with 18 decimals
     */
    function _getGgAvaxRate() internal view returns (uint256) {
        // ERC4626 convertToAssets(1e18) gives us the rate directly
        // 1e18 shares = X assets, so rate = X (already in 18 decimals)
        return ggAvaxVault.convertToAssets(1e18);
    }
}
