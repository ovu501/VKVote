const { expect } = require("chai");
const { ethers } = require("hardhat");
const { performance } = require('perf_hooks');
const fs = require('fs');
const path = require('path');
const { CryptoUtils } = require('../scripts/cryptoUtils');
const { VKVoteMerkleTree } = require('../scripts/merkleTree');

/**
 * 高级基准测试套件
 * 评估VKVote++系统在不同负载和条件下的性能
 */
describe("VKVote++ Benchmark Tests", function() {
    let advancedContract;
    let mockVerifier;
    let owner, voters;
    let cryptoUtils;
    let merkleTree;
    
    // 基准测试配置
    const BENCHMARK_CONFIG = {
        SMALL_SCALE: { voters: 100, elections: 5, rounds: 3 },
        MEDIUM_SCALE: { voters: 500, elections: 10, rounds: 5 },
        LARGE_SCALE: { voters: 1000, elections: 20, rounds: 10 },
        STRESS_TEST: { voters: 2000, elections: 50, rounds: 20 }
    };
    
    // 性能指标收集器
    class PerformanceCollector {
        constructor() {
            this.metrics = {
                gasUsage: [],
                executionTime: [],
                proofGeneration: [],
                merkleOperations: [],
                cryptographicOperations: []
            };
        }
        
        recordGasUsage(operation, gasUsed) {
            this.metrics.gasUsage.push({ operation, gasUsed, timestamp: Date.now() });
        }
        
        recordExecutionTime(operation, timeMs) {
            this.metrics.executionTime.push({ operation, timeMs, timestamp: Date.now() });
        }
        
        recordProofGeneration(candidateCount, timeMs, success) {
            this.metrics.proofGeneration.push({ candidateCount, timeMs, success, timestamp: Date.now() });
        }
        
        recordMerkleOperation(operation, nodeCount, timeMs) {
            this.metrics.merkleOperations.push({ operation, nodeCount, timeMs, timestamp: Date.now() });
        }
        
        recordCryptographicOperation(operation, inputSize, timeMs) {
            this.metrics.cryptographicOperations.push({ operation, inputSize, timeMs, timestamp: Date.now() });
        }
        
        generateReport() {
            const report = {
                summary: this.generateSummary(),
                detailed: this.metrics,
                timestamp: new Date().toISOString()
            };
            
            // 保存报告到文件
            const reportPath = path.join(__dirname, '../reports', `benchmark_${Date.now()}.json`);
            fs.mkdirSync(path.dirname(reportPath), { recursive: true });
            fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
            
            return report;
        }
        
        generateSummary() {
            return {
                gasUsage: this.calculateStats(this.metrics.gasUsage.map(m => m.gasUsed)),
                executionTime: this.calculateStats(this.metrics.executionTime.map(m => m.timeMs)),
                proofGeneration: {
                    successRate: this.metrics.proofGeneration.filter(m => m.success).length / this.metrics.proofGeneration.length,
                    averageTime: this.calculateStats(this.metrics.proofGeneration.map(m => m.timeMs)).mean
                },
                merkleOperations: this.calculateStats(this.metrics.merkleOperations.map(m => m.timeMs)),
                cryptographicOperations: this.calculateStats(this.metrics.cryptographicOperations.map(m => m.timeMs))
            };
        }
        
        calculateStats(values) {
            if (values.length === 0) return { mean: 0, median: 0, min: 0, max: 0, std: 0 };
            
            const sorted = values.sort((a, b) => a - b);
            const mean = values.reduce((a, b) => a + b, 0) / values.length;
            const median = sorted[Math.floor(sorted.length / 2)];
            const min = sorted[0];
            const max = sorted[sorted.length - 1];
            const variance = values.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / values.length;
            const std = Math.sqrt(variance);
            
            return { mean, median, min, max, std };
        }
    }
    
    let performanceCollector;
    
    before(async function() {
        this.timeout(300000); // 5分钟超时
        
        [owner, ...voters] = await ethers.getSigners();
        performanceCollector = new PerformanceCollector();
        cryptoUtils = new CryptoUtils();
        
        // 部署合约
        const MockVerifier = await ethers.getContractFactory("MockVerifier");
        mockVerifier = await MockVerifier.deploy();
        await mockVerifier.deployed();
        
        const AdvancedVKVotePlus = await ethers.getContractFactory("AdvancedVKVotePlus");
        advancedContract = await AdvancedVKVotePlus.deploy(mockVerifier.address);
        await advancedContract.deployed();
        
        console.log("Benchmark setup completed");
    });
    
    describe("Scalability Benchmarks", function() {
        
        it("Small Scale Performance Test", async function() {
            this.timeout(600000); // 10分钟
            await runScalabilityTest(BENCHMARK_CONFIG.SMALL_SCALE, "small_scale");
        });
        
        it("Medium Scale Performance Test", async function() {
            this.timeout(1200000); // 20分钟
            await runScalabilityTest(BENCHMARK_CONFIG.MEDIUM_SCALE, "medium_scale");
        });
        
        it("Large Scale Performance Test", async function() {
            this.timeout(1800000); // 30分钟
            await runScalabilityTest(BENCHMARK_CONFIG.LARGE_SCALE, "large_scale");
        });
        
        async function runScalabilityTest(config, testName) {
            console.log(`\nRunning ${testName} test with ${config.voters} voters, ${config.elections} elections, ${config.rounds} rounds`);
            
            const startTime = performance.now();
            
            // 生成测试数据
            const testVoters = voters.slice(0, Math.min(config.voters, voters.length));
            const voterCommitments = [];
            
            // 批量生成选民承诺
            console.log("Generating voter commitments...");
            const commitmentStartTime = performance.now();
            
            for (let i = 0; i < testVoters.length; i++) {
                const identity = cryptoUtils.generateSecureRandom(31);
                const voiceCredits = 1000;
                const commitment = cryptoUtils.generateCommitment(identity, voiceCredits);
                voterCommitments.push({ voter: testVoters[i], identity, voiceCredits, commitment });
            }
            
            const commitmentTime = performance.now() - commitmentStartTime;
            performanceCollector.recordCryptographicOperation('commitment_generation', testVoters.length, commitmentTime);
            
            // 运行多轮注册和选举
            for (let round = 0; round < config.rounds; round++) {
                console.log(`\nRound ${round + 1}/${config.rounds}`);
                
                // 注册阶段
                await runRegistrationBenchmark(round, voterCommitments);
                
                // 选举阶段
                await runElectionBenchmark(round, config.elections, voterCommitments);
            }
            
            const totalTime = performance.now() - startTime;
            performanceCollector.recordExecutionTime(`${testName}_total`, totalTime);
            
            console.log(`${testName} completed in ${(totalTime / 1000).toFixed(2)} seconds`);
        }
        
        async function runRegistrationBenchmark(roundId, voterCommitments) {
            console.log(`Starting registration for round ${roundId}...`);
            
            // 开始注册期
            const startRegTx = await advancedContract.startRegistrationRound(roundId, 3600); // 1小时
            const startRegReceipt = await startRegTx.wait();
            performanceCollector.recordGasUsage('start_registration', startRegReceipt.gasUsed.toNumber());
            
            // 批量注册选民
            const registrationStartTime = performance.now();
            const batchSize = 50; // 批量处理以避免gas限制
            
            for (let i = 0; i < voterCommitments.length; i += batchSize) {
                const batch = voterCommitments.slice(i, i + batchSize);
                const batchPromises = batch.map(async (voterData) => {
                    try {
                        const tx = await advancedContract.connect(voterData.voter).registerVoter(
                            roundId,
                            voterData.commitment,
                            { value: ethers.utils.parseEther("0.1") }
                        );
                        const receipt = await tx.wait();
                        performanceCollector.recordGasUsage('voter_registration', receipt.gasUsed.toNumber());
                        return { success: true, gasUsed: receipt.gasUsed.toNumber() };
                    } catch (error) {
                        console.error(`Registration failed for voter ${i}:`, error.message);
                        return { success: false, error: error.message };
                    }
                });
                
                await Promise.all(batchPromises);
                console.log(`Registered batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(voterCommitments.length/batchSize)}`);
            }
            
            const registrationTime = performance.now() - registrationStartTime;
            performanceCollector.recordExecutionTime('batch_registration', registrationTime);
            
            // 构建Merkle树
            const merkleStartTime = performance.now();
            merkleTree = new VKVoteMerkleTree(16);
            
            for (const voterData of voterCommitments) {
                merkleTree.insert(voterData.commitment);
            }
            
            const merkleTime = performance.now() - merkleStartTime;
            performanceCollector.recordMerkleOperation('tree_construction', voterCommitments.length, merkleTime);
            
            // 最终确定注册
            const finalizeRegTx = await advancedContract.finalizeRegistration(roundId, merkleTree.root);
            const finalizeRegReceipt = await finalizeRegTx.wait();
            performanceCollector.recordGasUsage('finalize_registration', finalizeRegReceipt.gasUsed.toNumber());
            
            console.log(`Registration completed for ${voterCommitments.length} voters`);
        }
        
        async function runElectionBenchmark(roundId, electionCount, voterCommitments) {
            console.log(`Running ${electionCount} elections for round ${roundId}...`);
            
            for (let electionId = 0; electionId < electionCount; electionId++) {
                const actualElectionId = roundId * 1000 + electionId;
                
                // 创建选举
                const createElectionTx = await advancedContract.createElection(
                    actualElectionId,
                    `Election ${actualElectionId}`,
                    ["Candidate A", "Candidate B", "Candidate C"],
                    Math.floor(Date.now() / 1000) + 60, // 1分钟后开始
                    Math.floor(Date.now() / 1000) + 3600, // 1小时后结束
                    0, // SINGLE_CHOICE
                    100, // 最小法定人数
                    roundId
                );
                const createElectionReceipt = await createElectionTx.wait();
                performanceCollector.recordGasUsage('create_election', createElectionReceipt.gasUsed.toNumber());
                
                // 模拟投票
                await simulateVoting(actualElectionId, voterCommitments.slice(0, 100)); // 限制为100个选民以节省时间
                
                // 最终确定选举
                const finalizeElectionTx = await advancedContract.finalizeElection(actualElectionId);
                const finalizeElectionReceipt = await finalizeElectionTx.wait();
                performanceCollector.recordGasUsage('finalize_election', finalizeElectionReceipt.gasUsed.toNumber());
                
                if ((electionId + 1) % 5 === 0) {
                    console.log(`Completed ${electionId + 1}/${electionCount} elections`);
                }
            }
        }
        
        async function simulateVoting(electionId, voterCommitments) {
            const votingStartTime = performance.now();
            const batchSize = 20;
            
            for (let i = 0; i < voterCommitments.length; i += batchSize) {
                const batch = voterCommitments.slice(i, i + batchSize);
                const votingPromises = batch.map(async (voterData, index) => {
                    try {
                        const votes = [Math.floor(Math.random() * 5), Math.floor(Math.random() * 3), Math.floor(Math.random() * 2)];
                        const totalCost = votes.reduce((sum, vote) => sum + vote * vote, 0);
                        
                        if (totalCost > voterData.voiceCredits) {
                            return { success: false, reason: 'insufficient_credits' };
                        }
                        
                        // 生成证明数据
                        const proofStartTime = performance.now();
                        const merkleProof = merkleTree.getProof(voterData.commitment);
                        const nullifierHash = cryptoUtils.generateNullifierHash(voterData.identity, electionId);
                        
                        // 模拟零知识证明生成
                        const mockProof = {
                            a: ["0x1", "0x2"],
                            b: [["0x3", "0x4"], ["0x5", "0x6"]],
                            c: ["0x7", "0x8"]
                        };
                        
                        const publicSignals = [
                            merkleTree.root,
                            nullifierHash,
                            electionId,
                            totalCost,
                            voterData.voiceCredits - totalCost,
                            ...votes.map(vote => cryptoUtils.generateVoteCommitment(vote, voterData.identity, electionId))
                        ];
                        
                        const proofTime = performance.now() - proofStartTime;
                        performanceCollector.recordProofGeneration(votes.length, proofTime, true);
                        
                        // 提交投票
                        const voteTx = await advancedContract.connect(voterData.voter).vote(
                            electionId,
                            mockProof.a,
                            mockProof.b,
                            mockProof.c,
                            publicSignals
                        );
                        const voteReceipt = await voteTx.wait();
                        performanceCollector.recordGasUsage('vote_submission', voteReceipt.gasUsed.toNumber());
                        
                        return { success: true, gasUsed: voteReceipt.gasUsed.toNumber() };
                    } catch (error) {
                        return { success: false, error: error.message };
                    }
                });
                
                await Promise.all(votingPromises);
            }
            
            const votingTime = performance.now() - votingStartTime;
            performanceCollector.recordExecutionTime('batch_voting', votingTime);
        }
    });
    
    describe("Cryptographic Performance Benchmarks", function() {
        
        it("Hash Function Performance", async function() {
            const iterations = 10000;
            const inputSizes = [32, 64, 128, 256, 512];
            
            for (const size of inputSizes) {
                // Poseidon Hash
                const poseidonStartTime = performance.now();
                for (let i = 0; i < iterations; i++) {
                    const input = cryptoUtils.generateSecureRandom(size);
                    cryptoUtils.poseidonHash([input]);
                }
                const poseidonTime = performance.now() - poseidonStartTime;
                performanceCollector.recordCryptographicOperation(`poseidon_hash_${size}`, iterations, poseidonTime);
                
                // MiMC Hash
                const mimcStartTime = performance.now();
                for (let i = 0; i < iterations; i++) {
                    const input = cryptoUtils.generateSecureRandom(size);
                    cryptoUtils.mimcHash(input, cryptoUtils.generateSecureRandom(32));
                }
                const mimcTime = performance.now() - mimcStartTime;
                performanceCollector.recordCryptographicOperation(`mimc_hash_${size}`, iterations, mimcTime);
            }
        });
        
        it("Commitment Generation Performance", async function() {
            const iterations = 5000;
            
            const startTime = performance.now();
            for (let i = 0; i < iterations; i++) {
                const identity = cryptoUtils.generateSecureRandom(31);
                const voiceCredits = Math.floor(Math.random() * 10000);
                cryptoUtils.generateCommitment(identity, voiceCredits);
            }
            const totalTime = performance.now() - startTime;
            
            performanceCollector.recordCryptographicOperation('commitment_generation', iterations, totalTime);
            
            console.log(`Generated ${iterations} commitments in ${totalTime.toFixed(2)}ms`);
            console.log(`Average: ${(totalTime / iterations).toFixed(4)}ms per commitment`);
        });
        
        it("Merkle Tree Performance", async function() {
            const treeSizes = [100, 500, 1000, 2000, 5000];
            
            for (const size of treeSizes) {
                const tree = new VKVoteMerkleTree(16);
                const commitments = [];
                
                // 生成承诺
                for (let i = 0; i < size; i++) {
                    const commitment = cryptoUtils.generateCommitment(
                        cryptoUtils.generateSecureRandom(31),
                        1000
                    );
                    commitments.push(commitment);
                }
                
                // 构建树
                const buildStartTime = performance.now();
                for (const commitment of commitments) {
                    tree.insert(commitment);
                }
                const buildTime = performance.now() - buildStartTime;
                performanceCollector.recordMerkleOperation('tree_build', size, buildTime);
                
                // 生成证明
                const proofStartTime = performance.now();
                const proofCount = Math.min(100, size);
                for (let i = 0; i < proofCount; i++) {
                    tree.getProof(commitments[i]);
                }
                const proofTime = performance.now() - proofStartTime;
                performanceCollector.recordMerkleOperation('proof_generation', proofCount, proofTime);
                
                console.log(`Tree size ${size}: Build ${buildTime.toFixed(2)}ms, Proof avg ${(proofTime/proofCount).toFixed(4)}ms`);
            }
        });
        
        it("Homomorphic Encryption Performance", async function() {
            const iterations = 100;
            const keySizes = [512, 1024, 2048];
            
            for (const keySize of keySizes) {
                // 密钥生成
                const keyGenStartTime = performance.now();
                const { publicKey, privateKey } = cryptoUtils.generateHomomorphicKeyPair(keySize);
                const keyGenTime = performance.now() - keyGenStartTime;
                performanceCollector.recordCryptographicOperation(`key_generation_${keySize}`, 1, keyGenTime);
                
                // 加密性能
                const encryptStartTime = performance.now();
                const ciphertexts = [];
                for (let i = 0; i < iterations; i++) {
                    const plaintext = BigInt(Math.floor(Math.random() * 1000));
                    const ciphertext = cryptoUtils.homomorphicEncrypt(plaintext, publicKey);
                    ciphertexts.push(ciphertext);
                }
                const encryptTime = performance.now() - encryptStartTime;
                performanceCollector.recordCryptographicOperation(`encryption_${keySize}`, iterations, encryptTime);
                
                // 同态加法性能
                const addStartTime = performance.now();
                let sum = ciphertexts[0];
                for (let i = 1; i < Math.min(10, ciphertexts.length); i++) {
                    sum = cryptoUtils.homomorphicAdd(sum, ciphertexts[i], publicKey);
                }
                const addTime = performance.now() - addStartTime;
                performanceCollector.recordCryptographicOperation(`homomorphic_add_${keySize}`, 9, addTime);
                
                // 解密性能
                const decryptStartTime = performance.now();
                cryptoUtils.homomorphicDecrypt(sum, privateKey, publicKey);
                const decryptTime = performance.now() - decryptStartTime;
                performanceCollector.recordCryptographicOperation(`decryption_${keySize}`, 1, decryptTime);
                
                console.log(`Key size ${keySize}: KeyGen ${keyGenTime.toFixed(2)}ms, Encrypt avg ${(encryptTime/iterations).toFixed(4)}ms`);
            }
        });
    });
    
    describe("Gas Optimization Benchmarks", function() {
        
        it("Gas Usage Analysis", async function() {
            const operations = [
                'voter_registration',
                'create_election', 
                'vote_submission',
                'finalize_election',
                'finalize_registration'
            ];
            
            console.log("\nGas Usage Analysis:");
            console.log("===================");
            
            for (const operation of operations) {
                const gasData = performanceCollector.metrics.gasUsage.filter(m => m.operation === operation);
                if (gasData.length > 0) {
                    const stats = performanceCollector.calculateStats(gasData.map(m => m.gasUsed));
                    console.log(`${operation}:`);
                    console.log(`  Average: ${Math.round(stats.mean).toLocaleString()} gas`);
                    console.log(`  Range: ${Math.round(stats.min).toLocaleString()} - ${Math.round(stats.max).toLocaleString()} gas`);
                    console.log(`  Std Dev: ${Math.round(stats.std).toLocaleString()} gas`);
                    console.log(`  Samples: ${gasData.length}`);
                    console.log("");
                }
            }
        });
        
        it("Batch Operation Efficiency", async function() {
            const batchSizes = [1, 5, 10, 20, 50];
            const roundId = 999;
            
            // 开始注册期
            await advancedContract.startRegistrationRound(roundId, 3600);
            
            for (const batchSize of batchSizes) {
                const testVoters = voters.slice(0, batchSize);
                const commitments = testVoters.map(() => 
                    cryptoUtils.generateCommitment(cryptoUtils.generateSecureRandom(31), 1000)
                );
                
                const startTime = performance.now();
                let totalGas = 0;
                
                // 批量注册
                for (let i = 0; i < testVoters.length; i++) {
                    const tx = await advancedContract.connect(testVoters[i]).registerVoter(
                        roundId,
                        commitments[i],
                        { value: ethers.utils.parseEther("0.1") }
                    );
                    const receipt = await tx.wait();
                    totalGas += receipt.gasUsed.toNumber();
                }
                
                const endTime = performance.now();
                const avgGasPerOperation = totalGas / batchSize;
                const avgTimePerOperation = (endTime - startTime) / batchSize;
                
                console.log(`Batch size ${batchSize}: ${avgGasPerOperation.toFixed(0)} gas/op, ${avgTimePerOperation.toFixed(2)}ms/op`);
                
                performanceCollector.recordGasUsage(`batch_${batchSize}`, avgGasPerOperation);
                performanceCollector.recordExecutionTime(`batch_${batchSize}`, avgTimePerOperation);
            }
        });
    });
    
    describe("Stress Testing", function() {
        
        it("Concurrent Operations Stress Test", async function() {
            this.timeout(1800000); // 30分钟
            
            const concurrentUsers = 50;
            const operationsPerUser = 10;
            const roundId = 1000;
            
            console.log(`\nStress testing with ${concurrentUsers} concurrent users, ${operationsPerUser} operations each`);
            
            // 开始注册期
            await advancedContract.startRegistrationRound(roundId, 7200); // 2小时
            
            const stressStartTime = performance.now();
            const promises = [];
            
            for (let i = 0; i < concurrentUsers; i++) {
                const userPromise = async () => {
                    const voter = voters[i % voters.length];
                    const results = { success: 0, failed: 0, errors: [] };
                    
                    for (let j = 0; j < operationsPerUser; j++) {
                        try {
                            const commitment = cryptoUtils.generateCommitment(
                                cryptoUtils.generateSecureRandom(31),
                                1000
                            );
                            
                            const tx = await advancedContract.connect(voter).registerVoter(
                                roundId,
                                commitment,
                                { value: ethers.utils.parseEther("0.1") }
                            );
                            await tx.wait();
                            results.success++;
                        } catch (error) {
                            results.failed++;
                            results.errors.push(error.message);
                        }
                    }
                    
                    return results;
                };
                
                promises.push(userPromise());
            }
            
            const results = await Promise.all(promises);
            const stressEndTime = performance.now();
            
            // 分析结果
            const totalOperations = concurrentUsers * operationsPerUser;
            const totalSuccess = results.reduce((sum, r) => sum + r.success, 0);
            const totalFailed = results.reduce((sum, r) => sum + r.failed, 0);
            const successRate = (totalSuccess / totalOperations) * 100;
            const totalTime = stressEndTime - stressStartTime;
            const throughput = totalSuccess / (totalTime / 1000); // operations per second
            
            console.log(`\nStress Test Results:`);
            console.log(`Total Operations: ${totalOperations}`);
            console.log(`Successful: ${totalSuccess} (${successRate.toFixed(2)}%)`);
            console.log(`Failed: ${totalFailed}`);
            console.log(`Total Time: ${(totalTime / 1000).toFixed(2)} seconds`);
            console.log(`Throughput: ${throughput.toFixed(2)} ops/sec`);
            
            performanceCollector.recordExecutionTime('stress_test', totalTime);
            
            // 验证最低性能要求
            expect(successRate).to.be.above(90, "Success rate should be above 90%");
            expect(throughput).to.be.above(1, "Throughput should be above 1 ops/sec");
        });
        
        it("Memory Usage Monitoring", async function() {
            const initialMemory = process.memoryUsage();
            
            // 执行内存密集型操作
            const largeDataSet = [];
            for (let i = 0; i < 10000; i++) {
                largeDataSet.push({
                    commitment: cryptoUtils.generateCommitment(cryptoUtils.generateSecureRandom(31), 1000),
                    identity: cryptoUtils.generateSecureRandom(31),
                    nullifier: cryptoUtils.generateNullifierHash(cryptoUtils.generateSecureRandom(31), i)
                });
            }
            
            const peakMemory = process.memoryUsage();
            
            // 清理
            largeDataSet.length = 0;
            
            const finalMemory = process.memoryUsage();
            
            console.log(`\nMemory Usage Analysis:`);
            console.log(`Initial RSS: ${(initialMemory.rss / 1024 / 1024).toFixed(2)} MB`);
            console.log(`Peak RSS: ${(peakMemory.rss / 1024 / 1024).toFixed(2)} MB`);
            console.log(`Final RSS: ${(finalMemory.rss / 1024 / 1024).toFixed(2)} MB`);
            console.log(`Memory Growth: ${((peakMemory.rss - initialMemory.rss) / 1024 / 1024).toFixed(2)} MB`);
            
            // 验证内存没有严重泄漏
            const memoryGrowth = finalMemory.rss - initialMemory.rss;
            expect(memoryGrowth).to.be.below(100 * 1024 * 1024, "Memory growth should be less than 100MB");
        });
    });
    
    after(async function() {
        // 生成最终报告
        console.log("\nGenerating benchmark report...");
        const report = performanceCollector.generateReport();
        
        console.log("\n" + "=".repeat(50));
        console.log("BENCHMARK SUMMARY");
        console.log("=".repeat(50));
        
        console.log(`\nGas Usage Statistics:`);
        console.log(`  Average: ${Math.round(report.summary.gasUsage.mean).toLocaleString()} gas`);
        console.log(`  Range: ${Math.round(report.summary.gasUsage.min).toLocaleString()} - ${Math.round(report.summary.gasUsage.max).toLocaleString()} gas`);
        
        console.log(`\nExecution Time Statistics:`);
        console.log(`  Average: ${report.summary.executionTime.mean.toFixed(2)} ms`);
        console.log(`  Range: ${report.summary.executionTime.min.toFixed(2)} - ${report.summary.executionTime.max.toFixed(2)} ms`);
        
        console.log(`\nProof Generation:`);
        console.log(`  Success Rate: ${(report.summary.proofGeneration.successRate * 100).toFixed(2)}%`);
        console.log(`  Average Time: ${report.summary.proofGeneration.averageTime.toFixed(2)} ms`);
        
        console.log(`\nMerkle Operations:`);
        console.log(`  Average Time: ${report.summary.merkleOperations.mean.toFixed(2)} ms`);
        
        console.log(`\nCryptographic Operations:`);
        console.log(`  Average Time: ${report.summary.cryptographicOperations.mean.toFixed(2)} ms`);
        
        console.log(`\nDetailed report saved to: reports/benchmark_${Date.now()}.json`);
        console.log("=".repeat(50));
    });
});