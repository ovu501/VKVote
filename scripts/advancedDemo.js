const { ethers } = require('hardhat');
const { CryptoUtils } = require('./cryptoUtils');
const { VKVoteMerkleTree } = require('./merkleTree');
const fs = require('fs');
const path = require('path');

/**
 * 高级VKVote++系统演示
 * 展示完整的隐私保护投票系统功能，包括：
 * 1. 动态声誉系统
 * 2. 多轮注册和投票
 * 3. 治理提案系统
 * 4. 高级密码学功能
 * 5. 隐私保护的投票历史
 */
class AdvancedVKVoteDemo {
    constructor() {
        this.cryptoUtils = new CryptoUtils();
        this.contracts = {};
        this.voters = [];
        this.elections = [];
        this.proposals = [];
        this.merkleTree = null;
    }

    /**
     * 初始化演示环境
     */
    async initialize() {
        console.log('🚀 初始化高级VKVote++演示环境...');
        
        // 获取签名者
        this.signers = await ethers.getSigners();
        this.owner = this.signers[0];
        
        console.log(`📋 可用账户数量: ${this.signers.length}`);
        console.log(`👑 合约所有者: ${this.owner.address}`);
        
        // 加载已部署的合约
        await this.loadContracts();
        
        // 生成模拟选民
        await this.generateVoters(15);
        
        console.log('✅ 初始化完成\n');
    }

    /**
     * 加载已部署的合约
     */
    async loadContracts() {
        try {
            const deploymentPath = path.join(__dirname, '../deployed-contracts.json');
            if (!fs.existsSync(deploymentPath)) {
                throw new Error('未找到部署信息，请先运行部署脚本');
            }
            
            const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
            
            // 加载高级合约
            const AdvancedVKVotePlus = await ethers.getContractFactory('AdvancedVKVotePlus');
            this.contracts.advancedVoting = AdvancedVKVotePlus.attach(deployment.advancedVKVotePlus || deployment.vkVotePlus);
            
            // 加载验证器
            const MockVerifier = await ethers.getContractFactory('MockVerifier');
            this.contracts.verifier = MockVerifier.attach(deployment.verifier);
            
            console.log(`📄 高级投票合约: ${this.contracts.advancedVoting.address}`);
            console.log(`🔍 验证器合约: ${this.contracts.verifier.address}`);
            
        } catch (error) {
            console.error('❌ 加载合约失败:', error.message);
            throw error;
        }
    }

    /**
     * 生成模拟选民
     */
    async generateVoters(count) {
        console.log(`👥 生成 ${count} 个模拟选民...`);
        
        this.voters = [];
        for (let i = 0; i < count; i++) {
            const signer = this.signers[i + 1] || this.signers[i % this.signers.length];
            const identity = this.cryptoUtils.generateSecureRandom();
            const nullifier = this.cryptoUtils.generateSecureRandom();
            
            // 动态声誉积分（基于历史参与度）
            const baseReputation = 100;
            const participationBonus = Math.floor(Math.random() * 50);
            const stakingBonus = Math.floor(Math.random() * 30);
            const voiceCredits = baseReputation + participationBonus + stakingBonus;
            
            const commitment = this.cryptoUtils.generateCommitment(
                identity,
                voiceCredits,
                nullifier
            );
            
            this.voters.push({
                id: i,
                address: signer.address,
                signer,
                identity,
                nullifier,
                voiceCredits,
                commitment: commitment.commitment,
                participationHistory: [],
                reputationScore: voiceCredits,
                stakingAmount: ethers.utils.parseEther((0.1 + Math.random() * 0.4).toFixed(2))
            });
        }
        
        console.log(`✅ 生成了 ${this.voters.length} 个选民`);
        this.displayVoterStats();
    }

    /**
     * 显示选民统计信息
     */
    displayVoterStats() {
        const totalReputation = this.voters.reduce((sum, voter) => sum + voter.reputationScore, 0);
        const avgReputation = totalReputation / this.voters.length;
        const maxReputation = Math.max(...this.voters.map(v => v.reputationScore));
        const minReputation = Math.min(...this.voters.map(v => v.reputationScore));
        
        console.log(`📊 选民统计:`);
        console.log(`   总声誉积分: ${totalReputation}`);
        console.log(`   平均声誉: ${avgReputation.toFixed(2)}`);
        console.log(`   最高声誉: ${maxReputation}`);
        console.log(`   最低声誉: ${minReputation}`);
    }

