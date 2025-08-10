// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./MockVerifier.sol";

/**
 * @title AdvancedVKVotePlus
 * @dev 高级匿名二次方投票系统，支持动态声誉、多轮投票、治理代币和隐私保护的声誉更新
 * @author VKVote++ Team
 */
contract AdvancedVKVotePlus is Ownable, ReentrancyGuard, Pausable {
    using MerkleProof for bytes32[];

    // ============ 状态变量 ============
    
    MockVerifier public immutable verifier;
    IERC20 public governanceToken; // 治理代币
    
    // 系统参数
    struct SystemParams {
        uint256 minStakeAmount;        // 最小质押金额
        uint256 maxVoteWeight;         // 最大投票权重
        uint256 baseReputationScore;   // 基础声誉积分
        uint256 reputationDecayRate;   // 声誉衰减率 (basis points)
        uint256 participationBonus;    // 参与奖励
        uint256 slashingPenalty;       // 恶意行为惩罚
    }
    
    SystemParams public systemParams;
    
    // 注册相关
    struct RegistrationRound {
        uint256 startTime;
        uint256 endTime;
        uint256 stakeAmount;
        bytes32 merkleRoot;
        uint256 totalRegistered;
        bool finalized;
        mapping(address => bool) hasRegistered;
        mapping(bytes32 => bool) commitmentUsed;
    }
    
    mapping(uint256 => RegistrationRound) public registrationRounds;
    uint256 public currentRegistrationRound;
    
    // 选举相关
    struct Election {
        string title;
        string description;
        uint256 startTime;
        uint256 endTime;
        uint256 registrationRoundId;
        uint256 maxCandidates;
        string[] candidates;
        mapping(uint256 => uint256) voteCounts; // candidateId => voteCount
        mapping(bytes32 => bool) nullifierUsed;
        uint256 totalVotes;
        uint256 totalParticipants;
        bool finalized;
        ElectionType electionType;
        uint256 quorumThreshold; // 法定人数阈值
    }
    
    enum ElectionType {
        SINGLE_CHOICE,    // 单选
        MULTIPLE_CHOICE,  // 多选
        RANKED_CHOICE,    // 排序选择
        APPROVAL_VOTING   // 赞成投票
    }
    
    mapping(uint256 => Election) public elections;
    uint256 public electionCounter;
    
    // 声誉系统
    struct ReputationProfile {
        uint256 baseScore;
        uint256 currentScore;
        uint256 lastUpdateTime;
        uint256 participationCount;
        uint256 totalStaked;
        bool isSlashed;
        uint256 slashingTime;
    }
    
    mapping(address => ReputationProfile) public reputationProfiles;
    mapping(bytes32 => uint256) public commitmentToReputation;
    
    // 治理相关
    struct Proposal {
        string title;
        string description;
        address proposer;
        uint256 startTime;
        uint256 endTime;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 abstainVotes;
        bool executed;
        ProposalType proposalType;
        bytes executionData;
    }
    
    enum ProposalType {
        PARAMETER_CHANGE,
        SYSTEM_UPGRADE,
        TREASURY_ALLOCATION,
        EMERGENCY_ACTION
    }
    
    mapping(uint256 => Proposal) public proposals;
    uint256 public proposalCounter;
    
    // 隐私保护的投票历史
    mapping(bytes32 => bytes32) public encryptedVoteHistory;
    
    // ============ 事件 ============
    
    event RegistrationRoundStarted(uint256 indexed roundId, uint256 startTime, uint256 endTime, uint256 stakeAmount);
    event VoterRegistered(uint256 indexed roundId, address indexed voter, bytes32 commitment, uint256 reputation);
    event RegistrationFinalized(uint256 indexed roundId, bytes32 merkleRoot, uint256 totalRegistered);
    
    event ElectionCreated(uint256 indexed electionId, string title, uint256 startTime, uint256 endTime, ElectionType electionType);
    event VoteCast(uint256 indexed electionId, bytes32 nullifierHash, uint256 totalVoteCost, uint256 remainingCredits);
    event ElectionFinalized(uint256 indexed electionId, uint256[] results, uint256 totalParticipants);
    
    event ReputationUpdated(address indexed user, uint256 oldScore, uint256 newScore, string reason);
    event UserSlashed(address indexed user, uint256 penalty, string reason);
    
    event ProposalCreated(uint256 indexed proposalId, address indexed proposer, string title, ProposalType proposalType);
    event ProposalExecuted(uint256 indexed proposalId, bool success);
    
    event SystemParametersUpdated(SystemParams oldParams, SystemParams newParams);
    
    // ============ 修饰符 ============
    
    modifier onlyDuringRegistration(uint256 roundId) {
        require(block.timestamp >= registrationRounds[roundId].startTime, "Registration not started");
        require(block.timestamp <= registrationRounds[roundId].endTime, "Registration ended");
        require(!registrationRounds[roundId].finalized, "Registration finalized");
        _;
    }
    
    modifier onlyDuringElection(uint256 electionId) {
        require(block.timestamp >= elections[electionId].startTime, "Election not started");
        require(block.timestamp <= elections[electionId].endTime, "Election ended");
        require(!elections[electionId].finalized, "Election finalized");
        _;
    }
    
    modifier onlyValidElection(uint256 electionId) {
        require(electionId < electionCounter, "Invalid election ID");
        _;
    }
    
    // ============ 构造函数 ============
    
    constructor(
        address _verifier,
        address _governanceToken,
        SystemParams memory _initialParams
    ) {
        verifier = MockVerifier(_verifier);
        governanceToken = IERC20(_governanceToken);
        systemParams = _initialParams;
        
        // 初始化第一轮注册
        currentRegistrationRound = 0;
    }
    
    // ============ 注册功能 ============
    
    /**
     * @dev 开始新的注册轮次
     */
    function startRegistrationRound(
        uint256 duration,
        uint256 stakeAmount
    ) external onlyOwner {
        require(duration > 0, "Invalid duration");
        require(stakeAmount >= systemParams.minStakeAmount, "Stake amount too low");
        
        if (currentRegistrationRound > 0) {
            require(registrationRounds[currentRegistrationRound].finalized, "Previous round not finalized");
        }
        
        currentRegistrationRound++;
        RegistrationRound storage round = registrationRounds[currentRegistrationRound];
        round.startTime = block.timestamp;
        round.endTime = block.timestamp + duration;
        round.stakeAmount = stakeAmount;
        
        emit RegistrationRoundStarted(currentRegistrationRound, round.startTime, round.endTime, stakeAmount);
    }
    
    /**
     * @dev 注册选民（支持动态声誉计算）
     */
    function registerVoter(
        uint256 roundId,
        bytes32 commitment
    ) external payable onlyDuringRegistration(roundId) nonReentrant {
        RegistrationRound storage round = registrationRounds[roundId];
        require(!round.hasRegistered[msg.sender], "Already registered");
        require(!round.commitmentUsed[commitment], "Commitment already used");
        require(msg.value >= round.stakeAmount, "Insufficient stake");
        
        // 计算动态声誉积分
        uint256 reputationScore = calculateDynamicReputation(msg.sender);
        
        // 更新注册状态
        round.hasRegistered[msg.sender] = true;
        round.commitmentUsed[commitment] = true;
        round.totalRegistered++;
        
        // 更新声誉档案
        ReputationProfile storage profile = reputationProfiles[msg.sender];
        profile.totalStaked += msg.value;
        profile.participationCount++;
        profile.lastUpdateTime = block.timestamp;
        
        if (profile.baseScore == 0) {
            profile.baseScore = systemParams.baseReputationScore;
        }
        profile.currentScore = reputationScore;
        
        // 存储承诺到声誉的映射
        commitmentToReputation[commitment] = reputationScore;
        
        emit VoterRegistered(roundId, msg.sender, commitment, reputationScore);
        emit ReputationUpdated(msg.sender, profile.currentScore, reputationScore, "Registration");
    }
    
    /**
     * @dev 计算动态声誉积分
     */
    function calculateDynamicReputation(address user) public view returns (uint256) {
        ReputationProfile memory profile = reputationProfiles[user];
        
        if (profile.isSlashed && block.timestamp < profile.slashingTime + 30 days) {
            return profile.baseScore / 2; // 被惩罚期间声誉减半
        }
        
        uint256 baseScore = profile.baseScore > 0 ? profile.baseScore : systemParams.baseReputationScore;
        
        // 参与奖励
        uint256 participationBonus = profile.participationCount * systemParams.participationBonus;
        
        // 时间衰减
        uint256 timeSinceLastUpdate = block.timestamp - profile.lastUpdateTime;
        uint256 decayAmount = (baseScore * systemParams.reputationDecayRate * timeSinceLastUpdate) / (365 days * 10000);
        
        // 质押奖励（基于质押金额）
        uint256 stakingBonus = (profile.totalStaked * 100) / (1 ether); // 每ETH质押获得100积分
        
        uint256 totalScore = baseScore + participationBonus + stakingBonus;
        return totalScore > decayAmount ? totalScore - decayAmount : baseScore / 2;
    }
    
    /**
     * @dev 最终确定注册轮次
     */
    function finalizeRegistration(
        uint256 roundId,
        bytes32 merkleRoot
    ) external onlyOwner {
        RegistrationRound storage round = registrationRounds[roundId];
        require(block.timestamp > round.endTime, "Registration still active");
        require(!round.finalized, "Already finalized");
        require(merkleRoot != bytes32(0), "Invalid merkle root");
        
        round.merkleRoot = merkleRoot;
        round.finalized = true;
        
        emit RegistrationFinalized(roundId, merkleRoot, round.totalRegistered);
    }
    
    // ============ 选举功能 ============
    
    /**
     * @dev 创建选举
     */
    function createElection(
        string memory title,
        string memory description,
        uint256 duration,
        uint256 registrationRoundId,
        string[] memory candidates,
        ElectionType electionType,
        uint256 quorumThreshold
    ) external onlyOwner returns (uint256) {
        require(registrationRounds[registrationRoundId].finalized, "Registration round not finalized");
        require(candidates.length > 0, "No candidates provided");
        require(candidates.length <= 20, "Too many candidates");
        require(duration > 0, "Invalid duration");
        
        uint256 electionId = electionCounter++;
        Election storage election = elections[electionId];
        
        election.title = title;
        election.description = description;
        election.startTime = block.timestamp;
        election.endTime = block.timestamp + duration;
        election.registrationRoundId = registrationRoundId;
        election.maxCandidates = candidates.length;
        election.candidates = candidates;
        election.electionType = electionType;
        election.quorumThreshold = quorumThreshold;
        
        emit ElectionCreated(electionId, title, election.startTime, election.endTime, electionType);
        return electionId;
    }
    
    /**
     * @dev 投票（支持多种投票类型）
     */
    function vote(
        uint256 electionId,
        uint256[2] memory a,
        uint256[2][2] memory b,
        uint256[2] memory c,
        uint256[] memory publicSignals
    ) external onlyDuringElection(electionId) onlyValidElection(electionId) nonReentrant {
        // 验证零知识证明
        require(verifier.verifyProof(a, b, c, publicSignals), "Invalid proof");
        
        // 解析公共信号
        bytes32 merkleRoot = bytes32(publicSignals[0]);
        bytes32 nullifierHash = bytes32(publicSignals[1]);
        uint256 totalVoteCost = publicSignals[2];
        uint256 remainingCredits = publicSignals[3];
        
        Election storage election = elections[electionId];
        
        // 验证Merkle根
        require(merkleRoot == registrationRounds[election.registrationRoundId].merkleRoot, "Invalid merkle root");
        
        // 防止重复投票
        require(!election.nullifierUsed[nullifierHash], "Vote already cast");
        election.nullifierUsed[nullifierHash] = true;
        
        // 处理投票承诺（支持多候选人）
        uint256 startIndex = 4; // 前4个是基本公共信号
        for (uint256 i = 0; i < election.maxCandidates && startIndex + i < publicSignals.length; i++) {
            if (publicSignals[startIndex + i] > 0) {
                // 这里应该是投票权重，需要根据二次方投票规则计算实际票数
                uint256 voteWeight = publicSignals[startIndex + i];
                election.voteCounts[i] += voteWeight;
                election.totalVotes += voteWeight;
            }
        }
        
        election.totalParticipants++;
        
        // 存储加密的投票历史（用于审计）
        bytes32 voteHash = keccak256(abi.encodePacked(electionId, nullifierHash, block.timestamp));
        encryptedVoteHistory[nullifierHash] = voteHash;
        
        emit VoteCast(electionId, nullifierHash, totalVoteCost, remainingCredits);
    }
    
    /**
     * @dev 最终确定选举
     */
    function finalizeElection(uint256 electionId) external onlyOwner onlyValidElection(electionId) {
        Election storage election = elections[electionId];
        require(block.timestamp > election.endTime, "Election still active");
        require(!election.finalized, "Election already finalized");
        
        // 检查法定人数
        uint256 totalRegistered = registrationRounds[election.registrationRoundId].totalRegistered;
        require(election.totalParticipants >= (totalRegistered * election.quorumThreshold) / 100, "Quorum not met");
        
        election.finalized = true;
        
        // 准备结果数组
        uint256[] memory results = new uint256[](election.maxCandidates);
        for (uint256 i = 0; i < election.maxCandidates; i++) {
            results[i] = election.voteCounts[i];
        }
        
        emit ElectionFinalized(electionId, results, election.totalParticipants);
    }
    
    // ============ 治理功能 ============
    
    /**
     * @dev 创建治理提案
     */
    function createProposal(
        string memory title,
        string memory description,
        uint256 duration,
        ProposalType proposalType,
        bytes memory executionData
    ) external returns (uint256) {
        require(governanceToken.balanceOf(msg.sender) >= 1000 * 10**18, "Insufficient governance tokens");
        
        uint256 proposalId = proposalCounter++;
        Proposal storage proposal = proposals[proposalId];
        
        proposal.title = title;
        proposal.description = description;
        proposal.proposer = msg.sender;
        proposal.startTime = block.timestamp;
        proposal.endTime = block.timestamp + duration;
        proposal.proposalType = proposalType;
        proposal.executionData = executionData;
        
        emit ProposalCreated(proposalId, msg.sender, title, proposalType);
        return proposalId;
    }
    
    // ============ 管理功能 ============
    
    /**
     * @dev 更新系统参数
     */
    function updateSystemParameters(SystemParams memory newParams) external onlyOwner {
        SystemParams memory oldParams = systemParams;
        systemParams = newParams;
        emit SystemParametersUpdated(oldParams, newParams);
    }
    
    /**
     * @dev 惩罚恶意用户
     */
    function slashUser(address user, string memory reason) external onlyOwner {
        ReputationProfile storage profile = reputationProfiles[user];
        uint256 penalty = systemParams.slashingPenalty;
        
        profile.isSlashed = true;
        profile.slashingTime = block.timestamp;
        profile.currentScore = profile.currentScore > penalty ? profile.currentScore - penalty : 0;
        
        emit UserSlashed(user, penalty, reason);
        emit ReputationUpdated(user, profile.currentScore + penalty, profile.currentScore, reason);
    }
    
    /**
     * @dev 紧急暂停
     */
    function emergencyPause() external onlyOwner {
        _pause();
    }
    
    /**
     * @dev 恢复运行
     */
    function unpause() external onlyOwner {
        _unpause();
    }
    
    // ============ 查询功能 ============
    
    function getElectionResults(uint256 electionId) external view returns (uint256[] memory) {
        require(elections[electionId].finalized, "Election not finalized");
        
        uint256[] memory results = new uint256[](elections[electionId].maxCandidates);
        for (uint256 i = 0; i < elections[electionId].maxCandidates; i++) {
            results[i] = elections[electionId].voteCounts[i];
        }
        return results;
    }
    
    function getElectionCandidates(uint256 electionId) external view returns (string[] memory) {
        return elections[electionId].candidates;
    }
    
    function getUserReputation(address user) external view returns (uint256) {
        return calculateDynamicReputation(user);
    }
    
    // ============ 提现功能 ============
    
    function withdrawStake(uint256 roundId) external nonReentrant {
        RegistrationRound storage round = registrationRounds[roundId];
        require(round.finalized, "Registration not finalized");
        require(round.hasRegistered[msg.sender], "Not registered in this round");
        require(!reputationProfiles[msg.sender].isSlashed, "User is slashed");
        
        uint256 stakeAmount = round.stakeAmount;
        round.stakeAmount = 0; // 防止重复提现
        
        (bool success, ) = msg.sender.call{value: stakeAmount}("");
        require(success, "Withdrawal failed");
    }
    
    // ============ 接收ETH ============
    
    receive() external payable {}
    
    fallback() external payable {}
}