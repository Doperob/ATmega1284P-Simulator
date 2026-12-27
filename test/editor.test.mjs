import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { EditorView } from '@codemirror/view';
import { currentCompletions, startCompletion, completionStatus } from '@codemirror/autocomplete';

const dom = new JSDOM('<div id="editor"></div>', { pretendToBeVisual: true });
for (const name of ['window', 'document', 'Window', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  const value = name === 'getComputedStyle' ? dom.window.getComputedStyle.bind(dom.window) : dom.window[name];
  Object.defineProperty(globalThis, name, { value, configurable: true });
}
const rect = { x: 0, y: 0, top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0, toJSON() {} };
dom.window.Range.prototype.getClientRects = () => [];
dom.window.Range.prototype.getBoundingClientRect = () => rect;
dom.window.HTMLElement.prototype.getBoundingClientRect = () => rect;
dom.window.document.elementFromPoint = () => null;

const { createEditor } = await import('../web/src/editor.js');
const editor = createEditor(document.querySelector('#editor'), {});
editor.setDoc('');
const input = editor.view.state.facet(EditorView.inputHandler)[0];
assert.equal(input(editor.view, 0, 0, '{'), true);
assert.equal(editor.getDoc(), '{}');
assert.equal(editor.view.state.selection.main.head, 1);
assert.equal(input(editor.view, 1, 1, '}'), true);
assert.equal(editor.view.state.selection.main.head, 2);

editor.setDoc('ret');
editor.view.dispatch({ selection: { anchor: 3 } });
assert.equal(startCompletion(editor.view), true);
for (let i = 0; i < 10 && completionStatus(editor.view.state) !== 'active'; i++) {
  await new Promise((resolve) => setTimeout(resolve, 20));
}
assert.equal(completionStatus(editor.view.state), 'active');
assert(currentCompletions(editor.view.state).some((completion) => completion.label === 'return'));

editor.view.destroy();
dom.window.close();
console.log('  ok   C/AVR completion and automatic bracket pairing');