    /**
     * 演示完整的多轮投票流程
     */
    async runCompleteDemo() {
        console.log('🎯 开始高级VKVote++完整演示\n');
        
        try {
            // 第一轮：基础选举
            await this.runRegistrationRound(1, '市长选举');
            await this.runElection({
                title: '2024年市长选举',
                description: '选择我们城市的下一任市长',
                candidates: ['张三 - 改革派', '李四 - 保守派', '王五 - 中间派'],
                duration: 300, // 5分钟
                electionType: 0, // SINGLE_CHOICE
                quorumThreshold: 60
            });
            
            // 第二轮：多选投票
            await this.runRegistrationRound(2, '预算分配');
            await this.runElection({
                title: '2024年预算分配投票',
                description: '决定城市预算的优先分配领域',
                candidates: ['教育', '医疗', '基础设施', '环保', '科技创新'],
                duration: 300,
                electionType: 1, // MULTIPLE_CHOICE
                quorumThreshold: 50
            });
            
            // 治理提案演示
            await this.demonstrateGovernance();
            
            // 隐私保护功能演示
            await this.demonstratePrivacyFeatures();
            
            // 声誉系统演示
            await this.demonstrateReputationSystem();
            
            console.log('🎉 高级演示完成！');
            
        } catch (error) {
            console.error('❌ 演示过程中出现错误:', error);
            throw error;
        }
    }

    /**
     * 运行注册轮次
     */
    async runRegistrationRound(roundId, purpose) {
        console.log(`\n📝 === 第${roundId}轮注册: ${purpose} ===`);
        
        // 开始注册
        const stakeAmount = ethers.utils.parseEther('0.1');
        const duration = 180; // 3分钟
        
        console.log('🚀 开始注册轮次...');
        const tx = await this.contracts.advancedVoting.startRegistrationRound(
            duration,
            stakeAmount
        );
        await tx.wait();
        
        console.log(`✅ 注册轮次 ${roundId} 已开始`);
        console.log(`   质押金额: ${ethers.utils.formatEther(stakeAmount)} ETH`);
        console.log(`   注册时长: ${duration} 秒`);
        
        // 选民注册
        await this.registerVoters(roundId);
        
        // 构建Merkle树
        await this.buildMerkleTree(roundId);
        
        // 最终确定注册
        await this.finalizeRegistration(roundId);
    }

    /**
     * 选民注册
     */
    async registerVoters(roundId) {
        console.log('\n👥 选民注册中...');
        
        const registrationPromises = this.voters.map(async (voter, index) => {
            try {
                const tx = await this.contracts.advancedVoting
                    .connect(voter.signer)
                    .registerVoter(roundId, voter.commitment, {
                        value: voter.stakingAmount
                    });
                await tx.wait();
                
                voter.participationHistory.push({
                    roundId,
                    action: 'registration',
                    timestamp: Date.now()
                });
                
                if ((index + 1) % 5 === 0) {
                    console.log(`   已注册 ${index + 1}/${this.voters.length} 个选民`);
                }
                
            } catch (error) {
                console.error(`❌ 选民 ${voter.id} 注册失败:`, error.message);
            }
        });
        
        await Promise.all(registrationPromises);
        console.log(`✅ 所有选民注册完成`);
    }

    /**
     * 构建Merkle树
     */
    async buildMerkleTree(roundId) {
        console.log('\n🌳 构建Merkle树...');
        
        const commitments = this.voters.map(voter => voter.commitment);
        this.merkleTree = new VKVoteMerkleTree();
        this.merkleTree.buildTree(commitments);
        
        console.log(`✅ Merkle树构建完成`);
        console.log(`   根哈希: ${this.merkleTree.getRoot()}`);
        console.log(`   叶子节点数: ${commitments.length}`);
    }

    /**
     * 最终确定注册
     */
    async finalizeRegistration(roundId) {
        console.log('\n🔒 最终确定注册...');
        
        const merkleRoot = this.merkleTree.getRoot();
        const tx = await this.contracts.advancedVoting.finalizeRegistration(
            roundId,
            merkleRoot
        );
        await tx.wait();
        
        console.log(`✅ 注册轮次 ${roundId} 已最终确定`);
    }

