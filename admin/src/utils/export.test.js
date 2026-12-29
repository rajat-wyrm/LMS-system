
import { describe, it, expect } from 'vitest';
import { escapeCSVCell } from './export';

describe('CSV formula injection protection', () => {
  it('neutralizes formula-like strings', () => {
    expect(escapeCSVCell('=1+1')).toBe("\"'=1+1\"");
    expect(escapeCSVCell('+SUM(A1:A5)')).toBe("\"'+SUM(A1:A5)\"");
    expect(escapeCSVCell('@example')).toBe("\"'@example\"");
  });

  it('protects formula-like strings with leading whitespace', () => {
    expect(escapeCSVCell(' =1+1')).toBe("\"' =1+1\"");
    expect(escapeCSVCell('\t=1+1')).toBe("\"'\t=1+1\"");
  });

  it('preserves genuine numeric values', () => {
    expect(escapeCSVCell(500)).toBe('"500"');
    expect(escapeCSVCell(-500)).toBe('"-500"');
  });

  it('escapes commas and double quotes', () => {
    expect(escapeCSVCell('Hello, World')).toBe('"Hello, World"');
    expect(escapeCSVCell('He said "Hello"')).toBe('"He said ""Hello"""');
  });

  it('handles null and undefined values', () => {
    expect(escapeCSVCell(null)).toBe('""');
    expect(escapeCSVCell(undefined)).toBe('""');
  });
});
