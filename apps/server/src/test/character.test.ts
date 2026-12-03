import {
  type AuthResponse,
  type Character,
  DEFAULT_CHARACTER,
  randomCharacter,
  SKIN_TONES,
  type UserView,
} from '@playground/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { characters } from '../db/schema';
import { startTestApp } from './helpers';

let t: Awaited<ReturnType<typeof startTestApp>>;
let auth: AuthResponse;

beforeEach(async () => {
  t = await startTestApp();
  auth = await t.signIn('pat@example.com');
});
afterEach(() => t.close());

const save = (character: unknown, token = auth.accessToken) =>
  request(t.app).put('/me/character').set('authorization', `Bearer ${token}`).send({ character });

describe('character', () => {
  it('a new user has no character yet', () => {
    expect(auth.user.character).toBeNull();
  });

  it('saves the character and returns it with the profile', async () => {
    const res = await save(DEFAULT_CHARACTER).expect(200);
    expect((res.body as UserView).character).toEqual(DEFAULT_CHARACTER);

    const me = await request(t.app)
      .get('/me')
      .set('authorization', `Bearer ${auth.accessToken}`)
      .expect(200);
    expect((me.body as UserView).character).toEqual(DEFAULT_CHARACTER);
  });

  it('replaces the previous character', async () => {
    await save(DEFAULT_CHARACTER).expect(200);
    const next: Character = { ...DEFAULT_CHARACTER, hairStyle: 'bun', accessory: 'headphones' };
    const res = await save(next).expect(200);
    expect((res.body as UserView).character).toEqual(next);
  });

  it('is part of the session returned at sign-in', async () => {
    await save(DEFAULT_CHARACTER).expect(200);
    t.advance(60);
    const again = await t.signIn('pat@example.com');
    expect(again.user.character).toEqual(DEFAULT_CHARACTER);
  });

  it('accepts every randomised character', async () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 25; i++) await save(randomCharacter(random)).expect(200);
  });

  it('rejects invalid looks', async () => {
    const bad: unknown[] = [
      { ...DEFAULT_CHARACTER, skin: SKIN_TONES.length },
      { ...DEFAULT_CHARACTER, skin: -1 },
      { ...DEFAULT_CHARACTER, skin: 1.5 },
      { ...DEFAULT_CHARACTER, eyes: 'laser' },
      { ...DEFAULT_CHARACTER, hairColor: '#ff0000' },
      { ...DEFAULT_CHARACTER, accessory: undefined },
      null,
    ];
    for (const character of bad) {
      const res = await save(character).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });

  it('drops unknown fields', async () => {
    await save({ ...DEFAULT_CHARACTER, extra: 'x'.repeat(1000) }).expect(200);
    const [row] = await t.database.db
      .select()
      .from(characters)
      .where(eq(characters.userId, auth.user.id));
    expect(row?.appearance).toEqual(DEFAULT_CHARACTER);
  });

  it('treats a stored look that no longer validates as "no character"', async () => {
    await save(DEFAULT_CHARACTER).expect(200);
    await t.database.db
      .update(characters)
      .set({ appearance: { ...DEFAULT_CHARACTER, hairStyle: 'retired-style' } as never })
      .where(eq(characters.userId, auth.user.id));
    const me = await request(t.app)
      .get('/me')
      .set('authorization', `Bearer ${auth.accessToken}`)
      .expect(200);
    expect((me.body as UserView).character).toBeNull();
  });

  it('requires sign-in', async () => {
    await save(DEFAULT_CHARACTER, 'nope').expect(401);
  });
});
