// Lines a spice file up the same way for everyone.

export function tidy(value, indent = '', width = 110) {
  const flat = inline(value);
  if (flat.length + indent.length <= width && !(isObject(value) && 'layers' in value)) return flat;
  const deeper = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((v) => deeper + tidy(v, deeper, width)).join(',\n')}\n${indent}]`;
  if (isObject(value)) {
    return `{\n${Object.entries(value).map(([k, v]) => `${deeper}${JSON.stringify(k)}: ${tidy(v, deeper, width)}`).join(',\n')}\n${indent}}`;
  }
  return flat;
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function inline(v) {
  if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
  if (isObject(v)) return `{ ${Object.entries(v).map(([k, q]) => `${JSON.stringify(k)}: ${inline(q)}`).join(', ')} }`;
  return JSON.stringify(v);
}
