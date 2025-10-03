// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title TokenVesting
 * @dev A token holder contract that can release its token balance gradually like a
 * typical vesting scheme, with a cliff and vesting period.
 */
contract TokenVesting is Ownable(msg.sender) {
    using SafeERC20 for IERC20;

    IERC20 private immutable _token;
    address private immutable _beneficiary;
    uint256 private immutable _start;
    uint256 private immutable _cliff;
    uint256 private immutable _duration;
    uint256 private _released;

    event TokensReleased(address token, uint256 amount);

    error InvalidAddress(string _message);
    error InvalidCliff(string _message);
    error InvalidDuration(string _message);
    error NoTokensDue(string _message);

    /**
     * @dev Creates a vesting contract that vests its balance of any ERC20 token to the
     * beneficiary, gradually in a linear fashion until start + duration. By then all
     * of the balance will have vested.
     * @param token_ The ERC20 token contract address.
     * @param beneficiary_ The address of the beneficiary to whom vested tokens are transferred.
     * @param start_ The time (as Unix time) at which point vesting starts.
     * @param cliffDuration_ Duration in seconds of the cliff in which tokens will begin to vest.
     * @param duration_ Duration in seconds of the period in which the tokens will vest.
     */
    constructor(
        IERC20 token_,
        address beneficiary_,
        uint256 start_,
        uint256 cliffDuration_,
        uint256 duration_
    ) {
        if (beneficiary_ == address(0)) {
            revert InvalidAddress(
                "TokenVesting: beneficiary is the zero address"
            );
        }
        if (address(token_) == address(0)) {
            revert InvalidAddress("TokenVesting: token is the zero address");
        }
        if (cliffDuration_ > duration_) {
            revert InvalidCliff("TokenVesting: cliff is longer than duration");
        }
        if (duration_ == 0) {
            revert InvalidDuration("TokenVesting: duration is 0");
        }
        if (start_ + duration_ <= block.timestamp) {
            revert InvalidDuration(
                "TokenVesting: final time is before current time"
            );
        }

        _token = token_;
        _beneficiary = beneficiary_;
        _start = start_;
        _cliff = start_ + cliffDuration_;
        _duration = duration_;
    }

    /**
     * @return the beneficiary of the tokens.
     */
    function beneficiary() public view returns (address) {
        return _beneficiary;
    }

    /**
     * @return the cliff time of the token vesting.
     */
    function cliff() public view returns (uint256) {
        return _cliff;
    }

    /**
     * @return the start time of the token vesting.
     */
    function start() public view returns (uint256) {
        return _start;
    }

    /**
     * @return the duration of the token vesting.
     */
    function duration() public view returns (uint256) {
        return _duration;
    }

    /**
     * @return the amount of the token released.
     */
    function released() public view returns (uint256) {
        return _released;
    }

    /**
     * @notice Transfers vested tokens to beneficiary.
     */
    function release() public {
        uint256 unreleased = releasableAmount();

        if (unreleased == 0) {
            revert NoTokensDue("TokenVesting: no tokens are due");
        }

        _released += unreleased;

        _token.safeTransfer(_beneficiary, unreleased);

        emit TokensReleased(address(_token), unreleased);
    }

    /**
     * @dev Calculates the amount that has already vested but hasn't been released yet.
     */
    function releasableAmount() public view returns (uint256) {
        return vestedAmount() - _released;
    }

    /**
     * @dev Calculates the amount that has already vested.
     */
    function vestedAmount() public view returns (uint256) {
        uint256 currentBalance = _token.balanceOf(address(this));
        uint256 totalBalance = currentBalance + _released;

        if (block.timestamp < _cliff) {
            return 0;
        } else if (block.timestamp >= _start + _duration) {
            return totalBalance;
        } else {
            return (totalBalance * (block.timestamp - _start)) / _duration;
        }
    }
}
