/** GitHub error text for the sealed editor. Never include tokens or header values. */

const TOKEN_PATTERNS = [
  /Bearer\s+\S+/gi,
  /ghp_[A-Za-z0-9]+/g,
  /github_pat_[A-Za-z0-9_]+/g,
  /gho_[A-Za-z0-9]+/g,
  /ghu_[A-Za-z0-9]+/g,
  /ghs_[A-Za-z0-9]+/g,
  /ghr_[A-Za-z0-9]+/g,
];

export function trimGithubToken(value) {
  return String(value ?? '').trim();
}

export function redactSecrets(value) {
  let text = String(value ?? '');
  for (const pattern of TOKEN_PATTERNS) text = text.replace(pattern, '[redacted]');
  return text;
}

export function githubHeaderNames(headers) {
  const names = [];
  if (!headers || typeof headers.get !== 'function') return names;
  if (headers.get('x-accepted-github-permissions')) names.push('x-accepted-github-permissions');
  if (headers.get('x-oauth-scopes')) names.push('x-oauth-scopes');
  return names;
}

export function githubErrorText(data) {
  const parts = [];
  if (data && typeof data.message === 'string' && data.message.trim()) parts.push(data.message.trim());
  if (data && Array.isArray(data.errors)) {
    for (const item of data.errors) {
      if (!item) continue;
      if (typeof item === 'string' && item.trim()) parts.push(item.trim());
      else if (typeof item.message === 'string' && item.message.trim()) parts.push(item.message.trim());
    }
  }
  return redactSecrets(parts.join(' ')).replace(/\s+/g, ' ').trim().slice(0, 180);
}

function permissionHint(headers) {
  const names = githubHeaderNames(headers);
  if (!names.length) return '';
  return ` GitHub sent ${names.join(' and ')}.`;
}

export function safeGithubMessage(status, message, headers) {
  const text = githubErrorText({ message });
  const code = Number(status) || 0;
  if (code === 401 || code === 403) {
    const reason = text ? `${code}: ${text}` : String(code);
    return `GitHub rejected GITHUB_TOKEN (${reason}). It needs Contents: Read and write on Origin-pod/OriginByte.${permissionHint(headers)}`;
  }
  if (/identical/i.test(text)) return 'identical';
  if (code === 409) return 'That file changed on GitHub. Open it again, then save.';
  if (code === 404) {
    return text
      ? `GitHub could not find that file on the configured branch (${code}: ${text}).`
      : 'GitHub could not find that file on the configured branch.';
  }
  if (code === 422) {
    return text ? `GitHub rejected the save (${code}: ${text}).` : 'GitHub rejected the save (422).';
  }
  if (text) return `GitHub returned an error (${code}: ${text}).${permissionHint(headers)}`;
  return code ? `GitHub returned an error (${code}).` : 'GitHub returned an error.';
}

export function githubLogLine(action, status, message, headers) {
  const names = githubHeaderNames(headers);
  const bits = [`void-admin ${action}`, `status=${Number(status) || 0}`, redactSecrets(message)];
  if (names.length) bits.push(`headers=${names.join(',')}`);
  return bits.join(' ');
}