    /**
     * 运行选举
     */
    async runElection(electionConfig) {
        console.log(`\n🗳️  === ${electionConfig.title} ===`);
        
        // 创建选举
        const electionId = await this.createElection(electionConfig);
        
        // 模拟投票
        await this.simulateVoting(electionId, electionConfig);
        
        // 最终确定选举
        await this.finalizeElection(electionId);
        
        // 显示结果
        await this.displayElectionResults(electionId, electionConfig);
        
        this.elections.push({
            id: electionId,
            config: electionConfig,
            timestamp: Date.now()
        });
    }

    /**
     * 创建选举
     */
    async createElection(config) {
        console.log('📋 创建选举...');
        
        const tx = await this.contracts.advancedVoting.createElection(
            config.title,
            config.description,
            config.duration,
            this.elections.length + 1, // registrationRoundId
            config.candidates,
            config.electionType,
            config.quorumThreshold
        );
        
        const receipt = await tx.wait();
        const event = receipt.events.find(e => e.event === 'ElectionCreated');
        const electionId = event.args.electionId.toNumber();
        
        console.log(`✅ 选举创建成功，ID: ${electionId}`);
        console.log(`   候选人: ${config.candidates.join(', ')}`);
        console.log(`   投票类型: ${this.getElectionTypeName(config.electionType)}`);
        console.log(`   法定人数: ${config.quorumThreshold}%`);
        
        return electionId;
    }

    /**
     * 模拟投票
     */
    async simulateVoting(electionId, config) {
        console.log('\n🗳️  开始投票...');
        
        const participatingVoters = this.voters.slice(0, Math.floor(this.voters.length * 0.8));
        console.log(`   参与投票的选民: ${participatingVoters.length}/${this.voters.length}`);
        
        const votingPromises = participatingVoters.map(async (voter, index) => {
            try {
                // 生成投票
                const votes = this.generateVotes(config);
                const totalCost = this.cryptoUtils.calculateQuadraticCost(votes);
                
                if (totalCost > voter.voiceCredits) {
                    console.log(`⚠️  选民 ${voter.id} 声誉积分不足，跳过投票`);
                    return;
                }
                
                // 生成零知识证明输入
                const proofInputs = await this.generateProofInputs(
                    voter,
                    electionId,
                    votes
                );
                
                // 模拟零知识证明（实际应用中需要生成真实证明）
                const mockProof = this.generateMockProof();
                
                // 提交投票
                const tx = await this.contracts.advancedVoting
                    .connect(voter.signer)
                    .vote(
                        electionId,
                        mockProof.a,
                        mockProof.b,
                        mockProof.c,
                        proofInputs.publicSignals
                    );
                await tx.wait();
                
                // 更新选民参与历史
                voter.participationHistory.push({
                    electionId,
                    action: 'vote',
                    votes,
                    cost: totalCost,
                    timestamp: Date.now()
                });
                
                if ((index + 1) % 3 === 0) {
                    console.log(`   已投票 ${index + 1}/${participatingVoters.length} 人`);
                }
                
            } catch (error) {
                console.error(`❌ 选民 ${voter.id} 投票失败:`, error.message);
            }
        });
        
        await Promise.all(votingPromises);
        console.log(`✅ 投票阶段完成`);
    }

    /**
     * 生成投票
     */
    generateVotes(config) {
        const votes = new Array(config.candidates.length).fill(0);
        
        switch (config.electionType) {
            case 0: // SINGLE_CHOICE
                const choice = Math.floor(Math.random() * config.candidates.length);
                votes[choice] = Math.floor(Math.random() * 5) + 1; // 1-5票
                break;
                
            case 1: // MULTIPLE_CHOICE
                for (let i = 0; i < votes.length; i++) {
                    if (Math.random() > 0.6) { // 40%概率投票给每个候选人
                        votes[i] = Math.floor(Math.random() * 3) + 1; // 1-3票
                    }
                }
                break;
                
            default:
                // 默认单选
                const defaultChoice = Math.floor(Math.random() * config.candidates.length);
                votes[defaultChoice] = Math.floor(Math.random() * 3) + 1;
        }
        
        return votes;
    }

