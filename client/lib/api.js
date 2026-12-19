export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    throw Object.assign(new Error(data?.error || 'Request failed'), { status: res.status, issues: data?.issues || [] });
  }
  return data;
}

export const errorText = (err) => [err.message, ...(err.issues || []).map((i) => i.message)].filter((v, i, a) => a.indexOf(v) === i).join('. ');
