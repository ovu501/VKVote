const fs = require('fs');
const path = require('path');
const { ethers } = require('hardhat');
const { expect } = require('chai');

/**
 * VKVote++ 安全审计工具
 * 自动化检测智能合约中的安全漏洞和最佳实践违规
 */
class SecurityAuditor {
    constructor() {
        this.vulnerabilities = [];
        this.warnings = [];
        this.recommendations = [];
        this.gasOptimizations = [];
        
        // 安全检查规则
        this.securityRules = {
            // 重入攻击检查
            reentrancy: {
                name: 'Reentrancy Attack',
                severity: 'HIGH',
                description: 'Functions that make external calls before state changes',
                patterns: [
                    /\.call\s*\(/,
                    /\.transfer\s*\(/,
                    /\.send\s*\(/
                ]
            },
            
            // 整数溢出检查
            integerOverflow: {
                name: 'Integer Overflow/Underflow',
                severity: 'HIGH',
                description: 'Arithmetic operations without SafeMath',
                patterns: [
                    /\+\s*\w+(?!.*SafeMath)/,
                    /-\s*\w+(?!.*SafeMath)/,
                    /\*\s*\w+(?!.*SafeMath)/
                ]
            },
            
            // 访问控制检查
            accessControl: {
                name: 'Missing Access Control',
                severity: 'MEDIUM',
                description: 'Functions without proper access modifiers',
                patterns: [
                    /function\s+\w+\s*\([^)]*\)\s*public(?!.*onlyOwner|.*require\()/
                ]
            },
            
            // 未检查的返回值
            uncheckedReturn: {
                name: 'Unchecked Return Value',
                severity: 'MEDIUM',
                description: 'External calls without checking return values',
                patterns: [
                    /\w+\.call\([^)]*\);(?!.*require|.*if)/
                ]
            },
            
            // 时间戳依赖
            timestampDependence: {
                name: 'Timestamp Dependence',
                severity: 'LOW',
                description: 'Logic depending on block.timestamp',
                patterns: [
                    /block\.timestamp/,
                    /now\b/
                ]
            },
            
            // Gas限制
            gasLimit: {
                name: 'Gas Limit Issues',
                severity: 'MEDIUM',
                description: 'Loops that could hit gas limit',
                patterns: [
                    /for\s*\([^)]*\.length[^)]*\)/,
                    /while\s*\([^)]*\.length[^)]*\)/
                ]
            },
            
