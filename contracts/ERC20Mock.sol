// SPDX-License-Identifier: MIT

pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

//    _____      _____    _________________________________________  __________.____       _____    _________________________________________
//   /     \    /  _  \  /   _____/\__    ___/\_   _____/\______   \ \______   \    |     /  _  \  /   _____/\__    ___/\_   _____/\______   \
//  /  \ /  \  /  /_\  \ \_____  \   |    |    |    __)_  |       _/  |    |  _/    |    /  /_\  \ \_____  \   |    |    |    __)_  |       _/
// /    Y    \/    |    \/        \  |    |    |        \ |    |   \  |    |   \    |___/    |    \/        \  |    |    |        \ |    |   \
// \____|__  /\____|__  /_______  /  |____|   /_______  / |____|_  /  |______  /_______ \____|__  /_______  /  |____|   /_______  / |____|_  /
//         \/         \/        \/                    \/         \/          \/        \/       \/        \/                    \/         \/

// For the masters, by the masters
contract ERC20Mock is ERC20, Ownable(msg.sender) {
    // decimals state variable
    uint8 private _decimals;

    constructor(
        string memory name_,
        string memory symbol_,
        uint256 initialSupply_,
        uint8 decimals_
    ) ERC20(name_, symbol_) {
        _decimals = decimals_;
        _mint(msg.sender, initialSupply_ * (10 ** _decimals));
    }

    function decimals() public view virtual override returns (uint8) {
        return uint8(_decimals);
    }
}
