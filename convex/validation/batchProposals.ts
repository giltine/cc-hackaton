/**
 * Shared validation logic for batchProposal parameters.
 * Used by both batchProposals.approve and stampas.internal.create mutations.
 */

/**
 * Validates that the kind-specific requirements are met for a batch proposal.
 * 
 * @param kind - The batch proposal kind ("run", "fix", or "review")
 * @param issues - Optional array of issue numbers (required for "run")
 * @param prNumber - Optional PR number (required for "fix" and "review")
 * @throws Error if validation fails
 */
export function validateBatchProposalParams(
  kind: string,
  issues?: number[],
  prNumber?: number
): void {
  if (kind === "run" && (!issues || issues.length === 0)) {
    throw new Error("kind 'run' requires non-empty issues array");
  }
  if ((kind === "fix" || kind === "review") && prNumber === undefined) {
    throw new Error(`kind '${kind}' requires prNumber`);
  }
}
