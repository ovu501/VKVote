const { poseidon } = require('circomlibjs');
const { buildMimc7 } = require('circomlibjs');
const crypto = require('crypto');
const { utils } = require('ffjavascript');
const { MerkleTree } = require('fixed-merkle-tree');

/**
 * 高级密码学工具库
 * 实现隐私保护的投票系统所需的各种密码学原语
 */
class CryptoUtils {
    constructor() {
        this.mimc = null;
        this.initMimc();
    }

    async initMimc() {
        this.mimc = await buildMimc7();
    }

    /**
     * 生成安全的随机数
     * @param {number} bytes - 字节数
     * @returns {string} 十六进制随机数
     */
    generateSecureRandom(bytes = 32) {
        return '0x' + crypto.randomBytes(bytes).toString('hex');
    }

    /**
     * Poseidon哈希函数
     * @param {Array} inputs - 输入数组
     * @returns {string} 哈希值
     */
    poseidonHash(inputs) {
        const hash = poseidon(inputs);
        return utils.leBuff2int(hash).toString();
    }

    /**
     * MiMC哈希函数
     * @param {string|number} left - 左输入
     * @param {string|number} right - 右输入
     * @returns {string} 哈希值
     */
    mimcHash(left, right) {
        if (!this.mimc) {
            throw new Error('MiMC not initialized');
        }
        const hash = this.mimc.F.toString(this.mimc.multiHash([left, right]));
        return hash;
    }

    /**
     * 生成承诺
     * @param {string} identity - 身份标识
     * @param {number} voiceCredits - 声誉积分
     * @param {string} nullifier - nullifier
     * @returns {Object} 承诺和相关信息
     */
    generateCommitment(identity, voiceCredits, nullifier = null) {
        const identityBigInt = BigInt(identity);
        const voiceCreditsBigInt = BigInt(voiceCredits);
        const nullifierBigInt = nullifier ? BigInt(nullifier) : BigInt(this.generateSecureRandom());
        
        const commitment = this.poseidonHash([identityBigInt, voiceCreditsBigInt]);
        const identityCommitment = this.poseidonHash([identityBigInt, nullifierBigInt]);
        
        return {
            commitment,
            identityCommitment,
            identity: identityBigInt.toString(),
            voiceCredits: voiceCreditsBigInt.toString(),
            nullifier: nullifierBigInt.toString()
        };
    }

    /**
     * 生成nullifier哈希
     * @param {string} identity - 身份标识
     * @param {string} nullifier - nullifier
     * @param {string} electionId - 选举ID
     * @returns {string} nullifier哈希
     */
    generateNullifierHash(identity, nullifier, electionId) {
        return this.poseidonHash([
            BigInt(identity),
            BigInt(nullifier),
            BigInt(electionId)
        ]);
    }

    /**
     * 生成投票承诺
     * @param {Array} votes - 投票数组
     * @param {string} identity - 身份标识
     * @param {string} nonce - 随机数
     * @returns {Array} 投票承诺数组
     */
    generateVoteCommitments(votes, identity, nonce) {
        return votes.map((vote, index) => {
            return this.poseidonHash([
                BigInt(vote),
                BigInt(identity),
                BigInt(nonce),
                BigInt(index)
            ]);
        });
    }

    /**
     * 计算二次方投票成本
     * @param {Array} votes - 投票数组
     * @returns {number} 总成本
     */
    calculateQuadraticCost(votes) {
        return votes.reduce((total, vote) => total + (vote * vote), 0);
    }

    /**
     * 验证投票是否可负担
     * @param {Array} votes - 投票数组
     * @param {number} voiceCredits - 可用声誉积分
     * @returns {boolean} 是否可负担
     */
    canAffordVotes(votes, voiceCredits) {
        const cost = this.calculateQuadraticCost(votes);
        return cost <= voiceCredits;
    }

    /**
     * 生成范围证明的辅助数据
     * @param {number} value - 要证明的值
     * @param {number} min - 最小值
     * @param {number} max - 最大值
     * @returns {Object} 范围证明数据
     */
    generateRangeProofData(value, min, max) {
        if (value < min || value > max) {
            throw new Error(`Value ${value} is not in range [${min}, ${max}]`);
        }
        
        // 生成随机盲化因子
        const blindingFactor = this.generateSecureRandom();
        
        // 计算承诺
        const commitment = this.poseidonHash([
            BigInt(value),
            BigInt(blindingFactor)
        ]);
        
        return {
            value,
            blindingFactor,
            commitment,
            min,
            max
        };
    }

