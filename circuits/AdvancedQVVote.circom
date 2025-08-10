pragma circom 2.0.0;

include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/comparators.circom";
include "../node_modules/circomlib/circuits/bitify.circom";
include "../node_modules/circomlib/circuits/mux1.circom";
include "../node_modules/circomlib/circuits/gates.circom";

// 高级二次方投票电路，支持多候选人、范围证明和隐私保护的声誉更新
template AdvancedQVVote(levels, maxCandidates, maxVoteWeight) {
    // 公共输入
    signal input merkleRoot;           // Merkle树根
    signal input nullifierHash;        // 防重复投票的nullifier
    signal input electionId;           // 选举ID
    signal input totalVoteCost;        // 总投票成本
    signal input remainingCredits;     // 剩余声誉积分
    signal input voteCommitments[maxCandidates]; // 投票承诺数组
    
    // 私有输入
    signal private input identity;      // 选民身份
    signal private input identityNullifier; // 身份nullifier
    signal private input merkleProof[levels]; // Merkle证明
    signal private input merkleIndices[levels]; // Merkle路径索引
    signal private input voiceCredits; // 原始声誉积分
    signal private input votes[maxCandidates]; // 对每个候选人的投票
    signal private input nonce;        // 随机数
    
    // 输出
    signal output validProof;
    
    // 组件实例化
    component merkleTree = MerkleTreeInclusionProof(levels);
    component poseidonHasher[maxCandidates + 3];
    component rangeChecks[maxCandidates + 2];
    component quadraticCostCalculator = QuadraticCostCalculator(maxCandidates, maxVoteWeight);
    component bitwiseChecks[maxCandidates];
    
    // 1. 验证身份在Merkle树中
    component identityHasher = Poseidon(2);
    identityHasher.inputs[0] <== identity;
    identityHasher.inputs[1] <== voiceCredits;
    
    merkleTree.leaf <== identityHasher.out;
    merkleTree.root <== merkleRoot;
    for (var i = 0; i < levels; i++) {
        merkleTree.pathElements[i] <== merkleProof[i];
        merkleTree.pathIndices[i] <== merkleIndices[i];
    }
    
    // 2. 验证nullifier正确性
    component nullifierHasher = Poseidon(3);
    nullifierHasher.inputs[0] <== identity;
    nullifierHasher.inputs[1] <== identityNullifier;
    nullifierHasher.inputs[2] <== electionId;
    nullifierHash === nullifierHasher.out;
    
    // 3. 范围检查：确保所有投票都在有效范围内
    for (var i = 0; i < maxCandidates; i++) {
        rangeChecks[i] = LessEqThan(8); // 支持最大255票
        rangeChecks[i].in[0] <== votes[i];
        rangeChecks[i].in[1] <== maxVoteWeight;
        rangeChecks[i].out === 1;
        
        // 确保投票为非负数
        bitwiseChecks[i] = Num2Bits(8);
        bitwiseChecks[i].in <== votes[i];
    }
    
    // 4. 计算二次方投票成本
    quadraticCostCalculator.votes <== votes;
    quadraticCostCalculator.totalCost ==> totalVoteCost;
    
    // 5. 验证声誉积分充足性
    rangeChecks[maxCandidates] = LessEqThan(32);
    rangeChecks[maxCandidates].in[0] <== totalVoteCost;
    rangeChecks[maxCandidates].in[1] <== voiceCredits;
    rangeChecks[maxCandidates].out === 1;
    
    // 6. 验证剩余积分计算正确性
    remainingCredits === voiceCredits - totalVoteCost;
    rangeChecks[maxCandidates + 1] = LessEqThan(32);
    rangeChecks[maxCandidates + 1].in[0] <== 0;
    rangeChecks[maxCandidates + 1].in[1] <== remainingCredits;
    rangeChecks[maxCandidates + 1].out === 1;
    
    // 7. 生成投票承诺
    for (var i = 0; i < maxCandidates; i++) {
        poseidonHasher[i] = Poseidon(4);
        poseidonHasher[i].inputs[0] <== votes[i];
        poseidonHasher[i].inputs[1] <== identity;
        poseidonHasher[i].inputs[2] <== nonce;
        poseidonHasher[i].inputs[3] <== i; // 候选人索引
        voteCommitments[i] === poseidonHasher[i].out;
    }
    
    // 8. 防止空投票（至少投一票）
    component isZeroCheck[maxCandidates];
    component orGate = OR();
    var hasVote = 0;
    for (var i = 0; i < maxCandidates; i++) {
        isZeroCheck[i] = IsZero();
        isZeroCheck[i].in <== votes[i];
        hasVote += (1 - isZeroCheck[i].out);
    }
    component hasVoteCheck = GreaterThan(8);
    hasVoteCheck.in[0] <== hasVote;
    hasVoteCheck.in[1] <== 0;
    hasVoteCheck.out === 1;
    
    // 9. 生成最终有效性证明
    validProof <== 1;
}

// 二次方成本计算器
template QuadraticCostCalculator(maxCandidates, maxVoteWeight) {
    signal input votes[maxCandidates];
    signal output totalCost;
    
    component squares[maxCandidates];
    var sum = 0;
    
    for (var i = 0; i < maxCandidates; i++) {
        squares[i] = Square();
        squares[i].in <== votes[i];
        sum += squares[i].out;
    }
    
    totalCost <== sum;
}

// 平方计算组件
template Square() {
    signal input in;
    signal output out;
    out <== in * in;
}

// Merkle树包含证明
template MerkleTreeInclusionProof(levels) {
    signal input leaf;
    signal input root;
    signal input pathElements[levels];
    signal input pathIndices[levels];
    
    component hashers[levels];
    component mux[levels];
    
    signal levelHashes[levels + 1];
    levelHashes[0] <== leaf;
    
    for (var i = 0; i < levels; i++) {
        pathIndices[i] * (1 - pathIndices[i]) === 0;
        
        hashers[i] = Poseidon(2);
        mux[i] = MultiMux1(2);
        
        mux[i].c[0][0] <== levelHashes[i];
        mux[i].c[0][1] <== pathElements[i];
        mux[i].c[1][0] <== pathElements[i];
        mux[i].c[1][1] <== levelHashes[i];
        
        mux[i].s <== pathIndices[i];
        
        hashers[i].inputs[0] <== mux[i].out[0];
        hashers[i].inputs[1] <== mux[i].out[1];
        
        levelHashes[i + 1] <== hashers[i].out;
    }
    
    root === levelHashes[levels];
}

// OR门实现
template OR() {
    signal input a;
    signal input b;
    signal output out;
    
    out <== a + b - a * b;
}

// 主组件
component main = AdvancedQVVote(16, 5, 100);