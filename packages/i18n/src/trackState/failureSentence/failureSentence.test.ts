import { describe, expect, it } from 'vitest';

import { FailureKind } from '@playliberty/contracts';

import { catalogs } from '../../catalogs/catalogs.js';
import { createTranslator } from '../../createTranslator/createTranslator.js';
import { Language } from '../../types.js';
import { failureSentence } from './failureSentence.js';

const t = createTranslator(catalogs[Language.English], Language.English);

describe('failureSentence', () => {
  it('names each stored kind in the catalog sentence', () => {
    expect(failureSentence(t, FailureKind.Blocked)).toBe(
      'YouTube blocked this download.'
    );
    expect(failureSentence(t, FailureKind.SignIn)).toBe(
      'YouTube asked for a sign-in before this download.'
    );
    expect(failureSentence(t, FailureKind.Private)).toBe(
      'This video is private.'
    );
    expect(failureSentence(t, FailureKind.Unavailable)).toBe(
      'This video is no longer available.'
    );
    expect(failureSentence(t, FailureKind.Network)).toBe(
      'YouTube could not be reached.'
    );
  });

  it('names the sign-in challenge in French too', () => {
    const fr = createTranslator(catalogs[Language.French], Language.French);

    expect(failureSentence(fr, FailureKind.SignIn)).toBe(
      'YouTube a demandé une connexion avant ce téléchargement.'
    );
  });

  it('falls back to one sentence for an unknown or absent kind', () => {
    expect(failureSentence(t, FailureKind.Unknown)).toBe(
      'The download failed.'
    );
    expect(failureSentence(t, null)).toBe('The download failed.');
  });
});
