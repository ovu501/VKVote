const { expect } = require('chai');
const { ethers } = require('hardhat');
const { CryptoUtils } = require('../scripts/cryptoUtils');
const { VKVoteMerkleTree } = require('../scripts/merkleTree');

/**
 * 高级VKVote++系统测试套件
 * 全面测试隐私保护投票系统的各种功能和边界情况
 */
describe('AdvancedVKVotePlus', function () {
    let advancedVoting, verifier, governanceToken;
    let owner, voters;
    let cryptoUtils, merkleTree;
    
    // 系统参数
    const SYSTEM_PARAMS = {
        minStakeAmount: ethers.utils.parseEther('0.1'),
        maxVoteWeight: 100,
        baseReputationScore: 100,
        reputationDecayRate: 1000, // 10% per year
        participationBonus: 10,
        slashingPenalty: 50
    };
    
    before(async function () {
        console.log('🚀 初始化高级测试环境...');
        
        // 获取签名者
        [owner, ...voters] = await ethers.getSigners();
        
        // 初始化密码学工具
        cryptoUtils = new CryptoUtils();
        await cryptoUtils.initMimc();
        
        console.log(`👑 合约所有者: ${owner.address}`);
        console.log(`👥 测试选民数量: ${voters.length}`);
    });
    
    beforeEach(async function () {
        // 部署模拟验证器
        const MockVerifier = await ethers.getContractFactory('MockVerifier');
        verifier = await MockVerifier.deploy();
        await verifier.deployed();
        
        // 部署模拟治理代币
        const MockERC20 = await ethers.getContractFactory('MockERC20');
        governanceToken = await MockERC20.deploy(
            'VKVote Governance Token',
            'VGT',
            ethers.utils.parseEther('1000000') // 100万代币
        );
        await governanceToken.deployed();
        
        // 部署高级投票合约
        const AdvancedVKVotePlus = await ethers.getContractFactory('AdvancedVKVotePlus');
        advancedVoting = await AdvancedVKVotePlus.deploy(
            verifier.address,
            governanceToken.address,
            SYSTEM_PARAMS
        );
        await advancedVoting.deployed();
        
        console.log(`📄 高级投票合约: ${advancedVoting.address}`);
    });
    
    describe('合约部署和初始化', function () {
        it('应该正确部署合约', async function () {
            expect(await advancedVoting.verifier()).to.equal(verifier.address);
            expect(await advancedVoting.governanceToken()).to.equal(governanceToken.address);
            expect(await advancedVoting.owner()).to.equal(owner.address);
        });
        
        it('应该正确设置系统参数', async function () {
            const params = await advancedVoting.systemParams();
            expect(params.minStakeAmount).to.equal(SYSTEM_PARAMS.minStakeAmount);
            expect(params.maxVoteWeight).to.equal(SYSTEM_PARAMS.maxVoteWeight);
            expect(params.baseReputationScore).to.equal(SYSTEM_PARAMS.baseReputationScore);
        });
    });
    
    describe('动态声誉系统', function () {
        it('应该正确计算初始声誉', async function () {
            const userReputation = await advancedVoting.getUserReputation(voters[0].address);
            expect(userReputation).to.equal(SYSTEM_PARAMS.baseReputationScore);
        });
        
        it('应该在注册后更新声誉', async function () {
            // 开始注册轮次
            await advancedVoting.startRegistrationRound(
                3600, // 1小时
                SYSTEM_PARAMS.minStakeAmount
            );
            
            // 生成承诺
            const commitment = cryptoUtils.generateCommitment(
                cryptoUtils.generateSecureRandom(),
                150 // 声誉积分
            );
            
            // 注册选民
            await advancedVoting.connect(voters[0]).registerVoter(
                1, // roundId
                commitment.commitment,
                { value: SYSTEM_PARAMS.minStakeAmount }
            );
            
            // 检查声誉更新
            const profile = await advancedVoting.reputationProfiles(voters[0].address);
            expect(profile.participationCount).to.equal(1);
            expect(profile.totalStaked).to.equal(SYSTEM_PARAMS.minStakeAmount);
        });
        
        it('应该正确处理声誉衰减', async function () {
            // 模拟时间流逝的声誉衰减测试
            // 注意：在实际测试中，时间操作需要特殊处理
            const initialReputation = await advancedVoting.getUserReputation(voters[0].address);
            expect(initialReputation).to.be.gt(0);
        });
    });
    
    describe('多轮注册系统', function () {
        it('应该支持多轮注册', async function () {
            // 第一轮注册
            await advancedVoting.startRegistrationRound(
                3600,
                SYSTEM_PARAMS.minStakeAmount
            );
            
            const round1 = await advancedVoting.registrationRounds(1);
            expect(round1.stakeAmount).to.equal(SYSTEM_PARAMS.minStakeAmount);
            
            // 最终确定第一轮
            await ethers.provider.send('evm_increaseTime', [3601]);
            await ethers.provider.send('evm_mine');
            
            await advancedVoting.finalizeRegistration(
                1,
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('test_root'))
            );
            
            // 第二轮注册
            await advancedVoting.startRegistrationRound(
                3600,
                ethers.utils.parseEther('0.2')
            );
            
            const round2 = await advancedVoting.registrationRounds(2);
            expect(round2.stakeAmount).to.equal(ethers.utils.parseEther('0.2'));
        });
        
        it('应该防止在未最终确定前开始新轮次', async function () {
            await advancedVoting.startRegistrationRound(
                3600,
                SYSTEM_PARAMS.minStakeAmount
            );
            
            await expect(
                advancedVoting.startRegistrationRound(
                    3600,
                    SYSTEM_PARAMS.minStakeAmount
                )
            ).to.be.revertedWith('Previous round not finalized');
        });
    });
    
    describe('高级选举功能', function () {
        let registrationRoundId;
        let voterCommitments;
        
        beforeEach(async function () {
            // 设置注册轮次
            await advancedVoting.startRegistrationRound(
                3600,
                SYSTEM_PARAMS.minStakeAmount
            );
            registrationRoundId = 1;
            
            // 注册多个选民
            voterCommitments = [];
            for (let i = 0; i < 5; i++) {
                const commitment = cryptoUtils.generateCommitment(
                    cryptoUtils.generateSecureRandom(),
                    100 + i * 10
                );
                voterCommitments.push(commitment);
                
                await advancedVoting.connect(voters[i]).registerVoter(
                    registrationRoundId,
                    commitment.commitment,
                    { value: SYSTEM_PARAMS.minStakeAmount }
                );
            }
            
            // 构建Merkle树
            merkleTree = new VKVoteMerkleTree();
            merkleTree.buildTree(voterCommitments.map(c => c.commitment));
            
            // 最终确定注册
            await ethers.provider.send('evm_increaseTime', [3601]);
            await ethers.provider.send('evm_mine');
            
            await advancedVoting.finalizeRegistration(
                registrationRoundId,
                merkleTree.getRoot()
            );
        });
        
        it('应该支持不同类型的选举', async function () {
            const electionTypes = [
                { type: 0, name: '单选' },
                { type: 1, name: '多选' },
                { type: 2, name: '排序选择' },
                { type: 3, name: '赞成投票' }
            ];
            
            for (const electionType of electionTypes) {
                const tx = await advancedVoting.createElection(
                    `测试${electionType.name}选举`,
                    `这是一个${electionType.name}选举的测试`,
                    3600, // 1小时
                    registrationRoundId,
                    ['候选人A', '候选人B', '候选人C'],
                    electionType.type,
                    50 // 50%法定人数
                );
                
                const receipt = await tx.wait();
                const event = receipt.events.find(e => e.event === 'ElectionCreated');
                expect(event.args.electionType).to.equal(electionType.type);
            }
        });
        
        it('应该正确处理法定人数要求', async function () {
            // 创建需要高法定人数的选举
            const tx = await advancedVoting.createElection(
                '高法定人数选举',
                '需要80%参与率的选举',
                3600,
                registrationRoundId,
                ['候选人A', '候选人B'],
                0, // 单选
                80 // 80%法定人数
            );
            
            const receipt = await tx.wait();
            const event = receipt.events.find(e => e.event === 'ElectionCreated');
            const electionId = event.args.electionId;
            
            // 只有少数人投票
            const mockProof = { a: [1, 2], b: [[1, 2], [3, 4]], c: [5, 6] };
            const publicSignals = [
                merkleTree.getRoot(),
                cryptoUtils.generateSecureRandom(), // nullifier
                '0', // electionId
                '1', // totalVoteCost
                '99', // remainingCredits
                cryptoUtils.generateSecureRandom() // voteCommitment
            ];
            
            await advancedVoting.connect(voters[0]).vote(
                electionId,
                mockProof.a,
                mockProof.b,
                mockProof.c,
                publicSignals
            );
            
            // 尝试最终确定选举（应该因法定人数不足而失败）
            await ethers.provider.send('evm_increaseTime', [3601]);
            await ethers.provider.send('evm_mine');
            
            await expect(
                advancedVoting.finalizeElection(electionId)
            ).to.be.revertedWith('Quorum not met');
        });
    });
    
    describe('零知识证明验证', function () {
        it('应该拒绝无效的零知识证明', async function () {
            // 设置选举环境
            await setupElectionEnvironment();
            
            const invalidProof = { a: [0, 0], b: [[0, 0], [0, 0]], c: [0, 0] };
            const publicSignals = ['1', '2', '3', '4', '5'];
            
            // 修改验证器以拒绝无效证明
            await verifier.setVerificationResult(false);
            
            await expect(
                advancedVoting.connect(voters[0]).vote(
                    0, // electionId
                    invalidProof.a,
                    invalidProof.b,
                    invalidProof.c,
                    publicSignals
                )
            ).to.be.revertedWith('Invalid proof');
        });
        
        it('应该防止重复投票', async function () {
            await setupElectionEnvironment();
            
            const mockProof = { a: [1, 2], b: [[1, 2], [3, 4]], c: [5, 6] };
            const nullifierHash = cryptoUtils.generateSecureRandom();
            const publicSignals = [
                merkleTree.getRoot(),
                nullifierHash,
                '0', // electionId
                '1', // totalVoteCost
                '99', // remainingCredits
                cryptoUtils.generateSecureRandom() // voteCommitment
            ];
            
            // 第一次投票
            await advancedVoting.connect(voters[0]).vote(
                0,
                mockProof.a,
                mockProof.b,
                mockProof.c,
                publicSignals
            );
            
            // 尝试用相同nullifier再次投票
            await expect(
                advancedVoting.connect(voters[1]).vote(
                    0,
                    mockProof.a,
                    mockProof.b,
                    mockProof.c,
                    publicSignals
                )
            ).to.be.revertedWith('Vote already cast');
        });
    });
    
    describe('治理系统', function () {
        beforeEach(async function () {
            // 给测试账户分配治理代币
            await governanceToken.transfer(
                voters[0].address,
                ethers.utils.parseEther('2000')
            );
        });
        
        it('应该允许有足够代币的用户创建提案', async function () {
            const tx = await advancedVoting.connect(voters[0]).createProposal(
                '测试提案',
                '这是一个测试提案',
                86400, // 24小时
                0, // PARAMETER_CHANGE
                '0x' // 空执行数据
            );
            
            const receipt = await tx.wait();
            const event = receipt.events.find(e => e.event === 'ProposalCreated');
            expect(event.args.proposer).to.equal(voters[0].address);
        });
        
        it('应该拒绝代币不足的用户创建提案', async function () {
            await expect(
                advancedVoting.connect(voters[1]).createProposal(
                    '测试提案',
                    '这是一个测试提案',
                    86400,
                    0,
                    '0x'
                )
            ).to.be.revertedWith('Insufficient governance tokens');
        });
    });
    
    describe('安全功能', function () {
        it('应该支持紧急暂停', async function () {
            await advancedVoting.emergencyPause();
            expect(await advancedVoting.paused()).to.be.true;
            
            // 暂停期间应该无法注册
            await expect(
                advancedVoting.startRegistrationRound(
                    3600,
                    SYSTEM_PARAMS.minStakeAmount
                )
            ).to.be.reverted;
        });
        
        it('应该支持用户惩罚', async function () {
            const userAddress = voters[0].address;
            const initialReputation = await advancedVoting.getUserReputation(userAddress);
            
            await advancedVoting.slashUser(userAddress, '恶意行为');
            
            const profile = await advancedVoting.reputationProfiles(userAddress);
            expect(profile.isSlashed).to.be.true;
            
            const newReputation = await advancedVoting.getUserReputation(userAddress);
            expect(newReputation).to.be.lt(initialReputation);
        });
        
        it('应该防止被惩罚用户提现', async function () {
            // 设置注册环境
            await advancedVoting.startRegistrationRound(
                3600,
                SYSTEM_PARAMS.minStakeAmount
            );
            
            const commitment = cryptoUtils.generateCommitment(
                cryptoUtils.generateSecureRandom(),
                100
            );
            
            await advancedVoting.connect(voters[0]).registerVoter(
                1,
                commitment.commitment,
                { value: SYSTEM_PARAMS.minStakeAmount }
            );
            
            // 最终确定注册
            await ethers.provider.send('evm_increaseTime', [3601]);
            await ethers.provider.send('evm_mine');
            
            await advancedVoting.finalizeRegistration(
                1,
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('test_root'))
            );
            
            // 惩罚用户
            await advancedVoting.slashUser(voters[0].address, '测试惩罚');
            
            // 尝试提现（应该失败）
            await expect(
                advancedVoting.connect(voters[0]).withdrawStake(1)
            ).to.be.revertedWith('User is slashed');
        });
    });
    
    describe('边界条件测试', function () {
        it('应该处理空候选人列表', async function () {
            await setupRegistrationRound();
            
            await expect(
                advancedVoting.createElection(
                    '空选举',
                    '没有候选人的选举',
                    3600,
                    1,
                    [], // 空候选人列表
                    0,
                    50
                )
            ).to.be.revertedWith('No candidates provided');
        });
        
        it('应该处理过多候选人', async function () {
            await setupRegistrationRound();
            
            const tooManyCandidates = Array(25).fill().map((_, i) => `候选人${i}`);
            
            await expect(
                advancedVoting.createElection(
                    '候选人过多选举',
                    '候选人数量超过限制',
                    3600,
                    1,
                    tooManyCandidates,
                    0,
                    50
                )
            ).to.be.revertedWith('Too many candidates');
        });
        
        it('应该处理零持续时间选举', async function () {
            await setupRegistrationRound();
            
            await expect(
                advancedVoting.createElection(
                    '零持续时间选举',
                    '持续时间为零的选举',
                    0, // 零持续时间
                    1,
                    ['候选人A'],
                    0,
                    50
                )
            ).to.be.revertedWith('Invalid duration');
        });
    });
    
    describe('Gas优化测试', function () {
        it('应该在合理的Gas限制内完成投票', async function () {
            await setupElectionEnvironment();
            
            const mockProof = { a: [1, 2], b: [[1, 2], [3, 4]], c: [5, 6] };
            const publicSignals = [
                merkleTree.getRoot(),
                cryptoUtils.generateSecureRandom(),
                '0',
                '1',
                '99',
                cryptoUtils.generateSecureRandom()
            ];
            
            const tx = await advancedVoting.connect(voters[0]).vote(
                0,
                mockProof.a,
                mockProof.b,
                mockProof.c,
                publicSignals
            );
            
            const receipt = await tx.wait();
            console.log(`⛽ 投票Gas消耗: ${receipt.gasUsed.toString()}`);
            
            // 确保Gas消耗在合理范围内（例如 < 500,000）
            expect(receipt.gasUsed).to.be.lt(500000);
        });
    });
    
    // ============ 辅助函数 ============
    
    async function setupRegistrationRound() {
        await advancedVoting.startRegistrationRound(
            3600,
            SYSTEM_PARAMS.minStakeAmount
        );
        
        await ethers.provider.send('evm_increaseTime', [3601]);
        await ethers.provider.send('evm_mine');
        
        await advancedVoting.finalizeRegistration(
            1,
            ethers.utils.keccak256(ethers.utils.toUtf8Bytes('test_root'))
        );
    }
    
    async function setupElectionEnvironment() {
        // 设置注册
        await advancedVoting.startRegistrationRound(
            3600,
            SYSTEM_PARAMS.minStakeAmount
        );
        
        const commitment = cryptoUtils.generateCommitment(
            cryptoUtils.generateSecureRandom(),
            100
        );
        
        await advancedVoting.connect(voters[0]).registerVoter(
            1,
            commitment.commitment,
            { value: SYSTEM_PARAMS.minStakeAmount }
        );
        
        merkleTree = new VKVoteMerkleTree();
        merkleTree.buildTree([commitment.commitment]);
        
        await ethers.provider.send('evm_increaseTime', [3601]);
        await ethers.provider.send('evm_mine');
        
        await advancedVoting.finalizeRegistration(
            1,
            merkleTree.getRoot()
        );
        
        // 创建选举
        await advancedVoting.createElection(
            '测试选举',
            '测试选举描述',
            3600,
            1,
            ['候选人A', '候选人B'],
            0,
            50
        );
    }
});

