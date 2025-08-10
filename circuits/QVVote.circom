pragma circom 2.0.0;

// Import required libraries from circomlib
include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/merkle.circom";
include "../node_modules/circomlib/circuits/comparators.circom";

/*
 * @title QVVote Circuit
 * @dev This circuit proves the validity of a quadratic vote while preserving privacy.
 * It ensures that a voter:
 * 1. Has their identity commitment within a given Merkle tree of registered voters.
 * 2. Has not voted before in this election (via a unique nullifier).
 * 3. Correctly calculates the quadratic cost of their vote.
 * 4. Possesses enough "voice credits" to afford the vote.
 * 5. Commits to their vote (proposalId, weight) in a way that can be linked back to their private inputs.
 */
template QVVote(levels) {
    // --- Private Inputs ---
    signal private input secret;
    signal private input nullifier;
    signal private input voiceCredits;
    signal private input pathElements[levels];
    signal private input pathIndices[levels];
    signal private input voteWeight;
    signal private input proposalId;

    // --- Public Inputs ---
    signal public input merkleRoot;
    signal public input nullifierHash;
    signal public input newVoteCommitment;
    signal public input externalNullifier; // A value unique to this election

    // 1. Verify identity commitment is in the Merkle Tree
    component commitmentHasher = Poseidon(2);
    commitmentHasher.inputs[0] <== secret;
    commitmentHasher.inputs[1] <== nullifier;
    signal commitment <== commitmentHasher.out;

    component merkleProof = MerkleTreeChecker(levels);
    merkleProof.leaf <== commitment;
    merkleProof.root <== merkleRoot;
    for (var i = 0; i < levels; i++) {
        merkleProof.pathElements[i] <== pathElements[i];
        merkleProof.pathIndices[i] <== pathIndices[i];
    }

    // 2. Verify the nullifier to prevent double-voting
    component nullifierHasher = Poseidon(2);
    nullifierHasher.inputs[0] <== nullifier;
    nullifierHasher.inputs[1] <== externalNullifier;
    nullifierHasher.out === nullifierHash;

    // 3. Verify Quadratic Voting Logic
    // Cost of votes = voteWeight^2
    signal voteCost <== voteWeight * voteWeight;

    // Check if `voiceCredits >= voteCost`. Using a comparator for safety with large numbers.
    component gte = GreaterThan(252);
    gte.in[0] <== voiceCredits;
    gte.in[1] <== voteCost;
    gte.out === 1;

    // 4. Verify the public vote commitment
    // This proves the public commitment matches the private vote data.
    // H(proposalId, voteWeight, H(secret, nullifier))
    component voteCommitmentHasher = Poseidon(3);
    voteCommitmentHasher.inputs[0] <== proposalId;
    voteCommitmentHasher.inputs[1] <== voteWeight;
    voteCommitmentHasher.inputs[2] <== commitment; // Use the identity commitment as a salt
    voteCommitmentHasher.out === newVoteCommitment;

    // 5. Constrain voteWeight to be non-zero
    component isZero = IsZero();
    isZero.in <== voteWeight;
    isZero.out === 0;
}

// Instantiate the template for a Merkle tree of depth 16 (up to 65536 voters)
component main {public [merkleRoot, nullifierHash, newVoteCommitment, externalNullifier]} = QVVote(16);