import { describe, expect, it } from 'vitest';
import { linkPath } from './links';

describe('linkPath', () => {
  it('turns app and web links into in-app paths', () => {
    expect(linkPath('officeplayground://r/team#k=abc')).toBe('/r/team#k=abc');
    expect(linkPath('https://play.example.com/r/team/#k=abc')).toBe('/r/team#k=abc');
    expect(linkPath('https://play.example.com/')).toBe('/');
    expect(linkPath('officeplayground://')).toBe('/');
  });

  it('ignores anything else', () => {
    expect(linkPath('not a url')).toBeNull();
    expect(linkPath('https://play.example.com/admin')).toBeNull();
    expect(linkPath('officeplayground://r/a/b')).toBeNull();
  });
});
