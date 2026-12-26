import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  githubErrorText,
  githubHeaderNames,
  githubLogLine,
  redactSecrets,
  safeGithubMessage,
  trimGithubToken,
} from '../netlify/edge-shared/github-errors.js';

function headers(map) {
  return {
    get(name) {
      return map[String(name).toLowerCase()] || null;
    },
  };
}

test('GITHUB_TOKEN is trimmed before it is sent to GitHub', () => {
  assert.equal(trimGithubToken('  ghp_exampleTokenValue  \n'), 'ghp_exampleTokenValue');
  assert.equal(trimGithubToken('\ngithub_pat_example_token\t'), 'github_pat_example_token');
  assert.equal(trimGithubToken(''), '');
  assert.equal(trimGithubToken(null), '');
});

test('GitHub errors never keep tokens and keep the real 401/403/422 reason', () => {
  assert.equal(redactSecrets('Bearer ghp_abc123 and github_pat_zzz_yyy'), '[redacted] and [redacted]');
  assert.doesNotMatch(redactSecrets('token ghp_abc123XYZ'), /ghp_/);
  assert.doesNotMatch(redactSecrets('token github_pat_abc_123'), /github_pat_/);

  const forbidden = safeGithubMessage(
    403,
    'Resource not accessible by personal access token ghp_shouldNotLeak',
    headers({ 'x-accepted-github-permissions': 'contents=write' }),
  );
  assert.match(forbidden, /GitHub rejected GITHUB_TOKEN \(403: Resource not accessible by personal access token/);
  assert.match(forbidden, /Contents: Read and write on Origin-pod\/OriginByte/);
  assert.match(forbidden, /x-accepted-github-permissions/);
  assert.doesNotMatch(forbidden, /ghp_/);
  assert.doesNotMatch(forbidden, /contents=write/);

  const unauthorized = safeGithubMessage(401, 'Bad credentials', headers({ 'x-oauth-scopes': 'repo' }));
  assert.match(unauthorized, /GitHub rejected GITHUB_TOKEN \(401: Bad credentials\)/);
  assert.match(unauthorized, /x-oauth-scopes/);
  assert.doesNotMatch(unauthorized, /\brepo\b/);

  const invalid = safeGithubMessage(422, '"sha" wasn\'t supplied.');
  assert.equal(invalid, 'GitHub rejected the save (422: "sha" wasn\'t supplied.).');
  assert.equal(safeGithubMessage(422, 'identical content'), 'identical');

  const joined = githubErrorText({
    message: 'Validation Failed',
    errors: [{ message: 'sha wasn\'t supplied' }],
  });
  assert.match(joined, /Validation Failed/);
  assert.match(joined, /sha wasn't supplied/);
});

test('GitHub log lines keep header names and drop header values', () => {
  const line = githubLogLine(
    'write src/content/blog/example.md',
    403,
    'GitHub rejected GITHUB_TOKEN (403: Resource not accessible by personal access token).',
    headers({
      'x-accepted-github-permissions': 'contents=write',
      'x-oauth-scopes': 'repo, gist',
    }),
  );
  assert.match(line, /status=403/);
  assert.match(line, /x-accepted-github-permissions/);
  assert.match(line, /x-oauth-scopes/);
  assert.doesNotMatch(line, /contents=write/);
  assert.doesNotMatch(line, /gist/);
  assert.deepEqual(
    githubHeaderNames(headers({ 'x-accepted-github-permissions': 'contents=write' })),
    ['x-accepted-github-permissions'],
  );
});

test('void-admin trims the token, logs GitHub failures, and exposes a protected health route', async () => {
  const admin = await readFile(new URL('../netlify/edge-functions/void-admin.js', import.meta.url), 'utf8');
  assert.match(admin, /trimGithubToken\(Netlify\.env\.get\('GITHUB_TOKEN'\)\)/);
  assert.match(admin, /Bearer \$\{trimGithubToken\(token\)\}/);
  assert.match(admin, /console\.error\(githubLogLine/);
  assert.match(admin, /\/api\/void-admin\/health/);
  assert.match(admin, /\/api\/void-admin\/status/);
  assert.match(admin, /requireAdmin/);
  assert.doesNotMatch(admin, /console\.(?:error|log|info)\([^)]*token/);
  assert.doesNotMatch(admin, /GITHUB_TOKEN\. It needs Contents: Read and write on Origin-pod\/OriginByte\.'/);
});
