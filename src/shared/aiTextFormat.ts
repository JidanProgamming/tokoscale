export function formatCleanAiText(rawText: string): string {
  if (!rawText) return '';

  let text = rawText.replace(/\r\n/g, '\n');

  // Remove markdown code block fences
  text = text.replace(/```[\w-]*\n?/g, '');
  text = text.replace(/`/g, '');

  // Remove markdown horizontal rules
  text = text.replace(/^\s*[-*_]{3,}\s*$/gm, '');

  // Remove markdown heading markers (#, ##, ###, etc.)
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');

  // Remove blockquote markers
  text = text.replace(/^\s*>\s?/gm, '');

  // Unwrap markdown bold/italic/strikethrough markers
  text = text.replace(/\*\*\*([^*]+)\*\*\*/g, '$1');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1$2');
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, '$1$2');

  // Remove leading markdown bullet symbols (*, +, •, -) while preserving numbered lists
  text = text.replace(/^(\s*)[*•+]\s+/gm, '$1');
  text = text.replace(/^(\s*)-\s+(?=[A-Za-z0-9Rp])/gm, '$1');

  // Remove any remaining stray asterisks or tildes used as AI formatting artifacts
  text = text.replace(/\*+/g, '');
  text = text.replace(/~+/g, '');

  // Collapse 3+ consecutive newlines into 2
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trim();
}
