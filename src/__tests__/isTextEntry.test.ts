import { describe, expect, it } from 'vitest';
import { isTextEntry } from '@/features/isTextEntry';

const input = (type: string) => Object.assign(document.createElement('input'), { type });

describe('isTextEntry', () => {
  it('is true where keys type text', () => {
    expect(isTextEntry(input('text'))).toBe(true);
    expect(isTextEntry(input('number'))).toBe(true);
    expect(isTextEntry(document.createElement('textarea'))).toBe(true);
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    expect(isTextEntry(editable)).toBe(true);
  });

  it('is false for controls that take no typing, and for the page', () => {
    expect(isTextEntry(input('checkbox'))).toBe(false);
    expect(isTextEntry(input('radio'))).toBe(false);
    expect(isTextEntry(document.createElement('button'))).toBe(false);
    expect(isTextEntry(document.body)).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});
