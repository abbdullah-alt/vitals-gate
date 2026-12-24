import { PR_COMMENT_MARKER } from "./markdown.js";

export interface PrCommentTarget {
  token: string;
  repository: string; // "owner/repo"
  prNumber: number;
  apiBaseUrl?: string;
}

interface GitHubIssueComment {
  id: number;
  body?: string;
}

/**
 * Posts or updates a single vitals-gate PR comment identified by PR_COMMENT_MARKER.
 */
export async function upsertPrComment(target: PrCommentTarget, markdownBody: string): Promise<{ action: "created" | "updated"; id: number }> {
  const apiBase = (target.apiBaseUrl ?? "https://api.github.com").replace(/\/+$/, "");
  const headers = {
    Authorization: `Bearer ${target.token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const listUrl = `${apiBase}/repos/${target.repository}/issues/${target.prNumber}/comments?per_page=100`;
  const listRes = await fetch(listUrl, { headers });
  if (!listRes.ok) {
    throw new Error(`Failed to list PR comments (${listRes.status}): ${await listRes.text()}`);
  }

  const comments = (await listRes.json()) as GitHubIssueComment[];
  const existing = comments.find((c) => typeof c.body === "string" && c.body.includes(PR_COMMENT_MARKER));

  if (existing) {
    const patchUrl = `${apiBase}/repos/${target.repository}/issues/comments/${existing.id}`;
    const patchRes = await fetch(patchUrl, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ body: markdownBody }),
    });
    if (!patchRes.ok) {
      throw new Error(`Failed to update PR comment (${patchRes.status}): ${await patchRes.text()}`);
    }
    return { action: "updated", id: existing.id };
  }

  const createUrl = `${apiBase}/repos/${target.repository}/issues/${target.prNumber}/comments`;
  const createRes = await fetch(createUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ body: markdownBody }),
  });
  if (!createRes.ok) {
    throw new Error(`Failed to create PR comment (${createRes.status}): ${await createRes.text()}`);
  }
  const created = (await createRes.json()) as GitHubIssueComment;
  return { action: "created", id: created.id };
}
