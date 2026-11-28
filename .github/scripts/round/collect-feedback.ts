import { requiredEnv } from "../shared/env.ts";
import { removeHtmlComments, trustedAssociations } from "../shared/posts.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

type Post = {
  user: { login: string; type: string } | null;
  author_association: string;
  body?: string | null;
};

type LineComment = Post & { path: string; line?: number | null; original_line?: number | null };

const formatLineComment = (comment: LineComment) =>
  `- ${comment.path}:${comment.line ?? comment.original_line} ${removeHtmlComments(comment.body)}`;

const formatPost = (post: Post) => `- ${post.user?.login}: ${removeHtmlComments(post.body)}`;

export default async ({ github, context, core }: ScriptArguments): Promise<void> => {
  const [pull] = await github.paginate(github.rest.pulls.list, {
    ...context.repo,
    state: "open",
    head: `${context.repo.owner}:${requiredEnv("BRANCH")}`,
  });
  if (pull === undefined) {
    return;
  }
  core.setOutput("pr", pull.number);

  const query = { ...context.repo, pull_number: pull.number, issue_number: pull.number, per_page: 100 };
  const reviews = await github.paginate(github.rest.pulls.listReviews, query);
  const reviewComments = await github.paginate(github.rest.pulls.listReviewComments, query);
  const comments = await github.paginate(github.rest.issues.listComments, query);

  const loopBotLogin = requiredEnv("LOOP_BOT_LOGIN");
  const loopReview = reviews.findLast((review) => review.user?.login === loopBotLogin);
  const loopReviewedAt = loopReview?.submitted_at ?? "";
  const isHumanPostAfterLoopReview = (post: Post, postedAt: string | undefined) =>
    post.user?.type !== "Bot" && trustedAssociations.has(post.author_association) && (postedAt ?? "") > loopReviewedAt;

  const sections: string[] = [];
  if (loopReview !== undefined) {
    const loopLineComments = reviewComments.filter((comment) => comment.pull_request_review_id === loopReview.id);
    sections.push(
      ["## 前回のループのレビュー", loopReview.body, ...loopLineComments.map(formatLineComment)].join("\n"),
    );
  }
  const humanPosts = [
    ...reviews
      .filter((review) => review.body !== "" && isHumanPostAfterLoopReview(review, review.submitted_at))
      .map(formatPost),
    ...reviewComments
      .filter((comment) => isHumanPostAfterLoopReview(comment, comment.created_at))
      .map((comment) => `${formatLineComment(comment)}（${comment.user.login}）`),
    ...comments.filter((comment) => isHumanPostAfterLoopReview(comment, comment.created_at)).map(formatPost),
  ];
  if (humanPosts.length > 0) {
    sections.push(["## それ以降の人のレビューとコメント", ...humanPosts].join("\n"));
  }
  core.setOutput("text", sections.join("\n\n"));
};