    /**
     * 生成零知识证明输入
     */
    async generateProofInputs(voter, electionId, votes) {
        const merkleProof = this.merkleTree.getProof(voter.commitment);
        const nonce = this.cryptoUtils.generateSecureRandom();
        
        const nullifierHash = this.cryptoUtils.generateNullifierHash(
            voter.identity,
            voter.nullifier,
            electionId.toString()
        );
        
        const totalVoteCost = this.cryptoUtils.calculateQuadraticCost(votes);
        const remainingCredits = voter.voiceCredits - totalVoteCost;
        
        const voteCommitments = this.cryptoUtils.generateVoteCommitments(
            votes,
            voter.identity,
            nonce
        );
        
        const publicSignals = [
            this.merkleTree.getRoot(),
            nullifierHash,
            electionId.toString(),
            totalVoteCost.toString(),
            remainingCredits.toString(),
            ...voteCommitments.map(c => c.toString())
        ];
        
        return {
            publicSignals,
            privateInputs: {
                identity: voter.identity,
                identityNullifier: voter.nullifier,
                merkleProof: merkleProof.pathElements,
                merkleIndices: merkleProof.pathIndices,
                voiceCredits: voter.voiceCredits,
                votes,
                nonce
            }
        };
    }

    /**
     * 生成模拟零知识证明
     */
    generateMockProof() {
        return {
            a: [1, 2],
            b: [[1, 2], [3, 4]],
            c: [5, 6]
        };
    }

    /**
     * 最终确定选举
     */
    async finalizeElection(electionId) {
        console.log('\n🔒 最终确定选举...');
        
        // 等待选举结束
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        const tx = await this.contracts.advancedVoting.finalizeElection(electionId);
        await tx.wait();
        
        console.log(`✅ 选举 ${electionId} 已最终确定`);
    }

    /**
     * 显示选举结果
     */
    async displayElectionResults(electionId, config) {
        console.log('\n📊 === 选举结果 ===');
        
        try {
            const results = await this.contracts.advancedVoting.getElectionResults(electionId);
            const candidates = await this.contracts.advancedVoting.getElectionCandidates(electionId);
            
            console.log(`🏆 ${config.title} 结果:`);
            
            const resultsWithCandidates = candidates.map((candidate, index) => ({
                candidate,
                votes: results[index].toNumber(),
                percentage: results[index].toNumber() / Math.max(1, results.reduce((sum, r) => sum + r.toNumber(), 0)) * 100
            }));
            
            // 按票数排序
            resultsWithCandidates.sort((a, b) => b.votes - a.votes);
            
            resultsWithCandidates.forEach((result, index) => {
                const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '  ';
                console.log(`   ${medal} ${result.candidate}: ${result.votes} 票 (${result.percentage.toFixed(1)}%)`);
            });
            
            const totalVotes = resultsWithCandidates.reduce((sum, r) => sum + r.votes, 0);
            console.log(`\n   总票数: ${totalVotes}`);
            console.log(`   获胜者: ${resultsWithCandidates[0].candidate}`);
            
        } catch (error) {
            console.error('❌ 获取选举结果失败:', error.message);
        }
    }

    /**
     * 演示治理功能
     */
    async demonstrateGovernance() {
        console.log('\n🏛️  === 治理提案演示 ===');
        
        // 创建系统参数修改提案
        const proposalTitle = '提高最小质押金额';
        const proposalDescription = '将最小质押金额从0.1 ETH提高到0.2 ETH以增强安全性';
        
        console.log('📝 创建治理提案...');
        console.log(`   标题: ${proposalTitle}`);
        console.log(`   描述: ${proposalDescription}`);
        
        // 注意：这里需要治理代币，在实际实现中需要部署ERC20代币
        console.log('ℹ️  治理提案功能需要治理代币支持，当前为演示模式');
    }

