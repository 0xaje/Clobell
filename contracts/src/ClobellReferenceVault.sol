// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ClobellPolicyConsumer} from "./ClobellPolicyConsumer.sol";

interface IReferenceVaultToken {
    function decimals() external view returns (uint8);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/// @notice Testnet-only reference integration. Uses a prefunded debt-token reserve.
/// @dev This vault has no interest or liquidation implementation and must not handle customer funds.
contract ClobellReferenceVault {
    ClobellPolicyConsumer public immutable consumer;
    IReferenceVaultToken public immutable collateralToken;
    IReferenceVaultToken public immutable debtToken;
    address public immutable sourceAsset;
    uint16 public constant LTV_BPS = 5_000;

    struct Balance {
        uint128 collateral;
        uint128 debt;
        uint64 revision;
    }

    mapping(address => Balance) public balances;
    bool private entered;

    error InvalidConfiguration();
    error InvalidAmount();
    error OutstandingDebt();
    error InsufficientReserve();
    error UnsupportedTransfer();
    error Reentry();

    event CollateralAdded(address indexed borrower, uint128 amount);
    event Borrowed(address indexed borrower, uint128 amount, uint256 adjustedLimit, bytes32 marketHash);
    event Repaid(address indexed borrower, uint128 amount);
    event CollateralWithdrawn(address indexed borrower, uint128 amount);

    constructor(ClobellPolicyConsumer guard, IReferenceVaultToken collateral,
        IReferenceVaultToken settlement, address sourceAssetIdentifier)
    {
        if ((block.chainid != 84532 && block.chainid != 31337) ||
            address(guard).code.length == 0 || address(collateral).code.length == 0 ||
            address(settlement).code.length == 0 || address(collateral) == address(settlement) ||
            sourceAssetIdentifier == address(0) || collateral.decimals() != 8 || settlement.decimals() != 6)
            revert InvalidConfiguration();

        consumer = guard;
        collateralToken = collateral;
        debtToken = settlement;
        sourceAsset = sourceAssetIdentifier;
    }

    modifier nonReentrant() {
        if (entered) revert Reentry();
        entered = true;
        _;
        entered = false;
    }

    /// @notice Returns the commitment fields using current vault balances.
    /// @dev The authorized publisher vouches for the USDC-denominated collateral value.
    function position(address borrower, uint128 collateralValue)
        public view returns (ClobellPolicyConsumer.Position memory)
    {
        Balance storage current = balances[borrower];
        return ClobellPolicyConsumer.Position({
            borrower: borrower,
            asset: sourceAsset,
            collateralUnits: current.collateral,
            collateralValue: collateralValue,
            debt: current.debt,
            ltvBps: LTV_BPS,
            configuration: keccak256(abi.encode(sourceAsset, collateralToken, debtToken, LTV_BPS, current.revision))
        });
    }

    function addCollateral(uint128 amount) external nonReentrant {
        if (amount == 0) revert InvalidAmount();
        _pull(collateralToken, amount);
        Balance storage current = balances[msg.sender];
        current.collateral += amount;
        ++current.revision;
        emit CollateralAdded(msg.sender, amount);
    }

    function borrow(uint128 amount, uint128 collateralValue, uint128 verifiedCap, bytes32 marketHash)
        external nonReentrant returns (uint256 adjustedLimit)
    {
        Balance storage current = balances[msg.sender];
        if (amount == 0 || current.collateral == 0 || collateralValue == 0) revert InvalidAmount();
        if (debtToken.balanceOf(address(this)) < amount) revert InsufficientReserve();
        adjustedLimit = consumer.enforcePositionBorrow(
            position(msg.sender, collateralValue), amount, verifiedCap, marketHash
        );
        current.debt += amount;
        ++current.revision;
        _send(debtToken, amount);
        emit Borrowed(msg.sender, amount, adjustedLimit, marketHash);
    }

    function repay(uint128 amount) external nonReentrant {
        Balance storage current = balances[msg.sender];
        if (amount == 0 || amount > current.debt) revert InvalidAmount();
        _pull(debtToken, amount);
        current.debt -= amount;
        ++current.revision;
        emit Repaid(msg.sender, amount);
    }

    function withdrawCollateral(uint128 amount) external nonReentrant {
        Balance storage current = balances[msg.sender];
        if (current.debt != 0) revert OutstandingDebt();
        if (amount == 0 || amount > current.collateral) revert InvalidAmount();
        current.collateral -= amount;
        ++current.revision;
        _send(collateralToken, amount);
        emit CollateralWithdrawn(msg.sender, amount);
    }

    function _pull(IReferenceVaultToken token, uint128 amount) private {
        uint256 previousBalance = token.balanceOf(address(this));
        if (!token.transferFrom(msg.sender, address(this), amount) ||
            token.balanceOf(address(this)) != previousBalance + amount) revert UnsupportedTransfer();
    }

    function _send(IReferenceVaultToken token, uint128 amount) private {
        uint256 previousBalance = token.balanceOf(address(this));
        uint256 recipientBalance = token.balanceOf(msg.sender);
        if (!token.transfer(msg.sender, amount) || token.balanceOf(address(this)) != previousBalance - amount ||
            token.balanceOf(msg.sender) != recipientBalance + amount) revert UnsupportedTransfer();
    }
}
