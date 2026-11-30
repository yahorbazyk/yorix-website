export type Representation = 'html' | 'markdown' | 'unacceptable';

// A more specific media range overrides a wildcard, including q=0.
export function representation(accept: string | null): Representation {
  const ranges = (accept?.trim() || '*/*').split(',').map((part) => {
    const [type, ...parameters] = part.trim().toLowerCase().split(';');
    const parameter = parameters.find((value) => value.trim().startsWith('q='));
    const q = parameter ? Number(parameter.trim().slice(2)) : 1;
    return { type: type.trim(), q: Number.isFinite(q) && q >= 0 && q <= 1 ? q : 0 };
  });
  const quality = (type: string) => {
    for (const candidate of [type, `${type.split('/')[0]}/*`, '*/*']) {
      const matches = ranges.filter((range) => range.type === candidate);
      if (matches.length) return Math.max(...matches.map((range) => range.q));
    }
    return 0;
  };
  const html = quality('text/html');
  const markdown = quality('text/markdown');
  if (!html && !markdown) return 'unacceptable';
  return ranges.some((range) => range.type === 'text/markdown' && range.q > 0) && markdown >= html ? 'markdown' : 'html';
}

export function appendVary(headers: Headers, token: string) {
  const values = (headers.get('Vary') || '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!values.some((value) => value.toLowerCase() === token.toLowerCase())) values.push(token);
  headers.set('Vary', values.join(', '));
}
