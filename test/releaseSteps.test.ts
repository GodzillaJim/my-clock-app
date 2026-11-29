import { describe, expect, it } from 'vitest';
import {
  artifactProblems,
  expectedArtifacts,
  localOnlyTags,
  parseNextVersion,
  preflightProblems,
  releaseNotes,
  remoteTagNames,
} from '../scripts/releaseSteps.mjs';

const ready = {
  status: '',
  branch: 'main',
  head: 'abc',
  originMain: 'abc',
  ghSignedIn: true,
  localOnlyTags: [] as string[],
  remoteTags: ['v0.1.0'],
  next: '0.2.0' as string | null,
};

describe('preflightProblems', () => {
  it('lets a clean, pushed main with a new version through', () => {
    expect(preflightProblems(ready)).toEqual([]);
  });

  it('names each reason not to release', () => {
    const problems = preflightProblems({
      ...ready,
      status: ' M src/App.tsx',
      branch: 'feature',
      head: 'def',
      ghSignedIn: false,
      localOnlyTags: ['v2.1.0'],
      next: '0.1.0',
      remoteTags: ['v0.1.0'],
    });
    expect(problems).toHaveLength(6);
    expect(problems.join('\n')).toMatch(/changes/);
    expect(problems.join('\n')).toMatch(/not feature/);
    expect(problems.join('\n')).toMatch(/origin\/main/);
    expect(problems.join('\n')).toMatch(/gh auth login/);
    expect(problems.join('\n')).toMatch(/git tag -d v2\.1\.0/);
    expect(problems.join('\n')).toMatch(/v0\.1\.0 is already on GitHub/);
  });

  it('stops when the next version is unknown', () => {
    expect(preflightProblems({ ...ready, next: null })).toEqual([
      'Could not work out the next version from commit-and-tag-version.',
    ]);
  });
});

describe('tags', () => {
  it('reads tag names from ls-remote, skipping peeled entries', () => {
    const out = 'aaa\trefs/tags/v0.1.0\nbbb\trefs/tags/v0.1.0^{}\r\nccc\trefs/heads/main\n';
    expect(remoteTagNames(out)).toEqual(['v0.1.0']);
    expect(remoteTagNames('')).toEqual([]);
  });

  it('finds version tags that were never pushed', () => {
    expect(localOnlyTags(['v0.1.0', 'v2.1.0', 'wip'], ['v0.1.0'])).toEqual(['v2.1.0']);
  });
});

describe('parseNextVersion', () => {
  it('reads the bump from the dry-run output', () => {
    const out =
      '✔ bumping version in package.json from 0.1.0 to 0.2.0\n✔ bumping version in package-lock.json';
    expect(parseNextVersion(out)).toEqual({ from: '0.1.0', to: '0.2.0' });
    expect(parseNextVersion('nothing here')).toBeNull();
  });
});

describe('artifactProblems', () => {
  const files = Object.values(expectedArtifacts('0.2.0'));
  const latest = [
    'version: 0.2.0',
    'files:',
    '  - url: FocusSessions-Setup-0.2.0.exe',
    '    sha512: abc==',
    'path: FocusSessions-Setup-0.2.0.exe',
    'sha512: abc==',
  ].join('\n');

  it('names the files with no spaces, which GitHub would rename', () => {
    expect(files.every((name) => !name.includes(' '))).toBe(true);
    expect(files).toContain('FocusSessions-0.2.0-portable.exe');
  });

  it('passes a complete build', () => {
    expect(artifactProblems('0.2.0', [...files, 'win-unpacked'], latest)).toEqual([]);
  });

  it('flags missing files and an update file for another version', () => {
    expect(artifactProblems('0.2.0', ['latest.yml'], latest)).toHaveLength(3);
    expect(artifactProblems('0.3.0', Object.values(expectedArtifacts('0.3.0')), latest)).toEqual([
      'latest.yml is not for 0.3.0.',
      'latest.yml does not point at FocusSessions-Setup-0.3.0.exe.',
    ]);
    expect(
      artifactProblems('0.2.0', files, 'version: 0.2.0\npath: FocusSessions-Setup-0.2.0.exe'),
    ).toEqual(['latest.yml has no checksum.']);
  });
});

describe('releaseNotes', () => {
  const changelog = [
    '# Changelog',
    '',
    '## [0.3.0](https://example.com/compare/v0.2.1...v0.3.0) (2026-12-10)',
    '',
    '### Features',
    '',
    '* jump list',
    '',
    '### [0.2.1](https://example.com/compare/v0.2.0...v0.2.1) (2026-12-05)',
    '',
    '### Bug Fixes',
    '',
    '* a fix',
    '',
    '## [0.2.0](https://example.com/compare/v0.1.0...v0.2.0) (2026-12-01)',
    '',
    '* first',
  ].join('\n');

  it('takes the section for that version, minor or patch', () => {
    expect(releaseNotes(changelog, '0.3.0')).toBe('### Features\n\n* jump list');
    expect(releaseNotes(changelog, '0.2.1')).toBe('### Bug Fixes\n\n* a fix');
    expect(releaseNotes(changelog, '0.2.0')).toBe('* first');
  });

  it('is empty for a version not in the changelog', () => {
    expect(releaseNotes(changelog, '9.9.9')).toBe('');
  });
});