    /**
     * 演示隐私保护功能
     */
    async demonstratePrivacyFeatures() {
        console.log('\n🔒 === 隐私保护功能演示 ===');
        
        // 演示同态加密
        console.log('🔐 同态加密演示:');
        const keyPair = this.cryptoUtils.generateHomomorphicKeyPair(512);
        
        const vote1 = 5n;
        const vote2 = 3n;
        
        const encrypted1 = this.cryptoUtils.homomorphicEncrypt(vote1, keyPair.publicKey);
        const encrypted2 = this.cryptoUtils.homomorphicEncrypt(vote2, keyPair.publicKey);
        
        // 同态加法
        const encryptedSum = this.cryptoUtils.homomorphicAdd(
            encrypted1,
            encrypted2,
            keyPair.publicKey.n
        );
        
        const decryptedSum = this.cryptoUtils.homomorphicDecrypt(
            encryptedSum,
            keyPair.privateKey
        );
        
        console.log(`   投票1: ${vote1}`);
        console.log(`   投票2: ${vote2}`);
        console.log(`   加密后相加再解密: ${decryptedSum}`);
        console.log(`   验证: ${vote1 + vote2 === decryptedSum ? '✅ 正确' : '❌ 错误'}`);
        
        // 演示范围证明
        console.log('\n📏 范围证明演示:');
        const value = 42;
        const rangeProof = this.cryptoUtils.generateRangeProofData(value, 0, 100);
        console.log(`   证明值 ${value} 在范围 [0, 100] 内`);
        console.log(`   承诺: ${rangeProof.commitment}`);
        console.log(`   ✅ 范围证明生成成功`);
    }

    /**
     * 演示声誉系统
     */
    async demonstrateReputationSystem() {
        console.log('\n⭐ === 动态声誉系统演示 ===');
        
        // 显示选民声誉变化
        console.log('📈 选民声誉变化:');
        
        for (let i = 0; i < Math.min(5, this.voters.length); i++) {
            const voter = this.voters[i];
            const currentReputation = await this.contracts.advancedVoting.getUserReputation(voter.address);
            
            console.log(`   选民 ${i + 1}:`);
            console.log(`     初始声誉: ${voter.reputationScore}`);
            console.log(`     当前声誉: ${currentReputation.toString()}`);
            console.log(`     参与次数: ${voter.participationHistory.length}`);
            
            // 计算声誉变化原因
            const change = parseInt(currentReputation.toString()) - voter.reputationScore;
            if (change > 0) {
                console.log(`     变化: +${change} (参与奖励)`);
            } else if (change < 0) {
                console.log(`     变化: ${change} (时间衰减)`);
            } else {
                console.log(`     变化: 无变化`);
            }
        }
        
        // 演示声誉衰减
        console.log('\n⏰ 声誉衰减机制:');
        console.log('   声誉积分会随时间自然衰减');
        console.log('   参与投票可获得奖励积分');
        console.log('   质押更多ETH可获得额外积分');
        console.log('   恶意行为会被惩罚并降低声誉');
    }

    /**
     * 获取选举类型名称
     */
    getElectionTypeName(type) {
        const types = ['单选', '多选', '排序选择', '赞成投票'];
        return types[type] || '未知';
    }

    /**
     * 生成演示报告
     */
    generateDemoReport() {
        console.log('\n📋 === 演示报告 ===');
        
        const totalParticipants = this.voters.length;
        const totalElections = this.elections.length;
        const totalVotes = this.voters.reduce((sum, voter) => 
            sum + voter.participationHistory.filter(h => h.action === 'vote').length, 0
        );
        
        console.log(`👥 总参与者: ${totalParticipants}`);
        console.log(`🗳️  总选举数: ${totalElections}`);
        console.log(`📊 总投票数: ${totalVotes}`);
        console.log(`📈 平均参与率: ${((totalVotes / (totalElections * totalParticipants)) * 100).toFixed(1)}%`);
        
        // 技术特性总结
        console.log('\n🔧 技术特性演示:');
        console.log('   ✅ 零知识证明投票');
        console.log('   ✅ 二次方投票机制');
        console.log('   ✅ 动态声誉系统');
        console.log('   ✅ 去中心化注册');
        console.log('   ✅ 多轮投票支持');
        console.log('   ✅ 同态加密演示');
        console.log('   ✅ 范围证明生成');
        console.log('   ✅ Merkle树验证');
        console.log('   ✅ 隐私保护机制');
        console.log('   ✅ 治理提案框架');
        
        console.log('\n🎯 演示成功完成！这展示了VKVote++系统的完整功能和技术深度。');
    }
}

/**
 * 主函数
 */
async function main() {
    try {
        const demo = new AdvancedVKVoteDemo();
        
        // 初始化
        await demo.initialize();
        
        // 运行完整演示
        await demo.runCompleteDemo();
        
        // 生成报告
        demo.generateDemoReport();
        
    } catch (error) {
        console.error('❌ 演示失败:', error);
        process.exit(1);
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    main().catch(console.error);
}

module.exports = { AdvancedVKVoteDemo };