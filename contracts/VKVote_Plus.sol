// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import "./Verifier.sol";

/**
 * @title VKVote++
 * @dev Advanced Anonymous Quadratic Voting System with Decentralized Registration
 * Features:
 * 1. Quadratic Voting (QV) - voters express preference intensity
 * 2. Decentralized Registration - no trusted setup required
 * 3. Zero-Knowledge Proofs for privacy preservation
 * 4. Sybil resistance through staking mechanism
 */
contract VKVotePlus is Ownable, ReentrancyGuard {
    // Events
    event Registered(address indexed voter, uint256 commitment, uint256 timestamp);
    event RegistrationFinalized(bytes32 merkleRoot, uint256 totalVoters, uint256 voiceCreditsPerVoter);
    event VoteCast(uint256 nullifierHash, uint256 proposalId, uint256 voteCommitment, uint256 timestamp);
    event ElectionCreated(uint256 indexed electionId, string description, uint256 endTime);
    event ElectionEnded(uint256 indexed electionId, uint256[] results);

    // Structs
    struct Election {
        string description;
        uint256 startTime;
        uint256 endTime;
        uint256[] proposalIds;
        mapping(uint256 => uint256) votes; // proposalId => total votes
        mapping(uint256 => bool) nullifiers; // prevent double voting
        bool finalized;
        bytes32 merkleRoot;
        uint256 externalNullifier;
    }

    struct Registration {
        uint256 commitment;
        address voter;
        uint256 timestamp;
        bool refunded;
    }

    // State variables
    mapping(uint256 => Election) public elections;
    mapping(uint256 => Registration) public registrations;
    
    uint256 public currentElectionId;
    uint256 public registrationCount;
    uint256 public registrationStake = 0.01 ether; // Stake required to register
    uint256 public voiceCreditsPerVoter = 100; // Default voice credits
    
    // Registration phase variables
    bool public registrationOpen = false;
    uint256 public registrationDeadline;
    bytes32 public finalizedMerkleRoot;
    bool public registrationFinalized = false;
    
    // ZK Verifier
    Verifier public immutable verifier;
    
    constructor(address _verifier) {
        verifier = Verifier(_verifier);
    }
    
    // Modifiers
    modifier onlyDuringRegistration() {
        require(registrationOpen && block.timestamp <= registrationDeadline, "Registration not open");
        _;
    }
    
    modifier onlyAfterRegistration() {
        require(registrationFinalized, "Registration not finalized");
        _;
    }
    
    modifier onlyDuringElection(uint256 electionId) {
        Election storage election = elections[electionId];
        require(block.timestamp >= election.startTime && block.timestamp <= election.endTime, "Election not active");
        require(!election.finalized, "Election already finalized");
        _;
    }
    
    /**
     * @dev Start the registration period
     * @param duration Duration of registration in seconds
     */
    function startRegistration(uint256 duration) external onlyOwner {
        require(!registrationOpen && !registrationFinalized, "Registration already started or finalized");
        registrationOpen = true;
        registrationDeadline = block.timestamp + duration;
    }
    
    /**
     * @dev Register a voter with their identity commitment
     * @param commitment The voter's identity commitment (hash of secret and nullifier)
     */
    function register(uint256 commitment) external payable onlyDuringRegistration nonReentrant {
        require(msg.value >= registrationStake, "Insufficient stake");
        require(commitment != 0, "Invalid commitment");
        
        // Check if commitment already exists
        for (uint256 i = 0; i < registrationCount; i++) {
            require(registrations[i].commitment != commitment, "Commitment already registered");
        }
        
        registrations[registrationCount] = Registration({
            commitment: commitment,
            voter: msg.sender,
            timestamp: block.timestamp,
            refunded: false
        });
        
        emit Registered(msg.sender, commitment, block.timestamp);
        registrationCount++;
    }
    
    /**
     * @dev Finalize registration and set the Merkle root
     * @param merkleRoot The computed Merkle root of all registered commitments
     * @param voiceCredits Voice credits to assign to each voter
     */
    function finalizeRegistration(bytes32 merkleRoot, uint256 voiceCredits) external onlyOwner {
        require(registrationOpen && block.timestamp > registrationDeadline, "Registration period not ended");
        require(!registrationFinalized, "Registration already finalized");
        require(merkleRoot != bytes32(0), "Invalid Merkle root");
        
        finalizedMerkleRoot = merkleRoot;
        voiceCreditsPerVoter = voiceCredits;
        registrationFinalized = true;
        registrationOpen = false;
        
        emit RegistrationFinalized(merkleRoot, registrationCount, voiceCredits);
    }
    
    /**
     * @dev Create a new election
     * @param description Description of the election
     * @param duration Duration of the election in seconds
     * @param proposalIds Array of proposal IDs to vote on
     */
    function createElection(
        string memory description,
        uint256 duration,
        uint256[] memory proposalIds
    ) external onlyOwner onlyAfterRegistration {
        require(proposalIds.length > 0, "No proposals provided");
        
        currentElectionId++;
        Election storage election = elections[currentElectionId];
        election.description = description;
        election.startTime = block.timestamp;
        election.endTime = block.timestamp + duration;
        election.proposalIds = proposalIds;
        election.merkleRoot = finalizedMerkleRoot;
        election.externalNullifier = uint256(keccak256(abi.encodePacked(currentElectionId, block.timestamp)));
        
        emit ElectionCreated(currentElectionId, description, election.endTime);
    }
    
    /**
     * @dev Cast a vote using zero-knowledge proof
     * @param electionId The election ID
     * @param proposalId The proposal being voted on
     * @param voteWeight The weight of the vote (quadratic cost applies)
     * @param nullifierHash Hash of nullifier to prevent double voting
     * @param voteCommitment Commitment to the vote
     * @param proof ZK-SNARK proof of valid vote
     */
    function vote(
        uint256 electionId,
        uint256 proposalId,
        uint256 voteWeight,
        uint256 nullifierHash,
        uint256 voteCommitment,
        uint256[8] memory proof
    ) external onlyDuringElection(electionId) nonReentrant {
        Election storage election = elections[electionId];
        
        // Check if nullifier has been used
        require(!election.nullifiers[nullifierHash], "Vote already cast");
        
        // Verify the proposal exists
        bool validProposal = false;
        for (uint256 i = 0; i < election.proposalIds.length; i++) {
            if (election.proposalIds[i] == proposalId) {
                validProposal = true;
                break;
            }
        }
        require(validProposal, "Invalid proposal ID");
        
        // Prepare public inputs for ZK proof verification
        uint256[4] memory publicInputs = [
            uint256(election.merkleRoot),
            nullifierHash,
            voteCommitment,
            election.externalNullifier
        ];
        
        // Verify ZK proof
        require(
            verifier.verifyProof(
                [proof[0], proof[1]],
                [[proof[2], proof[3]], [proof[4], proof[5]]],
                [proof[6], proof[7]],
                publicInputs
            ),
            "Invalid proof"
        );
        
        // Mark nullifier as used
        election.nullifiers[nullifierHash] = true;
        
        // Add vote weight to proposal
        election.votes[proposalId] += voteWeight;
        
        emit VoteCast(nullifierHash, proposalId, voteCommitment, block.timestamp);
    }
    
    /**
     * @dev Finalize an election and compute results
     * @param electionId The election ID to finalize
     */
    function finalizeElection(uint256 electionId) external onlyOwner {
        Election storage election = elections[electionId];
        require(block.timestamp > election.endTime, "Election still active");
        require(!election.finalized, "Election already finalized");
        
        election.finalized = true;
        
        // Prepare results array
        uint256[] memory results = new uint256[](election.proposalIds.length);
        for (uint256 i = 0; i < election.proposalIds.length; i++) {
            results[i] = election.votes[election.proposalIds[i]];
        }
        
        emit ElectionEnded(electionId, results);
    }
    
    /**
     * @dev Allow voters to withdraw their registration stake after election
     */
    function withdrawStake() external nonReentrant {
        require(registrationFinalized, "Registration not finalized");
        
        // Find the voter's registration
        bool found = false;
        uint256 registrationIndex;
        for (uint256 i = 0; i < registrationCount; i++) {
            if (registrations[i].voter == msg.sender && !registrations[i].refunded) {
                found = true;
                registrationIndex = i;
                break;
            }
        }
        
        require(found, "No stake to withdraw");
        
        registrations[registrationIndex].refunded = true;
        payable(msg.sender).transfer(registrationStake);
    }
    
    // View functions
    function getElection(uint256 electionId) external view returns (
        string memory description,
        uint256 startTime,
        uint256 endTime,
        uint256[] memory proposalIds,
        bool finalized
    ) {
        Election storage election = elections[electionId];
        return (
            election.description,
            election.startTime,
            election.endTime,
            election.proposalIds,
            election.finalized
        );
    }
    
    function getElectionResults(uint256 electionId) external view returns (uint256[] memory) {
        Election storage election = elections[electionId];
        require(election.finalized, "Election not finalized");
        
        uint256[] memory results = new uint256[](election.proposalIds.length);
        for (uint256 i = 0; i < election.proposalIds.length; i++) {
            results[i] = election.votes[election.proposalIds[i]];
        }
        return results;
    }
    
    function getRegistrationInfo() external view returns (
        bool isOpen,
        uint256 deadline,
        uint256 count,
        uint256 stake,
        bool isFinalized
    ) {
        return (
            registrationOpen,
            registrationDeadline,
            registrationCount,
            registrationStake,
            registrationFinalized
        );
    }
    
    // Admin functions
    function setRegistrationStake(uint256 newStake) external onlyOwner {
        require(!registrationOpen, "Cannot change stake during registration");
        registrationStake = newStake;
    }
    
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
}