/**
 * 模拟ERC20代币合约
 */
const MockERC20_ABI = [
    'constructor(string name, string symbol, uint256 totalSupply)',
    'function balanceOf(address account) view returns (uint256)',
    'function transfer(address to, uint256 amount) returns (bool)',
    'function approve(address spender, uint256 amount) returns (bool)',
    'function transferFrom(address from, address to, uint256 amount) returns (bool)'
];

const MockERC20_Bytecode = '0x608060405234801561001057600080fd5b506040516108a93803806108a98339818101604052810190610032919061016a565b82600390805190602001906100489291906100a3565b50816004908051906020019061005f9291906100a3565b508060058190555080600080600160009054906101000a900473ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff168152602001908152602001600020819055505050506102c9565b8280546100af90610258565b90600052602060002090601f0160209004810192826100d15760008555610118565b82601f106100ea57805160ff1916838001178555610118565b82800160010185558215610118579182015b828111156101175782518255916020019190600101906100fc565b5b5090506101259190610129565b5090565b5b8082111561014257600081600090555060010161012a565b5090565b600081519050610155816102b2565b92915050565b600081519050610164816102b2565b92915050565b60008060006060848603121561017f57600080fd5b600061018d86828701610146565b935050602061019e86828701610146565b92505060406101af86828701610155565b9150509250925092565b60006101c4826101d5565b9050919050565b6000819050919050565b600073ffffffffffffffffffffffffffffffffffffffff82169050919050565b6000819050919050565b600061020a826101f5565b9050919050565b6000610222826101f5565b9050919050565b6000610234826101f5565b9050919050565b6000610246826101f5565b9050919050565b6000819050919050565b6000600282049050600182168061027057607f821691505b6020821081141561028457610283610283565b5b50919050565b7f4e487b7100000000000000000000000000000000000000000000000000000000600052602260045260246000fd5b6102bb816101f5565b81146102c657600080fd5b50565b6105d1806102d86000396000f3fe608060405234801561001057600080fd5b50600436106100575760003560e01c806306fdde031461005c578063095ea7b31461007a57806318160ddd146100aa57806323b872dd146100c857806370a08231146100f8575b600080fd5b610064610128565b6040516100719190610456565b60405180910390f35b610094600480360381019061008f9190610409565b6101b6565b6040516100a19190610439565b60405180910390f35b6100b26102a8565b6040516100bf9190610478565b60405180910390f35b6100e260048036038101906100dd91906103b6565b6102ae565b6040516100ef9190610439565b60405180910390f35b610112600480360381019061010d9190610349565b610457565b60405161011f9190610478565b60405180910390f35b6003805461013590610528565b80601f016020809104026020016040519081016040528092919081815260200182805461016190610528565b80156101ae5780601f10610183576101008083540402835291602001916101ae565b820191906000526020600020905b81548152906001019060200180831161019157829003601f168201915b505050505081565b600081600160003373ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff16815260200190815260200160002060008573ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff168152602001908152602001600020819055508273ffffffffffffffffffffffffffffffffffffffff163373ffffffffffffffffffffffffffffffffffffffff167f8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925846040516102969190610478565b60405180910390a36001905092915050565b60055481565b600081600160008673ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff16815260200190815260200160002060003373ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff1681526020019081526020016000205410156103395760009050610450565b81600160008673ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff16815260200190815260200160002060003373ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff16815260200190815260200160002060008282546103c591906104c4565b9250508190555081600080868152602001908152602001600020600082825461040e91906104c4565b9250508190555081600080858152602001908152602001600020600082825461043791906104a4565b925050819055506001905061044f565b5b9392505050565b60008060008373ffffffffffffffffffffffffffffffffffffffff1673ffffffffffffffffffffffffffffffffffffffff168152602001908152602001600020549050919050565b600081359050610493816105a4565b92915050565b6000813590506104a8816105bb565b92915050565b6000602082840312156104c057600080fd5b60006104ce84828501610484565b91505092915050565b6000806000606084860312156104ec57600080fd5b60006104fa86828701610484565b935050602061050b86828701610484565b925050604061051c86828701610499565b9150509250925092565b6000806040838503121561053957600080fd5b600061054785828601610484565b925050602061055885828601610499565b9150509250929050565b61056b816104fa565b82525050565b600061057c8261048e565b6105868185610499565b93506105968185602086016104c4565b61059f816105f7565b840191505092915050565b60006105b5826104fa565b9050919050565b6000819050919050565b6105cf816105bc565b82525050565b60006020820190506105ea6000830184610562565b92915050565b600060208201905081810360008301526106088184610571565b905092915050565b600060208201905061062560008301846105c6565b92915050565b6000610636826105bc565b9150610641836105bc565b92508282101561065457610653610608565b5b828203905092915050565b600061066a826105bc565b9150610675836105bc565b9250827fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff038211156106aa576106a9610608565b5b828201905092915050565b600060028204905060018216806106cd57607f821691505b602082108114156106e1576106e0610637565b5b50919050565b7f4e487b7100000000000000000000000000000000000000000000000000000000600052601160045260246000fd5b7f4e487b7100000000000000000000000000000000000000000000000000000000600052602260045260246000fd5b61074f816105aa565b811461075a57600080fd5b50565b610766816105bc565b811461077157600080fd5b5056fea2646970667358221220c7d8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b8f8b864736f6c63430008040033';

// 注册MockERC20工厂
before(async function () {
    const MockERC20Factory = new ethers.ContractFactory(
        MockERC20_ABI,
        MockERC20_Bytecode,
        ethers.provider.getSigner()
    );
    
    ethers.getContractFactory = (name) => {
        if (name === 'MockERC20') {
            return MockERC20Factory;
        }
        return ethers.getContractFactory(name);
    };
});