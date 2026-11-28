# Simulation model

The simulation loads neighborhood issues and independent reporter counts and builds a set of selected issue IDs. It rejects resolved issues and IDs outside the selected neighborhood. The baseline score comes from the normal score function. The simulated state removes the selected issue burdens in memory. Running a scenario performs zero issue updates. Saving stores a separate owner-scoped result record.

Estimated costs are base category costs multiplied by severity (1, 2, 3, 4). Base costs in INR are 18,000 for road damage, 6,500 for garbage, 8,000 for streetlights, 12,500 for water leaks and 10,000 for other infrastructure. A budget deficit is displayed explicitly. Saved outcomes preserve the original modeled result for later comparison.

The planner maximizes the sum of modeled priority benefits using 0/1 knapsack. Each issue can appear once. Optional category constraints determine eligibility. Mandatory issues are included first and their costs reduce the optimization budget. All costs are multiples of ₹500, and the budget capacity is rounded down to those units without removing a feasible combination. Repair costs and possible score changes are illustrative, with no infrastructure physics or outcome forecasting.
