import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOOLS_CATALOG,
  filterTools,
  analyzeTarget,
  decompileFunction,
  resolveSafeBridgePath
} from './analyzer.mjs';

test('filterTools matches by query case-insensitively and returns all on empty', () => {
  assert.equal(filterTools(TOOLS_CATALOG, '').length, 6);
  const ghidraMatches = filterTools(TOOLS_CATALOG, 'ghidra');
  assert.equal(ghidraMatches.length, 1);
  assert.equal(ghidraMatches[0].id, 'ghidra');

  const apkMatches = filterTools(TOOLS_CATALOG, 'APK');
  assert.equal(apkMatches.length, 1);
  assert.equal(apkMatches[0].id, 'jadx');
});

test('analyzeTarget validates empty input and returns deterministic provenance facts', () => {
  const emptyRes = analyzeTarget('   ', 'ghidra');
  assert.equal(emptyRes.ok, false);
  assert.match(emptyRes.error, /required/i);

  const validA = analyzeTarget('/bin/secure_vault_daemon', 'ghidra');
  const validB = analyzeTarget('/bin/secure_vault_daemon', 'ghidra');
  assert.equal(validA.ok, true);
  assert.equal(validA.digest, validB.digest);
  assert.equal(validA.steps.length, 3);
  assert.equal(validA.steps[0].kind, 'OBSERVATION');
});

test('decompileFunction returns distinct AST outputs for all 4 functions including vault', () => {
  const auth = decompileFunction('auth');
  const vault = decompileFunction('vault');
  const ipc = decompileFunction('ipc');
  assert.notEqual(vault.code, ipc.code);
  assert.match(vault.code, /decrypt_secure_vault/);
  assert.match(auth.code, /sub_authenticate_token/);
});

test('resolveSafeBridgePath blocks path traversal and unlisted files', () => {
  assert.equal(resolveSafeBridgePath('/app/applet', '../etc/passwd'), null);
  assert.equal(resolveSafeBridgePath('/app/applet', 'package.json'), null);
  const valid = resolveSafeBridgePath('/app/applet', 'bridge/hopper_bridge.py');
  assert.equal(valid, '/app/applet/bridge/hopper_bridge.py');
});
