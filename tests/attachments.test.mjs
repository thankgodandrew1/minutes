import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FILE_STORAGE_MB,
  DEFAULT_MAX_VIDEO_MB,
  MAX_STANDARD_ATTACHMENT_BYTES,
  matchesFileSignature,
  parseByteRange,
  uploadAllowance,
  uploadLimits,
} from '../src/lib/minutes/attachments.ts';

const MB = 1024 * 1024;

test('video and storage limits are configurable within safe bounds', () => {
  assert.deepEqual(uploadLimits({}), {
    standardBytes: 25 * MB,
    videoBytes: DEFAULT_MAX_VIDEO_MB * MB,
    storageBytes: DEFAULT_FILE_STORAGE_MB * MB,
  });
  const configured = uploadLimits({
    MINUTES_MAX_VIDEO_MB: '750',
    MINUTES_FILE_STORAGE_MB: '20480',
  });
  assert.equal(configured.videoBytes, 750 * MB);
  assert.equal(configured.storageBytes, 20480 * MB);
  for (const value of ['0', '-5', '4096', '12.5', 'lots', ''])
    assert.equal(
      uploadLimits({ MINUTES_MAX_VIDEO_MB: value }).videoBytes,
      DEFAULT_MAX_VIDEO_MB * MB,
      value
    );
  assert.equal(
    uploadLimits({ MINUTES_MAX_VIDEO_MB: '750' }).standardBytes,
    MAX_STANDARD_ATTACHMENT_BYTES
  );
});

test('videos get the video limit while other files keep 25 MB', () => {
  const limits = uploadLimits({
    MINUTES_MAX_VIDEO_MB: '300',
    MINUTES_FILE_STORAGE_MB: '10000',
  });
  assert.equal(
    uploadAllowance('video/mp4', limits, limits.storageBytes).bytes,
    300 * MB
  );
  assert.equal(
    uploadAllowance('video/quicktime', limits, limits.storageBytes).bytes,
    300 * MB
  );
  assert.equal(
    uploadAllowance('application/pdf', limits, limits.storageBytes).bytes,
    25 * MB
  );
  assert.match(
    uploadAllowance('video/mp4', limits, limits.storageBytes).message,
    /300 MB limit for videos/
  );
});

test('remaining storage caps an upload and explains why', () => {
  const limits = uploadLimits({ MINUTES_MAX_VIDEO_MB: '300' });
  const allowance = uploadAllowance('video/mp4', limits, 40 * MB);
  assert.equal(allowance.bytes, 40 * MB);
  assert.match(
    allowance.message,
    /Not enough file storage left: 40 MB available/
  );
  assert.equal(uploadAllowance('image/png', limits, -5).bytes, 0);
});

test('byte ranges support video playback and seeking', () => {
  const size = 1000;
  assert.equal(parseByteRange(undefined, size), null);
  assert.deepEqual(parseByteRange('bytes=0-', size), { start: 0, end: 999 });
  assert.deepEqual(parseByteRange('bytes=0-1', size), { start: 0, end: 1 });
  assert.deepEqual(parseByteRange('bytes=500-1999', size), {
    start: 500,
    end: 999,
  });
  assert.deepEqual(parseByteRange('bytes=-100', size), {
    start: 900,
    end: 999,
  });
  assert.deepEqual(parseByteRange('bytes=-5000', size), { start: 0, end: 999 });
  assert.equal(parseByteRange('bytes=1000-', size), 'unsatisfiable');
  assert.equal(parseByteRange('bytes=-0', size), 'unsatisfiable');
  // Malformed, reversed or multi-part ranges fall back to the whole file.
  for (const header of [
    'bytes=5-2',
    'bytes=0-1,5-6',
    'items=0-1',
    'bytes=-',
    'bytes=a-b',
  ])
    assert.equal(parseByteRange(header, size), null, header);
});

test('QuickTime videos from iPhones are recognized by content, not by name', () => {
  const mov = Buffer.concat([
    Buffer.from([0, 0, 0, 20]),
    Buffer.from('ftypqt  '),
    Buffer.alloc(8),
  ]);
  assert.equal(matchesFileSignature('video/quicktime', mov), true);
  assert.equal(
    matchesFileSignature(
      'video/quicktime',
      Buffer.from('<script>alert(1)</script>')
    ),
    false
  );
  assert.equal(
    matchesFileSignature('video/mp4', Buffer.from('not really a video')),
    false
  );
});
