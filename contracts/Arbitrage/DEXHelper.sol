// SPDX-License-Identifier: Unlicensed
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract DEXHelper is AccessControl {
    using SafeERC20 for IERC20;

    bytes32 public constant ARBITRAGE_ROLE = keccak256("ARBITRAGE_ROLE");
    bytes32 public constant REVENUE_COLLECTOR_ROLE =
        keccak256("REVENUE_COLLECTOR_ROLE");

    struct Call {
        address target;
        bytes callData;
        uint256 nativeAmount;
        bool buy; // This flag indicates if the call is a 'buy' and needs to receive `msg.value`
    }

    address public constant INITIAL_ARBITRAGEUR =
        0x305e00C6C4e7FfDe0c72ce7A95A22eb025f1feBE;

    event MulticallFailedEvent(
        uint256 index,
        address target,
        bytes callData,
        uint256 nativeAmount,
        bool buy,
        bytes returnData
    );

    error MulticallFailed();
    error FailedToSendNativeCurrency(address recipient, uint256 amount);
    error InvalidAddress(address recipient);
    error InsufficientNativeFunds(uint256 balance, uint256 totalAmount);

    constructor() {
        _grantRole(REVENUE_COLLECTOR_ROLE, msg.sender);
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ARBITRAGE_ROLE, msg.sender);
        _grantRole(ARBITRAGE_ROLE, INITIAL_ARBITRAGEUR);
    }

    function multicall1(
        Call[] calldata calls
    )
        external
        payable
        onlyRole(ARBITRAGE_ROLE)
        returns (bytes[] memory results)
    {
        results = multicall(calls);
    }

    function multicall2(
        Call[] calldata calls
    )
        external
        payable
        onlyRole(ARBITRAGE_ROLE)
        returns (bytes[] memory results)
    {
        results = multicall(calls);
    }

    function multicall3(
        Call[] calldata calls
    )
        external
        payable
        onlyRole(ARBITRAGE_ROLE)
        returns (bytes[] memory results)
    {
        results = multicall(calls);
    }

    function multicall4(
        Call[] calldata calls
    )
        external
        payable
        onlyRole(ARBITRAGE_ROLE)
        returns (bytes[] memory results)
    {
        results = multicall(calls);
    }

    function multicall5(
        Call[] calldata calls
    )
        external
        payable
        onlyRole(ARBITRAGE_ROLE)
        returns (bytes[] memory results)
    {
        results = multicall(calls);
    }

    function multicall(
        Call[] calldata calls
    ) public payable onlyRole(ARBITRAGE_ROLE) returns (bytes[] memory results) {
        results = new bytes[](calls.length);

        for (uint i = 0; i < calls.length; i++) {
            (bool success, bytes memory result) = calls[i].target.call{
                value: calls[i].nativeAmount
            }(calls[i].callData);

            if (!success) {
                emit MulticallFailedEvent(
                    i,
                    calls[i].target,
                    calls[i].callData,
                    calls[i].nativeAmount,
                    calls[i].buy,
                    result
                );
                revert MulticallFailed();
            }
            results[i] = result;
        }
    }

    function withdrawNative(
        address recipient,
        uint256 amount
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        if (amount == 0) return;
        if (recipient == address(0)) revert InvalidAddress(recipient);

        uint256 balance = address(this).balance;
        if (amount > balance) {
            amount = balance;
        }

        (bool success, ) = payable(recipient).call{value: amount}("");
        if (!success) revert FailedToSendNativeCurrency(recipient, amount);
    }

    function withdrawAllNative(
        address recipient
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 balance = address(this).balance;

        if (balance == 0) return;

        if (recipient == address(0)) revert InvalidAddress(recipient);

        (bool success, ) = payable(recipient).call{value: balance}("");
        if (!success) revert FailedToSendNativeCurrency(recipient, balance);
    }

    function withdrawTokens(
        IERC20 token,
        address recipient,
        uint256 amount
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        if (amount == 0) return;
        if (recipient == address(0)) revert InvalidAddress(recipient);

        uint256 balance = IERC20(token).balanceOf(address(this));
        if (amount > balance) {
            amount = balance;
        }

        IERC20(token).safeTransfer(recipient, amount); // Transfer tokens back to the caller
    }

    function withdrawAllTokens(
        IERC20 token,
        address recipient
    ) external onlyRole(REVENUE_COLLECTOR_ROLE) {
        uint256 balance = IERC20(token).balanceOf(address(this));

        if (balance == 0) return;

        if (recipient == address(0)) revert InvalidAddress(recipient);

        IERC20(token).safeTransfer(recipient, balance); // Transfer tokens back to the caller
    }

    receive() external payable {}

    fallback() external payable {}
}