    /**
     * 生成零知识证明的公共输入
     * @param {Object} params - 参数对象
     * @returns {Array} 公共输入数组
     */
    generatePublicInputs(params) {
        const {
            merkleRoot,
            nullifierHash,
            electionId,
            totalVoteCost,
            remainingCredits,
            voteCommitments
        } = params;
        
        const publicInputs = [
            merkleRoot,
            nullifierHash,
            electionId || '0',
            totalVoteCost.toString(),
            remainingCredits.toString()
        ];
        
        // 添加投票承诺
        if (voteCommitments) {
            publicInputs.push(...voteCommitments.map(c => c.toString()));
        }
        
        return publicInputs;
    }

    /**
     * 生成零知识证明的私有输入
     * @param {Object} params - 参数对象
     * @returns {Object} 私有输入对象
     */
    generatePrivateInputs(params) {
        const {
            identity,
            identityNullifier,
            merkleProof,
            merkleIndices,
            voiceCredits,
            votes,
            nonce
        } = params;
        
        return {
            identity: identity.toString(),
            identityNullifier: identityNullifier.toString(),
            merkleProof: merkleProof.map(p => p.toString()),
            merkleIndices: merkleIndices.map(i => i.toString()),
            voiceCredits: voiceCredits.toString(),
            votes: votes.map(v => v.toString()),
            nonce: nonce.toString()
        };
    }

    /**
     * 创建高级Merkle树（支持不同哈希函数）
     * @param {Array} leaves - 叶子节点
     * @param {string} hashType - 哈希类型 ('poseidon' 或 'mimc')
     * @returns {Object} Merkle树对象
     */
    createAdvancedMerkleTree(leaves, hashType = 'poseidon') {
        const hashFunction = hashType === 'mimc' ? 
            (left, right) => this.mimcHash(left, right) :
            (left, right) => this.poseidonHash([BigInt(left), BigInt(right)]);
        
        const tree = new MerkleTree(16, leaves, {
            hashFunction,
            zeroElement: '0'
        });
        
        return {
            tree,
            root: tree.root,
            
            /**
             * 获取Merkle证明
             * @param {number} index - 叶子索引
             * @returns {Object} 证明对象
             */
            getProof: (index) => {
                const proof = tree.proof(index);
                return {
                    pathElements: proof.pathElements,
                    pathIndices: proof.pathIndices,
                    root: tree.root
                };
            },
            
            /**
             * 验证Merkle证明
             * @param {string} leaf - 叶子值
             * @param {Object} proof - 证明对象
             * @returns {boolean} 验证结果
             */
            verifyProof: (leaf, proof) => {
                return tree.verifyProof(leaf, proof);
            }
        };
    }

    /**
     * 生成同态加密密钥对（简化版Paillier）
     * @param {number} bitLength - 密钥长度
     * @returns {Object} 密钥对
     */
    generateHomomorphicKeyPair(bitLength = 1024) {
        // 这是一个简化的实现，实际应用中应使用专业的同态加密库
        const p = this.generateLargePrime(bitLength / 2);
        const q = this.generateLargePrime(bitLength / 2);
        const n = p * q;
        const lambda = this.lcm(p - 1n, q - 1n);
        
        // 选择生成元g
        const g = n + 1n;
        
        // 计算私钥mu
        const mu = this.modInverse(this.L(this.modPow(g, lambda, n * n), n), n);
        
        return {
            publicKey: { n, g },
            privateKey: { lambda, mu, n }
        };
    }

    /**
     * 同态加密
     * @param {bigint} message - 明文消息
     * @param {Object} publicKey - 公钥
     * @returns {bigint} 密文
     */
    homomorphicEncrypt(message, publicKey) {
        const { n, g } = publicKey;
        const r = this.generateRandomBigInt(n);
        
        const c1 = this.modPow(g, message, n * n);
        const c2 = this.modPow(r, n, n * n);
        
        return (c1 * c2) % (n * n);
    }

    /**
     * 同态解密
     * @param {bigint} ciphertext - 密文
     * @param {Object} privateKey - 私钥
     * @returns {bigint} 明文
     */
    homomorphicDecrypt(ciphertext, privateKey) {
        const { lambda, mu, n } = privateKey;
        
        const u = this.L(this.modPow(ciphertext, lambda, n * n), n);
        return (u * mu) % n;
    }

    /**
     * 同态加法
     * @param {bigint} c1 - 密文1
     * @param {bigint} c2 - 密文2
     * @param {bigint} n - 模数
     * @returns {bigint} 加法结果密文
     */
    homomorphicAdd(c1, c2, n) {
        return (c1 * c2) % (n * n);
    }

    // ============ 辅助函数 ============

    /**
     * 生成大素数（简化实现）
     */
    generateLargePrime(bitLength) {
        // 简化实现，实际应用中应使用更安全的素数生成算法
        let candidate;
        do {
            candidate = this.generateRandomBigInt(2n ** BigInt(bitLength));
            candidate |= 1n; // 确保是奇数
        } while (!this.isProbablePrime(candidate));
        
        return candidate;
    }

