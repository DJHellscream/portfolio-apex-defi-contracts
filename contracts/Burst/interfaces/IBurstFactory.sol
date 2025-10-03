// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

interface IBurstFactory {
    function epochsToWithdraw() external view returns (uint256);

    function apexCoefficient() external view returns (uint256);

    function APEX() external view returns (address);
}
