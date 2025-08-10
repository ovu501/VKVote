const { MerkleTree } = require('fixed-merkle-tree');
const { poseidon } = require('circomlibjs');
const fs = require('fs');

/**
 * @title Merkle Tree Utilities for VKVote++
 * @dev Helper functions for building and managing Merkle trees for voter registration
 */

class VKVoteMerkleTree {
    constructor(levels = 16) {
        this.levels = levels;
        this.tree = null;
    }

    /**
     * Build Merkle tree from registration commitments
     * @param {Array} commitments Array of voter commitments
     * @returns {Object} Tree data including root and paths
     */
    buildTree(commitments) {
        if (commitments.length === 0) {
            throw new Error('No commitments provided');
        }

        // Convert commitments to BigInt if they aren't already
        const leaves = commitments.map(c => BigInt(c));
        
        // Create Merkle tree using Poseidon hash
        this.tree = new MerkleTree(this.levels, leaves, {
            hashFunction: (left, right) => poseidon([left, right]),
            zeroElement: 0n
        });

        return {
            root: this.tree.root.toString(),
            levels: this.levels,
            totalLeaves: leaves.length
        };
    }

    /**
     * Get Merkle proof for a specific commitment
     * @param {string|BigInt} commitment The commitment to prove
     * @returns {Object} Merkle proof data
     */
    getProof(commitment) {
        if (!this.tree) {
            throw new Error('Tree not built yet');
        }

        const commitmentBigInt = BigInt(commitment);
        const index = this.tree.indexOf(commitmentBigInt);
        
        if (index === -1) {
            throw new Error('Commitment not found in tree');
        }

        const proof = this.tree.proof(index);
        
        return {
            pathElements: proof.pathElements.map(p => p.toString()),
            pathIndices: proof.pathIndices,
            root: this.tree.root.toString(),
            leaf: commitmentBigInt.toString()
        };
    }

    /**
     * Verify a Merkle proof
     * @param {Object} proof Proof object from getProof
     * @returns {boolean} True if proof is valid
     */
    verifyProof(proof) {
        const { pathElements, pathIndices, root, leaf } = proof;
        
        let currentHash = BigInt(leaf);
        
        for (let i = 0; i < pathElements.length; i++) {
            const pathElement = BigInt(pathElements[i]);
            
            if (pathIndices[i] === 0) {
                // Current element is left child
                currentHash = poseidon([currentHash, pathElement]);
            } else {
                // Current element is right child
                currentHash = poseidon([pathElement, currentHash]);
            }
        }
        
        return currentHash.toString() === root;
    }

    /**
     * Export tree data to JSON file
     * @param {string} filename Output filename
     * @param {Array} commitments Original commitments array
     */
    exportTree(filename, commitments) {
        if (!this.tree) {
            throw new Error('Tree not built yet');
        }

        const treeData = {
            root: this.tree.root.toString(),
            levels: this.levels,
            commitments: commitments.map(c => c.toString()),
            totalVoters: commitments.length,
            timestamp: new Date().toISOString()
        };

        fs.writeFileSync(filename, JSON.stringify(treeData, null, 2));
        console.log(`Tree data exported to ${filename}`);
    }

    /**
     * Load tree data from JSON file
     * @param {string} filename Input filename
     * @returns {Object} Loaded tree data
     */
    static loadTree(filename) {
        const data = JSON.parse(fs.readFileSync(filename, 'utf8'));
        return data;
    }
}

/**
 * Generate identity commitment from secret and nullifier
 * @param {string|BigInt} secret Private secret
 * @param {string|BigInt} nullifier Private nullifier
 * @returns {string} Identity commitment
 */
function generateCommitment(secret, nullifier) {
    const commitment = poseidon([BigInt(secret), BigInt(nullifier)]);
    return commitment.toString();
}

/**
 * Generate nullifier hash for voting
 * @param {string|BigInt} nullifier Private nullifier
 * @param {string|BigInt} externalNullifier Election-specific nullifier
 * @returns {string} Nullifier hash
 */
function generateNullifierHash(nullifier, externalNullifier) {
    const hash = poseidon([BigInt(nullifier), BigInt(externalNullifier)]);
    return hash.toString();
}

/**
 * Generate vote commitment
 * @param {string|BigInt} proposalId Proposal ID
 * @param {string|BigInt} voteWeight Vote weight
 * @param {string|BigInt} identityCommitment Identity commitment
 * @returns {string} Vote commitment
 */
function generateVoteCommitment(proposalId, voteWeight, identityCommitment) {
    const commitment = poseidon([BigInt(proposalId), BigInt(voteWeight), BigInt(identityCommitment)]);
    return commitment.toString();
}

/**
 * Calculate quadratic cost for vote weight
 * @param {number} voteWeight Number of votes
 * @returns {number} Quadratic cost
 */
function calculateQuadraticCost(voteWeight) {
    return voteWeight * voteWeight;
}

/**
 * Validate that voter has enough voice credits
 * @param {number} voiceCredits Available voice credits
 * @param {number} voteWeight Desired vote weight
 * @returns {boolean} True if voter can afford the vote
 */
function canAffordVote(voiceCredits, voteWeight) {
    const cost = calculateQuadraticCost(voteWeight);
    return voiceCredits >= cost;
}

module.exports = {
    VKVoteMerkleTree,
    generateCommitment,
    generateNullifierHash,
    generateVoteCommitment,
    calculateQuadraticCost,
    canAffordVote
};