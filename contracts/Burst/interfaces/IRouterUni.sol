// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.19;

interface IFactoryUni {
    function getPair(
        address tokenA,
        address tokenB
    ) external pure returns (address pair);

    function createPair(
        address tokenA,
        address tokenB
    ) external returns (address pair);
}

interface IRouterUni {
    function factory() external pure returns (address);

    function WETH() external pure returns (address);

    function addLiquidityETH(
        address token,
        uint amountTokenDesired,
        uint amountTokenMin,
        uint amountETHMin,
        address to,
        uint deadline
    )
        external
        payable
        returns (uint amountToken, uint amountETH, uint liquidity);
}
