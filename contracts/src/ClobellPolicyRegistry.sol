// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @notice Noncustodial, publisher-trusted risk policy registry. Not a price oracle.
/// @dev An evidence hash commits to a report; it does not verify the offchain observations.
contract ClobellPolicyRegistry {
    enum State { NORMAL, CAUTION, PROTECTION, REOPENING, UNAVAILABLE }
    struct Report {
        uint64 sequence;
        uint64 observedAt;
        uint64 validUntil;
        uint64 sourceBlock;
        uint64 sourceChainId;
        uint16 maxBorrowBps;
        uint16 haircutBps;
        State state;
        bytes32 evidenceHash;
    }

    struct PositionAuthorization {
        address publisher;
        uint64 observedAt;
        uint64 validUntil;
        uint64 sourceBlock;
        uint256 emergencyEpoch;
        uint256 assetEpoch;
        uint256 publisherEpoch;
    }

    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_BORROW_BPS = 8_000;
    uint256 public constant MAX_REPORT_LIFETIME = 15 minutes;
    uint256 public constant MAX_OBSERVATION_AGE = 5 minutes;
    address public owner;
    address public pendingOwner;
    bool public emergency;
    uint256 public emergencyEpoch;
    mapping(address => bool) public publishers;
    mapping(address => bool) public supportedAssets;
    mapping(address => Report) private reports;
    mapping(address => uint256) private reportEpochs;
    mapping(address => address) public reportPublishers;
    mapping(address => uint256) private publisherEpochs;
    mapping(address => uint256) private reportPublisherEpochs;

    mapping(address => uint256) private assetEpochs;
    mapping(address => mapping(bytes32 => PositionAuthorization)) private positionAuthorizations;

    error Unauthorized();
    error InvalidAddress();
    error UnsupportedAsset();
    error InvalidReport();
    error Replay();
    error EmergencyActive();

    event OwnershipTransferStarted(address indexed owner, address indexed pendingOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event PublisherUpdated(address indexed publisher, bool authorized);
    event AssetUpdated(address indexed asset, bool supported);
    event EmergencyUpdated(bool active);
    event PolicyPublished(address indexed asset, uint64 indexed sequence, address indexed publisher,
        State state, uint64 observedAt, uint64 validUntil, bytes32 evidenceHash);

    event PositionAuthorized(address indexed asset, bytes32 indexed commitment, address indexed publisher,
        uint64 sourceBlock, uint64 observedAt, uint64 validUntil);

    constructor(address initialOwner) {
        if (initialOwner == address(0)) revert InvalidAddress();
        owner = initialOwner;
        emit OwnershipTransferred(address(0), initialOwner);
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    function transferOwnership(address nextOwner) external onlyOwner {
        if (nextOwner == address(0) || nextOwner == owner) revert InvalidAddress();
        pendingOwner = nextOwner;
        emit OwnershipTransferStarted(owner, nextOwner);
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert Unauthorized();
        address previous = owner;
        owner = msg.sender;
        pendingOwner = address(0);
        emit OwnershipTransferred(previous, msg.sender);
    }

    function setPublisher(address publisher, bool authorized) external onlyOwner {
        if (publisher == address(0)) revert InvalidAddress();
        if (!authorized) ++publisherEpochs[publisher];
        publishers[publisher] = authorized;
        emit PublisherUpdated(publisher, authorized);
    }

    function setAsset(address asset, bool supported) external onlyOwner {
        if (asset == address(0)) revert InvalidAddress();
        supportedAssets[asset] = supported;
        // Keep sequence history across disable/re-enable; never resurrect an old policy.
        if (!supported) {
            reports[asset].validUntil = 0;
            ++assetEpochs[asset];
        }
        emit AssetUpdated(asset, supported);
    }

    function setEmergency(bool active) external onlyOwner {
        if (active && !emergency) ++emergencyEpoch;
        emergency = active;
        emit EmergencyUpdated(active);
    }

    function publish(address asset, Report calldata report) external {
        if (!publishers[msg.sender]) revert Unauthorized();
        if (!supportedAssets[asset]) revert UnsupportedAsset();
        if (emergency) revert EmergencyActive();
        if (report.sequence <= reports[asset].sequence) revert Replay();
        if (
            report.observedAt == 0 || report.observedAt > block.timestamp ||
            block.timestamp - report.observedAt > MAX_OBSERVATION_AGE ||
            report.observedAt < reports[asset].observedAt ||
            (report.sourceChainId == reports[asset].sourceChainId && report.sourceBlock < reports[asset].sourceBlock) ||
            report.validUntil <= block.timestamp ||
            report.validUntil <= report.observedAt ||
            report.validUntil - report.observedAt > MAX_REPORT_LIFETIME ||
            report.sourceBlock == 0 || report.sourceChainId == 0 ||
            report.evidenceHash == bytes32(0) ||
            report.maxBorrowBps > MAX_BORROW_BPS || report.haircutBps > BPS
        ) revert InvalidReport();
        if (report.state == State.PROTECTION || report.state == State.UNAVAILABLE) {
            if (report.maxBorrowBps != 0 || report.haircutBps != BPS) revert InvalidReport();
        }
        reports[asset] = report;
        reportEpochs[asset] = emergencyEpoch;
        reportPublishers[asset] = msg.sender;
        reportPublisherEpochs[asset] = publisherEpochs[msg.sender];
        emit PolicyPublished(asset, report.sequence, msg.sender, report.state,
            report.observedAt, report.validUntil, report.evidenceHash);
    }

    /// @notice Authorizes a position commitment independently of other borrowers' commitments.
    /// @dev Source observations are trusted publisher inputs from Base Mainnet.
    function publishPosition(address asset, bytes32 commitment, uint64 observedAt, uint64 validUntil,
        uint64 sourceBlock) external
    {
        if (!publishers[msg.sender]) revert Unauthorized();
        if (!supportedAssets[asset]) revert UnsupportedAsset();
        if (emergency) revert EmergencyActive();
        if (positionAuthorizations[asset][commitment].publisher != address(0)) revert Replay();
        if (commitment == bytes32(0) || sourceBlock == 0 || observedAt == 0 || observedAt > block.timestamp ||
            block.timestamp - observedAt > MAX_OBSERVATION_AGE || validUntil <= block.timestamp ||
            validUntil - observedAt > MAX_REPORT_LIFETIME) revert InvalidReport();

        positionAuthorizations[asset][commitment] = PositionAuthorization({
            publisher: msg.sender,
            observedAt: observedAt,
            validUntil: validUntil,
            sourceBlock: sourceBlock,
            emergencyEpoch: emergencyEpoch,
            assetEpoch: assetEpochs[asset],
            publisherEpoch: publisherEpochs[msg.sender]
        });
        emit PositionAuthorized(asset, commitment, msg.sender, sourceBlock, observedAt, validUntil);
    }

    function positionAuthorizationValid(address asset, bytes32 commitment) external view returns (bool) {
        PositionAuthorization storage authorization = positionAuthorizations[asset][commitment];
        return !emergency && supportedAssets[asset] && block.timestamp < authorization.validUntil &&
            authorization.emergencyEpoch == emergencyEpoch && authorization.assetEpoch == assetEpochs[asset] &&
            publishers[authorization.publisher] && authorization.publisherEpoch == publisherEpochs[authorization.publisher];
    }

    /// @notice Returns the unmodified last report, including an expired report for provenance.
    function latestReport(address asset) external view returns (Report memory) {
        return reports[asset];
    }

    /// @notice Always use effectivePolicy for authorization, never latestReport alone.
    function effectivePolicy(address asset) public view returns (
        State state, uint16 maxBorrowBps, uint16 haircutBps, bool valid, uint64 sequence
    ) {
        Report storage report = reports[asset];
        sequence = report.sequence;
        if (emergency || !supportedAssets[asset] || sequence == 0 || block.timestamp >= report.validUntil ||
            reportEpochs[asset] != emergencyEpoch || !publishers[reportPublishers[asset]] ||
            reportPublisherEpochs[asset] != publisherEpochs[reportPublishers[asset]]) {
            return (State.UNAVAILABLE, 0, uint16(BPS), false, sequence);
        }
        return (report.state, report.maxBorrowBps, report.haircutBps, true, sequence);
    }
}