    /**
     * 生成随机大整数
     */
    generateRandomBigInt(max) {
        const bytes = Math.ceil(max.toString(16).length / 2);
        const randomBytes = crypto.randomBytes(bytes);
        const randomBigInt = BigInt('0x' + randomBytes.toString('hex'));
        return randomBigInt % max;
    }

    /**
     * 概率素数测试（Miller-Rabin）
     */
    isProbablePrime(n, k = 10) {
        if (n < 2n) return false;
        if (n === 2n || n === 3n) return true;
        if (n % 2n === 0n) return false;
        
        // 写成 n-1 = d * 2^r 的形式
        let r = 0;
        let d = n - 1n;
        while (d % 2n === 0n) {
            d /= 2n;
            r++;
        }
        
        // Miller-Rabin测试
        for (let i = 0; i < k; i++) {
            const a = this.generateRandomBigInt(n - 3n) + 2n;
            let x = this.modPow(a, d, n);
            
            if (x === 1n || x === n - 1n) continue;
            
            let composite = true;
            for (let j = 0; j < r - 1; j++) {
                x = this.modPow(x, 2n, n);
                if (x === n - 1n) {
                    composite = false;
                    break;
                }
            }
            
            if (composite) return false;
        }
        
        return true;
    }

    /**
     * 模幂运算
     */
    modPow(base, exponent, modulus) {
        let result = 1n;
        base = base % modulus;
        
        while (exponent > 0n) {
            if (exponent % 2n === 1n) {
                result = (result * base) % modulus;
            }
            exponent = exponent >> 1n;
            base = (base * base) % modulus;
        }
        
        return result;
    }

    /**
     * 最小公倍数
     */
    lcm(a, b) {
        return (a * b) / this.gcd(a, b);
    }

    /**
     * 最大公约数
     */
    gcd(a, b) {
        while (b !== 0n) {
            [a, b] = [b, a % b];
        }
        return a;
    }

    /**
     * 模逆元
     */
    modInverse(a, m) {
        const [gcd, x] = this.extendedGcd(a, m);
        if (gcd !== 1n) {
            throw new Error('Modular inverse does not exist');
        }
        return ((x % m) + m) % m;
    }

    /**
     * 扩展欧几里得算法
     */
    extendedGcd(a, b) {
        if (a === 0n) {
            return [b, 0n, 1n];
        }
        
        const [gcd, x1, y1] = this.extendedGcd(b % a, a);
        const x = y1 - (b / a) * x1;
        const y = x1;
        
        return [gcd, x, y];
    }

    /**
     * L函数（Paillier加密中使用）
     */
    L(u, n) {
        return (u - 1n) / n;
    }

    /**
     * 生成零知识证明的电路输入
     * @param {Object} params - 参数
     * @returns {Object} 电路输入
     */
    generateCircuitInput(params) {
        const {
            identity,
            identityNullifier,
            voiceCredits,
            votes,
            merkleProof,
            merkleIndices,
            electionId,
            nonce
        } = params;
        
        // 计算各种哈希值
        const nullifierHash = this.generateNullifierHash(identity, identityNullifier, electionId);
        const totalVoteCost = this.calculateQuadraticCost(votes);
        const remainingCredits = voiceCredits - totalVoteCost;
        const voteCommitments = this.generateVoteCommitments(votes, identity, nonce);
        
        // 生成Merkle根（这里假设已知）
        const merkleRoot = params.merkleRoot;
        
        return {
            // 公共输入
            merkleRoot,
            nullifierHash,
            electionId: electionId.toString(),
            totalVoteCost: totalVoteCost.toString(),
            remainingCredits: remainingCredits.toString(),
            voteCommitments: voteCommitments.map(c => c.toString()),
            
            // 私有输入
            identity: identity.toString(),
            identityNullifier: identityNullifier.toString(),
            merkleProof: merkleProof.map(p => p.toString()),
            merkleIndices: merkleIndices.map(i => i.toString()),
            voiceCredits: voiceCredits.toString(),
            votes: votes.map(v => v.toString()),
            nonce: nonce.toString()
        };
    }
}

module.exports = {
    CryptoUtils,
    
    // 导出常用函数
    generateSecureRandom: (bytes) => new CryptoUtils().generateSecureRandom(bytes),
    poseidonHash: (inputs) => new CryptoUtils().poseidonHash(inputs),
    generateCommitment: (identity, voiceCredits, nullifier) => 
        new CryptoUtils().generateCommitment(identity, voiceCredits, nullifier),
    calculateQuadraticCost: (votes) => new CryptoUtils().calculateQuadraticCost(votes)
};