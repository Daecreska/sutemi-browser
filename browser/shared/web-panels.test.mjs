import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WEB_PANEL_PRESETS,
  addCustomWebPanel,
  clampPanelWidth,
  closeSplitState,
  createSplitState,
  resolvePanelSuspendMinutes,
  shouldSuspendPanel,
  swapSplitTabs,
  toggleSplitOrientation,
  validateWebPanelUrl,
} from './web-panels.mjs';

test('DEFAULT_WEB_PANEL_PRESETS are all lazyCreate and safe', () => {
  assert.ok(DEFAULT_WEB_PANEL_PRESETS.length >= 4);
  for (const preset of DEFAULT_WEB_PANEL_PRESETS) {
    assert.equal(preset.lazyCreate, true);
    const check = validateWebPanelUrl(preset.url, { localOnly: Boolean(preset.localOnly) });
    assert.equal(check.ok, true, `Preset ${preset.id} failed validation: ${check.error}`);
  }
});

test('validateWebPanelUrl allows https and loopback http, blocks dangerous schemes and remote http', () => {
  assert.equal(validateWebPanelUrl('https://web.telegram.org').ok, true);
  assert.equal(validateWebPanelUrl('http://127.0.0.1:11434', { localOnly: true }).ok, true);
  assert.equal(validateWebPanelUrl('http://localhost:1234', { localOnly: true }).ok, true);
  assert.equal(validateWebPanelUrl('https://example.com', { localOnly: true }).ok, false);
  assert.equal(validateWebPanelUrl('http://example.com').ok, false);
  assert.equal(validateWebPanelUrl('javascript:alert(1)').ok, false);
  assert.equal(validateWebPanelUrl('data:text/html,<script>').ok, false);
  assert.equal(validateWebPanelUrl('file:///C:/Windows').ok, false);
});

test('panel auto-suspend respects memory profiles, game mode, and active WebRTC/audio', () => {
  assert.equal(resolvePanelSuspendMinutes({ memoryProfile: 'balanced' }), 10);
  assert.equal(resolvePanelSuspendMinutes({ memoryProfile: 'memory-saver' }), 3);
  assert.equal(resolvePanelSuspendMinutes({ memoryProfile: 'ultra-light' }), 2);
  assert.equal(resolvePanelSuspendMinutes({ memoryProfile: 'balanced', gameMode: true }), 0);

  const now = 10 * 60_000;
  assert.equal(shouldSuspendPanel({ created: true, open: false, lastClosedAt: 0, audioPlaying: false, webrtcActive: false }, now, 0), true);
  assert.equal(shouldSuspendPanel({ created: true, open: false, lastClosedAt: 0, audioPlaying: false, webrtcActive: true }, now, 0), false);
  assert.equal(shouldSuspendPanel({ created: true, open: false, lastClosedAt: 0, audioPlaying: true, webrtcActive: false }, now, 0), false);
  assert.equal(shouldSuspendPanel({ created: true, open: false, lastClosedAt: 8 * 60_000 }, now, 3), false);
  assert.equal(shouldSuspendPanel({ created: true, open: false, lastClosedAt: 6 * 60_000 }, now, 3), true);
});

test('custom panels and Split View transitions preserve second tab on close', () => {
  const added = addCustomWebPanel(DEFAULT_WEB_PANEL_PRESETS, { title: 'Matrix', url: 'https://app.element.io' });
  assert.equal(added.ok, true);
  assert.equal(added.panels.length, DEFAULT_WEB_PANEL_PRESETS.length + 1);
  assert.equal(clampPanelWidth(120), 280);
  assert.equal(clampPanelWidth(999), 680);

  let split = createSplitState({ primaryTabId: 'tab-1', secondaryTabId: 'tab-2', ratio: 0.95 });
  assert.equal(split.active, true);
  assert.equal(split.ratio, 0.8);
  split = swapSplitTabs(split);
  assert.equal(split.primaryTabId, 'tab-2');
  assert.equal(split.secondaryTabId, 'tab-1');
  split = toggleSplitOrientation(split);
  assert.equal(split.orientation, 'vertical');

  const closed = closeSplitState(split);
  assert.equal(closed.state.active, false);
  assert.deepEqual(closed.restoredTabIds, ['tab-2', 'tab-1']);
});
