import type { Branch } from './types';

export class BranchError extends Error {}

/** Hierarchy is organizational metadata, never an authorization grant. */
export function branchTrail(branches: Branch[], id: string): Branch[] {
  const byId = new Map(branches.map((branch) => [branch.id, branch]));
  const trail: Branch[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

export function branchRows(branches: Branch[]) {
  const children = new Map<string | null, Branch[]>();
  const ids = new Set(branches.map((branch) => branch.id));
  for (const branch of branches) {
    const parent =
      branch.parentId && ids.has(branch.parentId) ? branch.parentId : null;
    children.set(parent, [...(children.get(parent) || []), branch]);
  }
  const rows: { branch: Branch; depth: number; path: string }[] = [];
  const seen = new Set<string>();
  function visit(branch: Branch, depth: number) {
    if (seen.has(branch.id)) return;
    seen.add(branch.id);
    rows.push({
      branch,
      depth,
      path: branchTrail(branches, branch.id)
        .map((item) => item.name)
        .join(' / '),
    });
    for (const child of (children.get(branch.id) || []).sort((a, b) =>
      a.name.localeCompare(b.name)
    ))
      visit(child, depth + 1);
  }
  for (const root of (children.get(null) || []).sort((a, b) =>
    a.name.localeCompare(b.name)
  ))
    visit(root, 0);
  // Keep malformed historical structures inspectable, without looping forever.
  for (const branch of branches) if (!seen.has(branch.id)) visit(branch, 0);
  return rows;
}

export function validateBranchChange(
  branches: Branch[],
  proposed: Branch
): Branch {
  const name = proposed.name.trim();
  if (!name || name.length > 100)
    throw new BranchError('Enter a branch name of 1–100 characters.');
  const location = proposed.location.trim();
  if (location.length > 200)
    throw new BranchError('Location must be 200 characters or fewer.');
  const parentId = proposed.parentId || null;
  if (parentId === proposed.id)
    throw new BranchError('A branch cannot report to itself.');
  if (parentId && !branches.some((branch) => branch.id === parentId))
    throw new BranchError('Parent branch not found in this workspace.');
  if (
    parentId &&
    branchTrail(branches, parentId).some((branch) => branch.id === proposed.id)
  )
    throw new BranchError('A branch cannot report to one of its descendants.');
  const key = name.normalize('NFKC').toLowerCase();
  if (
    branches.some(
      (branch) =>
        branch.id !== proposed.id &&
        (branch.parentId || null) === parentId &&
        branch.name.normalize('NFKC').trim().toLowerCase() === key
    )
  )
    throw new BranchError(
      'A branch with this name already exists under that parent.'
    );
  return { id: proposed.id, name, location, parentId };
}