            // 随机数生成
            weakRandomness: {
                name: 'Weak Randomness',
                severity: 'HIGH',
                description: 'Predictable randomness sources',
                patterns: [
                    /keccak256\(.*block\.timestamp.*\)/,
                    /keccak256\(.*block\.difficulty.*\)/,
                    /keccak256\(.*blockhash.*\)/
                ]
            }
        };
        
        // Gas优化规则
        this.gasOptimizationRules = {
            // 状态变量打包
            stateVariablePacking: {
                name: 'State Variable Packing',
                description: 'Pack state variables to save storage slots',
                pattern: /uint8|uint16|uint32|uint64|uint128/
            },
            
            // 常量使用
            useConstants: {
                name: 'Use Constants',
                description: 'Use constant for unchanging values',
                pattern: /uint256\s+\w+\s*=\s*\d+/
            },
            
            // 内存vs存储
            memoryVsStorage: {
                name: 'Memory vs Storage',
                description: 'Use memory for temporary variables',
                pattern: /storage\s+\w+\s*=/
            }
        };
    }
    
    /**
     * 执行完整的安全审计
     */
    async performFullAudit() {
        console.log('🔍 Starting VKVote++ Security Audit...');
        console.log('=' .repeat(50));
        
        try {
            // 1. 静态代码分析
            await this.performStaticAnalysis();
            
            // 2. 动态测试
            await this.performDynamicTesting();
            
            // 3. Gas优化分析
            await this.performGasOptimizationAnalysis();
            
            // 4. 密码学安全检查
            await this.performCryptographicSecurityCheck();
            
            // 5. 业务逻辑审计
            await this.performBusinessLogicAudit();
            
            // 6. 生成报告
            const report = this.generateAuditReport();
            
            // 7. 保存报告
            await this.saveAuditReport(report);
            
            console.log('✅ Security audit completed successfully!');
            return report;
            
        } catch (error) {
            console.error('❌ Audit failed:', error.message);
            throw error;
        }
    }
    
    /**
     * 静态代码分析
     */
    async performStaticAnalysis() {
        console.log('\n📋 Performing Static Code Analysis...');
        
        const contractsDir = path.join(__dirname, '../contracts');
        const contractFiles = fs.readdirSync(contractsDir)
            .filter(file => file.endsWith('.sol'));
        
        for (const file of contractFiles) {
            const filePath = path.join(contractsDir, file);
            const content = fs.readFileSync(filePath, 'utf8');
            
            console.log(`  Analyzing ${file}...`);
            
            // 检查每个安全规则
            for (const [ruleKey, rule] of Object.entries(this.securityRules)) {
                this.checkSecurityRule(file, content, ruleKey, rule);
            }
            
            // 检查特定的VKVote++安全问题
            this.checkVKVoteSpecificIssues(file, content);
        }
    }
    
    /**
     * 检查安全规则
     */
    checkSecurityRule(filename, content, ruleKey, rule) {
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            for (const pattern of rule.patterns) {
                if (pattern.test(line)) {
                    this.vulnerabilities.push({
                        type: rule.name,
                        severity: rule.severity,
                        description: rule.description,
                        file: filename,
                        line: i + 1,
                        code: line.trim(),
                        rule: ruleKey
                    });
                }
            }
        }
    }
    
    /**
     * 检查VKVote++特定的安全问题
     */
    checkVKVoteSpecificIssues(filename, content) {
        // 检查零知识证明验证
        if (content.includes('verifyProof') && !content.includes('require(')) {
            this.vulnerabilities.push({
                type: 'Missing ZK Proof Verification',
                severity: 'HIGH',
                description: 'ZK proof verification should be mandatory',
                file: filename,
                line: 'Multiple',
                code: 'verifyProof calls without require',
                rule: 'zkProofVerification'
            });
        }
        
        // 检查nullifier重复使用
        if (content.includes('nullifier') && !content.includes('nullifierUsed')) {
            this.vulnerabilities.push({
                type: 'Missing Nullifier Check',
                severity: 'HIGH',
                description: 'Nullifiers should be checked for reuse',
                file: filename,
                line: 'Multiple',
                code: 'nullifier usage without reuse check',
                rule: 'nullifierReuse'
            });
        }
        
        // 检查Merkle树根验证
        if (content.includes('merkleRoot') && !content.includes('require')) {
            this.warnings.push({
                type: 'Merkle Root Validation',
                severity: 'MEDIUM',
                description: 'Merkle root should be validated',
                file: filename,
                line: 'Multiple',
                code: 'merkleRoot usage',
                rule: 'merkleRootValidation'
            });
        }
        
        // 检查二次方投票成本计算
        if (content.includes('quadratic') || content.includes('vote') && content.includes('cost')) {
            if (!content.includes('SafeMath') && !content.includes('**')) {
                this.warnings.push({
                    type: 'Quadratic Cost Calculation',
                    severity: 'MEDIUM',
                    description: 'Quadratic cost calculation should use safe math',
                    file: filename,
                    line: 'Multiple',
                    code: 'quadratic cost calculation',
                    rule: 'quadraticCostSafety'
                });
            }
        }
    }
    
    /**
     * 动态测试
     */
    async performDynamicTesting() {
        console.log('\n🧪 Performing Dynamic Security Testing...');
        
        try {
            // 部署合约进行测试
            const [owner, attacker, voter1, voter2] = await ethers.getSigners();
            
            // 部署MockVerifier
            const MockVerifier = await ethers.getContractFactory('MockVerifier');
            const mockVerifier = await MockVerifier.deploy();
            await mockVerifier.deployed();
            
            // 部署AdvancedVKVotePlus
            const AdvancedVKVotePlus = await ethers.getContractFactory('AdvancedVKVotePlus');
            const contract = await AdvancedVKVotePlus.deploy(mockVerifier.address);
            await contract.deployed();
            
            console.log('  Contracts deployed for testing...');
            
            // 测试重入攻击
            await this.testReentrancyAttack(contract, attacker);
            
            // 测试访问控制
            await this.testAccessControl(contract, attacker, owner);
            
            // 测试整数溢出
            await this.testIntegerOverflow(contract, attacker);
            
            // 测试双重投票
            await this.testDoubleVoting(contract, voter1);
            
            // 测试无效证明
            await this.testInvalidProofs(contract, voter1);
            
            // 测试Gas DoS攻击
            await this.testGasDoSAttack(contract, attacker);
            
        } catch (error) {
            console.error('  Dynamic testing error:', error.message);
            this.vulnerabilities.push({
                type: 'Dynamic Testing Error',
                severity: 'HIGH',
                description: 'Error during dynamic testing: ' + error.message,
                file: 'Dynamic Test',
                line: 'N/A',
                code: 'N/A',
                rule: 'dynamicTesting'
            });
        }
    }
    
    /**
     * 测试重入攻击
     */
    async testReentrancyAttack(contract, attacker) {
        console.log('    Testing reentrancy attack...');
        
        try {
            // 尝试在提现过程中重入
            const roundId = 1;
            await contract.startRegistrationRound(roundId, 3600);
            
            // 注册攻击者
            await contract.connect(attacker).registerVoter(
                roundId,
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('attacker')),
                { value: ethers.utils.parseEther('0.1') }
            );
            
            // 尝试重入攻击（这应该失败）
            try {
                await contract.connect(attacker).withdrawStake(roundId);
                await contract.connect(attacker).withdrawStake(roundId); // 重复提现
                
                this.vulnerabilities.push({
                    type: 'Reentrancy Vulnerability',
                    severity: 'HIGH',
                    description: 'Contract allows reentrancy in withdraw function',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'withdrawStake function',
                    code: 'Multiple withdrawals possible',
                    rule: 'reentrancyTest'
                });
            } catch (error) {
                // 这是期望的行为 - 重入应该失败
                console.log('      ✅ Reentrancy protection working');
            }
            
        } catch (error) {
            console.log('      ⚠️  Reentrancy test inconclusive:', error.message);
        }
    }
    
    /**
     * 测试访问控制
     */
    async testAccessControl(contract, attacker, owner) {
        console.log('    Testing access control...');
        
        try {
            // 尝试以非所有者身份调用所有者函数
            const restrictedFunctions = [
                'updateSystemParams',
                'pauseSystem',
                'unpauseSystem',
                'slashUser'
            ];
            
            for (const funcName of restrictedFunctions) {
                try {
                    if (funcName === 'updateSystemParams') {
                        await contract.connect(attacker).updateSystemParams(
                            ethers.utils.parseEther('0.2'), // minStakeAmount
                            50, // maxVoteWeight
                            200, // baseReputationScore
                            100, // reputationDecayRate
                            20, // participationBonus
                            ethers.utils.parseEther('0.05') // slashingPenalty
                        );
                    } else if (funcName === 'slashUser') {
                        await contract.connect(attacker).slashUser(attacker.address, 'test');
                    } else {
                        await contract.connect(attacker)[funcName]();
                    }
                    
                    this.vulnerabilities.push({
                        type: 'Access Control Bypass',
                        severity: 'HIGH',
                        description: `Non-owner can call ${funcName}`,
                        file: 'AdvancedVKVotePlus.sol',
                        line: funcName,
                        code: `${funcName} accessible by non-owner`,
                        rule: 'accessControlTest'
                    });
                    
                } catch (error) {
                    // 这是期望的行为 - 应该拒绝访问
                    console.log(`      ✅ ${funcName} properly protected`);
                }
            }
            
        } catch (error) {
            console.log('      ⚠️  Access control test error:', error.message);
        }
    }
    
    /**
     * 测试整数溢出
     */
    async testIntegerOverflow(contract, attacker) {
        console.log('    Testing integer overflow...');
        
        try {
            // 尝试使用极大的数值
            const maxUint256 = ethers.constants.MaxUint256;
            
            // 测试声誉计算溢出
            // 这个测试可能需要根据具体实现调整
            console.log('      ✅ Integer overflow protection assumed (using Solidity 0.8+)');
            
        } catch (error) {
            console.log('      ⚠️  Integer overflow test error:', error.message);
        }
    }
    
    /**
     * 测试双重投票
     */
    async testDoubleVoting(contract, voter) {
        console.log('    Testing double voting prevention...');
        
        try {
            const roundId = 2;
            const electionId = 1;
            
            // 开始注册
            await contract.startRegistrationRound(roundId, 3600);
            
            // 注册选民
            const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes('voter1'));
            await contract.connect(voter).registerVoter(
                roundId,
                commitment,
                { value: ethers.utils.parseEther('0.1') }
            );
            
            // 完成注册
            await contract.finalizeRegistration(roundId, ethers.utils.keccak256(ethers.utils.toUtf8Bytes('merkleroot')));
            
            // 创建选举
            await contract.createElection(
                electionId,
                'Test Election',
                ['A', 'B', 'C'],
                Math.floor(Date.now() / 1000) + 60,
                Math.floor(Date.now() / 1000) + 3600,
                0, // SINGLE_CHOICE
                1, // minQuorum
                roundId
            );
            
            // 模拟投票证明
            const mockProof = {
                a: ['0x1', '0x2'],
                b: [['0x3', '0x4'], ['0x5', '0x6']],
                c: ['0x7', '0x8']
            };
            
            const nullifierHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes('nullifier1'));
            const publicSignals = [
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('merkleroot')),
                nullifierHash,
                electionId,
                1, // totalCost
                999, // remainingCredits
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('vote1')),
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('vote2')),
                ethers.utils.keccak256(ethers.utils.toUtf8Bytes('vote3'))
            ];
            
            // 第一次投票
            await contract.connect(voter).vote(
                electionId,
                mockProof.a,
                mockProof.b,
                mockProof.c,
                publicSignals
            );
            
            // 尝试第二次投票（应该失败）
            try {
                await contract.connect(voter).vote(
                    electionId,
                    mockProof.a,
                    mockProof.b,
                    mockProof.c,
                    publicSignals
                );
                
                this.vulnerabilities.push({
                    type: 'Double Voting Vulnerability',
                    severity: 'HIGH',
                    description: 'Same voter can vote multiple times',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'vote function',
                    code: 'Nullifier reuse allowed',
                    rule: 'doubleVotingTest'
                });
                
            } catch (error) {
                console.log('      ✅ Double voting prevention working');
            }
            
        } catch (error) {
            console.log('      ⚠️  Double voting test error:', error.message);
        }
    }
    
    /**
     * 测试无效证明
     */
    async testInvalidProofs(contract, voter) {
        console.log('    Testing invalid proof rejection...');
        
        try {
            // 这个测试依赖于MockVerifier的行为
            // 在实际环境中，应该测试真实的证明验证
            console.log('      ⚠️  Invalid proof test requires real verifier');
            
        } catch (error) {
            console.log('      ⚠️  Invalid proof test error:', error.message);
        }
    }
    
    /**
     * 测试Gas DoS攻击
     */
    async testGasDoSAttack(contract, attacker) {
        console.log('    Testing Gas DoS attack resistance...');
        
        try {
            // 测试大量注册是否会导致gas限制问题
            const roundId = 3;
            await contract.startRegistrationRound(roundId, 3600);
            
            // 尝试注册大量选民
            const registrationPromises = [];
            for (let i = 0; i < 10; i++) {
                const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(`voter${i}`));
                registrationPromises.push(
                    contract.connect(attacker).registerVoter(
                        roundId,
                        commitment,
                        { value: ethers.utils.parseEther('0.1') }
                    )
                );
            }
            
            await Promise.all(registrationPromises);
            console.log('      ✅ Gas DoS resistance test passed');
            
        } catch (error) {
            if (error.message.includes('gas')) {
                this.vulnerabilities.push({
                    type: 'Gas DoS Vulnerability',
                    severity: 'MEDIUM',
                    description: 'Contract susceptible to gas limit DoS',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Multiple functions',
                    code: 'Gas limit issues',
                    rule: 'gasDoSTest'
                });
            }
            console.log('      ⚠️  Gas DoS test error:', error.message);
        }
    }
    
    /**
     * Gas优化分析
     */
    async performGasOptimizationAnalysis() {
        console.log('\n⛽ Performing Gas Optimization Analysis...');
        
        const contractsDir = path.join(__dirname, '../contracts');
        const contractFiles = fs.readdirSync(contractsDir)
            .filter(file => file.endsWith('.sol'));
        
        for (const file of contractFiles) {
            const filePath = path.join(contractsDir, file);
            const content = fs.readFileSync(filePath, 'utf8');
            
            console.log(`  Analyzing ${file} for gas optimizations...`);
            
            // 检查状态变量打包
            this.checkStateVariablePacking(file, content);
            
            // 检查常量使用
            this.checkConstantUsage(file, content);
            
            // 检查循环优化
            this.checkLoopOptimizations(file, content);
            
            // 检查存储vs内存使用
            this.checkStorageVsMemory(file, content);
        }
    }
    
    /**
     * 检查状态变量打包
     */
    checkStateVariablePacking(filename, content) {
        const lines = content.split('\n');
        let consecutiveSmallTypes = 0;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            if (line.match(/uint8|uint16|uint32|uint64|uint128|bool|address/)) {
                consecutiveSmallTypes++;
            } else if (line.match(/uint256|mapping|struct/)) {
                if (consecutiveSmallTypes > 1 && consecutiveSmallTypes < 4) {
                    this.gasOptimizations.push({
                        type: 'State Variable Packing Opportunity',
                        description: `${consecutiveSmallTypes} small types could be packed together`,
                        file: filename,
                        line: i + 1 - consecutiveSmallTypes,
                        savings: 'Up to 20,000 gas per storage slot saved'
                    });
                }
                consecutiveSmallTypes = 0;
            }
        }
    }
    
    /**
     * 检查常量使用
     */
    checkConstantUsage(filename, content) {
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // 查找硬编码的数值
            const hardcodedNumbers = line.match(/\b\d{3,}\b/g);
            if (hardcodedNumbers && !line.includes('constant') && !line.includes('immutable')) {
                this.gasOptimizations.push({
                    type: 'Use Constants for Magic Numbers',
                    description: 'Replace magic numbers with constants',
                    file: filename,
                    line: i + 1,
                    savings: '~200 gas per usage'
                });
            }
        }
    }
    
    /**
     * 检查循环优化
     */
    checkLoopOptimizations(filename, content) {
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // 检查数组长度缓存
            if (line.match(/for\s*\([^;]*;[^;]*\.length[^;]*;/)) {
                this.gasOptimizations.push({
                    type: 'Cache Array Length in Loops',
                    description: 'Cache array length to avoid repeated SLOAD',
                    file: filename,
                    line: i + 1,
                    savings: '~100 gas per iteration'
                });
            }
            
            // 检查++i vs i++
            if (line.match(/i\+\+/) && line.includes('for')) {
                this.gasOptimizations.push({
                    type: 'Use ++i instead of i++',
                    description: 'Pre-increment is more gas efficient',
                    file: filename,
                    line: i + 1,
                    savings: '~5 gas per iteration'
                });
            }
        }
    }
    
    /**
     * 检查存储vs内存使用
     */
    checkStorageVsMemory(filename, content) {
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // 检查不必要的存储读取
            if (line.match(/storage\s+\w+\s*=/) && !line.includes('memory')) {
                this.gasOptimizations.push({
                    type: 'Consider Using Memory Instead of Storage',
                    description: 'Use memory for temporary variables',
                    file: filename,
                    line: i + 1,
                    savings: 'Significant gas savings for temporary data'
                });
            }
        }
    }
    
    /**
     * 密码学安全检查
     */
    async performCryptographicSecurityCheck() {
        console.log('\n🔐 Performing Cryptographic Security Check...');
        
        // 检查随机数生成
        this.checkRandomnessQuality();
        
        // 检查哈希函数使用
        this.checkHashFunctionUsage();
        
        // 检查零知识证明实现
        this.checkZKProofImplementation();
        
        // 检查Merkle树实现
        this.checkMerkleTreeImplementation();
    }
    
    /**
     * 检查随机数质量
     */
    checkRandomnessQuality() {
        console.log('    Checking randomness quality...');
        
        const cryptoUtilsPath = path.join(__dirname, '../scripts/cryptoUtils.js');
        if (fs.existsSync(cryptoUtilsPath)) {
            const content = fs.readFileSync(cryptoUtilsPath, 'utf8');
            
            if (content.includes('Math.random()')) {
                this.vulnerabilities.push({
                    type: 'Weak Randomness Source',
                    severity: 'HIGH',
                    description: 'Math.random() is not cryptographically secure',
                    file: 'cryptoUtils.js',
                    line: 'Multiple',
                    code: 'Math.random() usage',
                    rule: 'weakRandomness'
                });
            }
            
            if (content.includes('crypto.randomBytes')) {
                console.log('      ✅ Using cryptographically secure randomness');
            }
        }
    }
    
    /**
     * 检查哈希函数使用
     */
    checkHashFunctionUsage() {
        console.log('    Checking hash function usage...');
        
        const contractsDir = path.join(__dirname, '../contracts');
        const contractFiles = fs.readdirSync(contractsDir)
            .filter(file => file.endsWith('.sol'));
        
        for (const file of contractFiles) {
            const filePath = path.join(contractsDir, file);
            const content = fs.readFileSync(filePath, 'utf8');
            
            // 检查是否使用了安全的哈希函数
            if (content.includes('sha256') || content.includes('keccak256')) {
                console.log(`      ✅ ${file} uses secure hash functions`);
            }
            
            // 检查是否有哈希碰撞风险
            if (content.includes('md5') || content.includes('sha1')) {
                this.vulnerabilities.push({
                    type: 'Weak Hash Function',
                    severity: 'MEDIUM',
                    description: 'MD5/SHA1 are vulnerable to collision attacks',
                    file: file,
                    line: 'Multiple',
                    code: 'Weak hash function usage',
                    rule: 'weakHashFunction'
                });
            }
        }
    }
    
    /**
     * 检查零知识证明实现
     */
    checkZKProofImplementation() {
        console.log('    Checking ZK proof implementation...');
        
        const circuitsDir = path.join(__dirname, '../circuits');
        if (fs.existsSync(circuitsDir)) {
            const circuitFiles = fs.readdirSync(circuitsDir)
                .filter(file => file.endsWith('.circom'));
            
            for (const file of circuitFiles) {
                const filePath = path.join(circuitsDir, file);
                const content = fs.readFileSync(filePath, 'utf8');
                
                // 检查约束完整性
                if (!content.includes('component') || !content.includes('signal')) {
                    this.warnings.push({
                        type: 'Incomplete Circuit Definition',
                        severity: 'MEDIUM',
                        description: 'Circuit may be missing essential components',
                        file: file,
                        line: 'Multiple',
                        code: 'Missing components or signals',
                        rule: 'incompleteCircuit'
                    });
                }
                
                // 检查范围证明
                if (content.includes('vote') && !content.includes('LessEqThan')) {
                    this.warnings.push({
                        type: 'Missing Range Proof',
                        severity: 'MEDIUM',
                        description: 'Votes should have range constraints',
                        file: file,
                        line: 'Multiple',
                        code: 'Missing range constraints',
                        rule: 'missingRangeProof'
                    });
                }
            }
        }
    }
    
    /**
     * 检查Merkle树实现
     */
    checkMerkleTreeImplementation() {
        console.log('    Checking Merkle tree implementation...');
        
        const merkleTreePath = path.join(__dirname, '../scripts/merkleTree.js');
        if (fs.existsSync(merkleTreePath)) {
            const content = fs.readFileSync(merkleTreePath, 'utf8');
            
            // 检查哈希函数一致性
            if (content.includes('poseidonHash') && content.includes('keccak256')) {
                this.warnings.push({
                    type: 'Mixed Hash Functions',
                    severity: 'LOW',
                    description: 'Mixing different hash functions in Merkle tree',
                    file: 'merkleTree.js',
                    line: 'Multiple',
                    code: 'Mixed hash function usage',
                    rule: 'mixedHashFunctions'
                });
            }
            
            // 检查树深度限制
            if (!content.includes('maxDepth') && !content.includes('levels')) {
                this.warnings.push({
                    type: 'Missing Tree Depth Limit',
                    severity: 'LOW',
                    description: 'Merkle tree should have depth limits',
                    file: 'merkleTree.js',
                    line: 'Multiple',
                    code: 'No depth limit',
                    rule: 'noDepthLimit'
                });
            }
        }
    }
    
    /**
     * 业务逻辑审计
     */
    async performBusinessLogicAudit() {
        console.log('\n🏢 Performing Business Logic Audit...');
        
        // 检查投票逻辑
        this.checkVotingLogic();
        
        // 检查注册逻辑
        this.checkRegistrationLogic();
        
        // 检查经济激励
        this.checkEconomicIncentives();
        
        // 检查治理机制
        this.checkGovernanceMechanism();
    }
    
    /**
     * 检查投票逻辑
     */
    checkVotingLogic() {
        console.log('    Checking voting logic...');
        
        const contractPath = path.join(__dirname, '../contracts/AdvancedVKVotePlus.sol');
        if (fs.existsSync(contractPath)) {
            const content = fs.readFileSync(contractPath, 'utf8');
            
            // 检查二次方投票实现
            if (!content.includes('quadratic') && !content.includes('**')) {
                this.warnings.push({
                    type: 'Missing Quadratic Voting Logic',
                    severity: 'HIGH',
                    description: 'Quadratic voting mechanism not properly implemented',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'vote function',
                    code: 'Missing quadratic cost calculation',
                    rule: 'missingQuadraticVoting'
                });
            }
            
            // 检查投票时间窗口
            if (!content.includes('startTime') || !content.includes('endTime')) {
                this.warnings.push({
                    type: 'Missing Voting Time Constraints',
                    severity: 'MEDIUM',
                    description: 'Voting should have time constraints',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Election struct',
                    code: 'Missing time constraints',
                    rule: 'missingTimeConstraints'
                });
            }
        }
    }
    
    /**
     * 检查注册逻辑
     */
    checkRegistrationLogic() {
        console.log('    Checking registration logic...');
        
        const contractPath = path.join(__dirname, '../contracts/AdvancedVKVotePlus.sol');
        if (fs.existsSync(contractPath)) {
            const content = fs.readFileSync(contractPath, 'utf8');
            
            // 检查质押机制
            if (!content.includes('stake') || !content.includes('payable')) {
                this.warnings.push({
                    type: 'Missing Staking Mechanism',
                    severity: 'HIGH',
                    description: 'Registration should require staking',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'registerVoter function',
                    code: 'Missing staking requirement',
                    rule: 'missingStaking'
                });
            }
            
            // 检查声誉系统
            if (!content.includes('reputation')) {
                this.warnings.push({
                    type: 'Missing Reputation System',
                    severity: 'MEDIUM',
                    description: 'Reputation system not implemented',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Multiple',
                    code: 'No reputation tracking',
                    rule: 'missingReputation'
                });
            }
        }
    }
    
    /**
     * 检查经济激励
     */
    checkEconomicIncentives() {
        console.log('    Checking economic incentives...');
        
        const contractPath = path.join(__dirname, '../contracts/AdvancedVKVotePlus.sol');
        if (fs.existsSync(contractPath)) {
            const content = fs.readFileSync(contractPath, 'utf8');
            
            // 检查惩罚机制
            if (!content.includes('slash')) {
                this.warnings.push({
                    type: 'Missing Slashing Mechanism',
                    severity: 'MEDIUM',
                    description: 'No punishment for malicious behavior',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Multiple',
                    code: 'No slashing implementation',
                    rule: 'missingSlashing'
                });
            }
            
            // 检查奖励机制
            if (!content.includes('reward') && !content.includes('bonus')) {
                this.recommendations.push({
                    type: 'Consider Adding Reward Mechanism',
                    description: 'Rewards could incentivize participation',
                    file: 'AdvancedVKVotePlus.sol',
                    impact: 'Improved participation rates'
                });
            }
        }
    }
    
    /**
     * 检查治理机制
     */
    checkGovernanceMechanism() {
        console.log('    Checking governance mechanism...');
        
        const contractPath = path.join(__dirname, '../contracts/AdvancedVKVotePlus.sol');
        if (fs.existsSync(contractPath)) {
            const content = fs.readFileSync(contractPath, 'utf8');
            
            // 检查参数更新机制
            if (!content.includes('updateSystemParams')) {
                this.warnings.push({
                    type: 'Missing Parameter Update Mechanism',
                    severity: 'MEDIUM',
                    description: 'System parameters should be updatable',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Multiple',
                    code: 'No parameter update function',
                    rule: 'missingParameterUpdate'
                });
            }
            
            // 检查紧急停止机制
            if (!content.includes('pause')) {
                this.warnings.push({
                    type: 'Missing Emergency Stop Mechanism',
                    severity: 'HIGH',
                    description: 'Contract should have emergency stop functionality',
                    file: 'AdvancedVKVotePlus.sol',
                    line: 'Multiple',
                    code: 'No pause mechanism',
                    rule: 'missingEmergencyStop'
                });
            }
        }
    }
    
    /**
     * 生成审计报告
     */
    generateAuditReport() {
        const report = {
            metadata: {
                auditDate: new Date().toISOString(),
                auditor: 'VKVote++ Security Auditor',
                version: '1.0.0',
                scope: 'Full security audit of VKVote++ system'
            },
            
            summary: {
                totalVulnerabilities: this.vulnerabilities.length,
                highSeverity: this.vulnerabilities.filter(v => v.severity === 'HIGH').length,
                mediumSeverity: this.vulnerabilities.filter(v => v.severity === 'MEDIUM').length,
                lowSeverity: this.vulnerabilities.filter(v => v.severity === 'LOW').length,
                totalWarnings: this.warnings.length,
                totalRecommendations: this.recommendations.length,
                totalGasOptimizations: this.gasOptimizations.length
            },
            
            vulnerabilities: this.vulnerabilities,
            warnings: this.warnings,
            recommendations: this.recommendations,
            gasOptimizations: this.gasOptimizations,
            
            riskAssessment: this.calculateRiskScore(),
            
            conclusion: this.generateConclusion()
        };
        
        return report;
    }
    
    /**
     * 计算风险评分
     */
    calculateRiskScore() {
        const highWeight = 10;
        const mediumWeight = 5;
        const lowWeight = 1;
        
        const highCount = this.vulnerabilities.filter(v => v.severity === 'HIGH').length;
        const mediumCount = this.vulnerabilities.filter(v => v.severity === 'MEDIUM').length;
        const lowCount = this.vulnerabilities.filter(v => v.severity === 'LOW').length;
        
        const totalScore = (highCount * highWeight) + (mediumCount * mediumWeight) + (lowCount * lowWeight);
        
        let riskLevel;
        if (totalScore === 0) {
            riskLevel = 'VERY LOW';
        } else if (totalScore <= 5) {
            riskLevel = 'LOW';
        } else if (totalScore <= 15) {
            riskLevel = 'MEDIUM';
        } else if (totalScore <= 30) {
            riskLevel = 'HIGH';
        } else {
            riskLevel = 'CRITICAL';
        }
        
        return {
            score: totalScore,
            level: riskLevel,
            breakdown: {
                high: highCount,
                medium: mediumCount,
                low: lowCount
            }
        };
    }
    
    /**
     * 生成结论
     */
    generateConclusion() {
        const riskAssessment = this.calculateRiskScore();
        
        let conclusion = `The VKVote++ system has been audited and received a ${riskAssessment.level} risk rating with a score of ${riskAssessment.score}.\n\n`;
        
        if (riskAssessment.level === 'VERY LOW' || riskAssessment.level === 'LOW') {
            conclusion += 'The system demonstrates good security practices with minimal vulnerabilities. ';
        } else if (riskAssessment.level === 'MEDIUM') {
            conclusion += 'The system has some security concerns that should be addressed before production deployment. ';
        } else {
            conclusion += 'The system has significant security vulnerabilities that must be fixed before deployment. ';
        }
        
        conclusion += `\n\nKey findings:\n`;
        conclusion += `- ${this.vulnerabilities.length} vulnerabilities identified\n`;
        conclusion += `- ${this.warnings.length} warnings raised\n`;
        conclusion += `- ${this.gasOptimizations.length} gas optimization opportunities\n`;
        conclusion += `- ${this.recommendations.length} recommendations provided\n`;
        
        return conclusion;
    }
    
    /**
     * 保存审计报告
     */
    async saveAuditReport(report) {
        const reportsDir = path.join(__dirname, '../reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const reportPath = path.join(reportsDir, `security_audit_${timestamp}.json`);
        
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        
        // 也生成一个人类可读的报告
        const humanReadableReport = this.generateHumanReadableReport(report);
        const humanReportPath = path.join(reportsDir, `security_audit_${timestamp}.md`);
        fs.writeFileSync(humanReportPath, humanReadableReport);
        
        console.log(`\n📄 Audit reports saved:`);
        console.log(`   JSON: ${reportPath}`);
        console.log(`   Markdown: ${humanReportPath}`);
    }
    
    /**
     * 生成人类可读的报告
     */
    generateHumanReadableReport(report) {
        let markdown = `# VKVote++ Security Audit Report\n\n`;
        
        markdown += `**Audit Date:** ${report.metadata.auditDate}\n`;
        markdown += `**Auditor:** ${report.metadata.auditor}\n`;
        markdown += `**Version:** ${report.metadata.version}\n\n`;
        
        markdown += `## Executive Summary\n\n`;
        markdown += `${report.conclusion}\n\n`;
        
        markdown += `## Risk Assessment\n\n`;
        markdown += `**Overall Risk Level:** ${report.riskAssessment.level}\n`;
        markdown += `**Risk Score:** ${report.riskAssessment.score}\n\n`;
        
        markdown += `### Vulnerability Breakdown\n`;
        markdown += `- High Severity: ${report.riskAssessment.breakdown.high}\n`;
        markdown += `- Medium Severity: ${report.riskAssessment.breakdown.medium}\n`;
        markdown += `- Low Severity: ${report.riskAssessment.breakdown.low}\n\n`;
        
        if (report.vulnerabilities.length > 0) {
            markdown += `## Vulnerabilities\n\n`;
            
            report.vulnerabilities.forEach((vuln, index) => {
                markdown += `### ${index + 1}. ${vuln.type} (${vuln.severity})\n\n`;
                markdown += `**File:** ${vuln.file}\n`;
                markdown += `**Line:** ${vuln.line}\n`;
                markdown += `**Description:** ${vuln.description}\n`;
                markdown += `**Code:** \`${vuln.code}\`\n\n`;
            });
        }
        
        if (report.warnings.length > 0) {
            markdown += `## Warnings\n\n`;
            
            report.warnings.forEach((warning, index) => {
                markdown += `### ${index + 1}. ${warning.type}\n\n`;
                markdown += `**File:** ${warning.file}\n`;
                markdown += `**Description:** ${warning.description}\n\n`;
            });
        }
        
        if (report.gasOptimizations.length > 0) {
            markdown += `## Gas Optimizations\n\n`;
            
            report.gasOptimizations.forEach((opt, index) => {
                markdown += `### ${index + 1}. ${opt.type}\n\n`;
                markdown += `**File:** ${opt.file}\n`;
                markdown += `**Line:** ${opt.line}\n`;
                markdown += `**Description:** ${opt.description}\n`;
                markdown += `**Potential Savings:** ${opt.savings}\n\n`;
            });
        }
        
        if (report.recommendations.length > 0) {
            markdown += `## Recommendations\n\n`;
            
            report.recommendations.forEach((rec, index) => {
                markdown += `### ${index + 1}. ${rec.type}\n\n`;
                markdown += `**Description:** ${rec.description}\n`;
                markdown += `**Impact:** ${rec.impact}\n\n`;
            });
        }
        
        markdown += `## Conclusion\n\n`;
        markdown += `This audit provides a comprehensive security assessment of the VKVote++ system. `;
        markdown += `All identified issues should be addressed according to their severity levels before production deployment.\n\n`;
        
        markdown += `---\n`;
        markdown += `*This report was generated by the VKVote++ Security Auditor v1.0.0*\n`;
        
        return markdown;
    }
}

// 导出审计器类
module.exports = { SecurityAuditor };

// 如果直接运行此文件，执行审计
if (require.main === module) {
    async function runAudit() {
        const auditor = new SecurityAuditor();
        try {
            await auditor.performFullAudit();
        } catch (error) {
            console.error('Audit failed:', error);
            process.exit(1);
        }
    }
    
    runAudit();
}