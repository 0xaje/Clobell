// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title DemoToken
/// @notice Testnet-only token with a rate-limited public faucet. Not a tokenized stock:
///         it has no claim on any security and exists to exercise the demo vault.
contract DemoToken is ERC20, Ownable {
    uint8 internal immutable _decimals;
    uint256 public immutable faucetAmount;
    mapping(address => uint256) public lastFaucetAt;

    constructor(string memory name_, string memory symbol_, uint8 decimals_, uint256 faucetAmount_, address owner_)
        ERC20(name_, symbol_)
        Ownable(owner_)
    {
        _decimals = decimals_;
        faucetAmount = faucetAmount_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function faucet() external {
        require(block.timestamp >= lastFaucetAt[msg.sender] + 1 hours, "faucet: wait");
        lastFaucetAt[msg.sender] = block.timestamp;
        _mint(msg.sender, faucetAmount);
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
