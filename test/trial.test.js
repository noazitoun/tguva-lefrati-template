import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTrialReel } from '../src/instagram.js';

// ריל נסיוני מזוהה רק בצירוף של שני השדות. אם אחד מהם חסר, זה ריל רגיל,
// ואסור שתופיע תווית "נסיוני" על ריל שאפשר להגיב עליו
test('ריל שלא שותף לפיד הוא נסיוני', () => {
  assert.equal(isTrialReel({ media_product_type: 'REELS', is_shared_to_feed: false }), true);
});

test('ריל ששותף לפיד אינו נסיוני', () => {
  assert.equal(isTrialReel({ media_product_type: 'REELS', is_shared_to_feed: true }), false);
});

test('פוסט רגיל אינו נסיוני, גם בלי השדה', () => {
  assert.equal(isTrialReel({ media_product_type: 'FEED', media_type: 'IMAGE' }), false);
  assert.equal(isTrialReel({ media_type: 'CAROUSEL_ALBUM' }), false);
});

test('שדה חסר אינו נחשב נסיוני', () => {
  // undefined אינו false. בלי ההבחנה הזאת כל ריל היה מסומן נסיוני
  assert.equal(isTrialReel({ media_product_type: 'REELS' }), false);
});

test('ערך ריק לא מפיל', () => {
  assert.equal(isTrialReel(null), false);
  assert.equal(isTrialReel(undefined), false);
});
