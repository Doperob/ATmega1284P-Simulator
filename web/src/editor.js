// CodeMirror 6 editor with C highlighting, compiler diagnostics, breakpoints and current-line marker.
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, gutter, GutterMarker, Decoration, drawSelection } from '@codemirror/view';
import { EditorState, StateField, StateEffect, RangeSet } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';
import { setDiagnostics } from '@codemirror/lint';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completeAnyWord, completeFromList, completionKeymap } from '@codemirror/autocomplete';

const setBps = StateEffect.define(), setCur = StateEffect.define();
const cCompletions = completeFromList([
  ...'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool _Complex _Imaginary'.split(' ').map((label) => ({ label, type: 'keyword' })),
  ...'bool size_t uint8_t uint16_t uint32_t int8_t int16_t int32_t'.split(' ').map((label) => ({ label, type: 'type', detail: 'C / AVR type' })),
  ...'main printf sprintf snprintf puts putchar getchar strlen strcmp strcpy memcpy memset'.split(' ').map((label) => ({ label, type: 'function', detail: 'C standard library' })),
  ...'DDRB PORTB PINB DDRC PORTC PINC DDRD PORTD PIND SREG F_CPU sei cli ISR _delay_ms _delay_us'.split(' ').map((label) => ({ label, type: 'constant', detail: 'AVR' })),
]);
class BP extends GutterMarker { toEl() { const e = document.createElement('span'); e.className = 'cm-bp'; e.textContent = '●'; return e; } }
const bpMarker = new BP();
const bpField = StateField.define({
  create: () => RangeSet.empty,
  update(v, tr) { for (const e of tr.effects) if (e.is(setBps)) return RangeSet.of(e.value.filter((n) => n >= 1 && n <= tr.state.doc.lines).sort((a, b) => a - b).map((n) => bpMarker.range(tr.state.doc.line(n).from))); return v.map(tr.changes); },
});
const curField = StateField.define({
  create: () => Decoration.none,
  update(v, tr) { for (const e of tr.effects) if (e.is(setCur)) return e.value && e.value <= tr.state.doc.lines ? Decoration.set([Decoration.line({ class: 'cm-curline' }).range(tr.state.doc.line(e.value).from)]) : Decoration.none; return v.map(tr.changes); },
  provide: (f) => EditorView.decorations.from(f),
});

export function createEditor(parent, { onChange, onRun, onSave, onBreakpoint }) {
  let silent = false;
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: '',
      extensions: [
        lineNumbers(), highlightActiveLine(), highlightActiveLineGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), autocompletion({ override: [cCompletions, completeAnyWord] }), cpp(), oneDark, bpField, curField,
        gutter({ class: 'cm-bp-gutter', markers: (v) => v.state.field(bpField), initialSpacer: () => bpMarker, domEventHandlers: { mousedown: (v, line) => { const n = v.state.doc.lineAt(line.from).number; onBreakpoint?.(n); return true; } } }),
        keymap.of([{ key: 'Mod-Enter', run: () => (onRun?.(), true) }, { key: 'Mod-s', run: () => (onSave?.(), true) }, ...closeBracketsKeymap, ...completionKeymap, indentWithTab, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((u) => { if (u.docChanged && !silent) onChange?.(u.state.doc.toString()); }),
        EditorState.tabSize.of(4),
      ],
    }),
  });
  return {
    view,
    setDoc(text) { silent = true; try { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: 0 } }); } finally { silent = false; } },
    getDoc: () => view.state.doc.toString(),
    setBreakpointLines(lines) { view.dispatch({ effects: setBps.of([...lines]) }); },
    setCurrentLine(n) { view.dispatch({ effects: setCur.of(n || 0) }); if (n && n <= view.state.doc.lines) view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(n).from, { y: 'center' }) }); },
    setDiagnostics(list) {
      const doc = view.state.doc, d = [];
      for (const x of list) {
        if (!x.line || x.line > doc.lines) continue;
        const ln = doc.line(x.line), from = Math.min(ln.to, ln.from + Math.max(0, (x.col || 1) - 1)); let to = from; const m = /^\w+/.exec(doc.sliceString(from, ln.to)); to = m ? from + m[0].length : Math.min(ln.to, from + 1);
        d.push({ from, to: Math.max(to, from + (ln.length ? 0 : 0)), severity: x.severity === 'error' ? 'error' : x.severity === 'info' ? 'info' : 'warning', message: x.message });
      }
      view.dispatch(setDiagnostics(view.state, d));
    },
  };
}
