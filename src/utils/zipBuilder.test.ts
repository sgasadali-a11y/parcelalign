import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipBytes, computeCrc32 } from './zipBuilder';

test('computeCrc32 matches standard IEEE 802.3 check value for 123456789', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipBytes emits valid PKZIP signatures and entry counts', () => {
  const enc = new TextEncoder();
  const zip = buildZipBytes([
    { name: 'plot-vertical.txt', data: enc.encode('hello world') },
    { name: 'crops/side-1.txt', data: enc.encode('side 1 data') },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // First 4 bytes must be Local File Header signature 0x04034b50
  assert.equal(view.getUint32(0, true), 0x04034b50);

  // Last 22 bytes must be End of Central Directory signature 0x06054b50
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  // Total entries count at EOCD + 10
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});
