/*
 * Rejects a comment over the 3/2 line budget, an empty comment, or
 * commented-out code. A tool directive is not prose.
 */

const DIRECTIVE =
  /(eslint-disable|@ts-(expect-error|ignore|nocheck)|prettier-ignore|stylelint-disable|NOLINT|istanbul ignore|c8 ignore|@generated|@vitest-environment|@jest-environment|@type\b)/;

const CODE_START =
  /^\s*(const|let|var|return|if|for|while|function|class|import|export|await|async|throw|try|catch)\b/;

const HEADER_MAX = 3;
const SITE_MAX = 2;

function isDirective(value) {
  return DIRECTIVE.test(value);
}

function isEmpty(value) {
  return !/[A-Za-z0-9]/.test(value);
}

function isCode(value) {
  const body = value.replace(/^\*+/, '').trim();

  return CODE_START.test(body) || /;\s*$/.test(body) || /=>/.test(body);
}

/* Adjacent // lines are one comment. A token between them starts a new one. */
function groupsFor(comments, tokens) {
  const groups = [];

  for (const comment of comments) {
    const last = groups[groups.length - 1];
    let join = false;

    if (last && last.parts[0].type === 'Line' && comment.type === 'Line') {
      const prev = last.parts[last.parts.length - 1];

      join =
        prev.loc.end.line + 1 === comment.loc.start.line &&
        !tokens.some(
          token =>
            token.range[0] >= prev.range[1] && token.range[0] < comment.range[0]
        );
    }

    if (join) {
      last.parts.push(comment);
    } else {
      groups.push({ parts: [comment] });
    }
  }

  return groups;
}

/* A line that holds only a marker or a star is not content. */
function contentLinesFor(group) {
  if (group.parts[0].type === 'Line') {
    return group.parts.filter(part => part.value.trim().length > 0).length;
  }

  return group.parts[0].value
    .split('\n')
    .filter(line => line.replace(/^\s*\*?\s*/, '').length > 0).length;
}

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Reject a comment over the 3/2 budget, an empty comment, or commented-out code.'
    },
    schema: [],
    messages: {
      budget: 'A {{kind}} is {{lines}} lines. The budget is {{max}}.',
      empty: 'Empty comment. Remove it.',
      code: 'Commented-out code. Remove it.'
    }
  },
  create(context) {
    const sourceCode = context.sourceCode;

    return {
      Program() {
        const comments = sourceCode
          .getAllComments()
          .filter(comment => comment.type !== 'Shebang');

        if (comments.length === 0) {
          return;
        }

        const tokens = sourceCode.getTokens(sourceCode.ast);
        const firstToken = tokens[0];
        const groups = groupsFor(comments, tokens);

        groups.forEach((group, index) => {
          const first = group.parts[0];
          const value = group.parts.map(part => part.value).join('\n');

          if (isDirective(value)) {
            return;
          }

          const header =
            index === 0 &&
            (firstToken === undefined || first.range[0] < firstToken.range[0]);
          const max = header ? HEADER_MAX : SITE_MAX;
          const lines = contentLinesFor(group);

          if (lines > max) {
            context.report({
              node: first,
              messageId: 'budget',
              data: { kind: header ? 'file header' : 'comment', lines, max }
            });
          }

          if (isEmpty(value)) {
            context.report({ node: first, messageId: 'empty' });
          } else if (isCode(value)) {
            context.report({ node: first, messageId: 'code' });
          }
        });
      }
    };
  }
};
