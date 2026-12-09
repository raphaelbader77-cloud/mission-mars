import {
  EditorView,
  ViewPlugin,
  lineNumbers,
  keymap,
  highlightActiveLine,
  drawSelection,
  placeholder,
} from "@codemirror/view";
import { t } from "./i18n.js";
import { Compartment, EditorState } from "@codemirror/state";
import { defaultKeymap, historyKeymap, history } from "@codemirror/commands";
import { sql, PostgreSQL } from "@codemirror/lang-sql";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
const colors = HighlightStyle.define([
  { tag: tags.keyword, color: "#ffb27a" },
  { tag: tags.string, color: "#a3e4bc" },
  { tag: tags.number, color: "#97d4ff" },
  { tag: tags.bool, color: "#c4bbff" },
  { tag: tags.lineComment, color: "#94a4b8" },
]);
export function buildEditor(parent, doc, run, onEdit) {
  const labels = new Compartment();
  const localized = () => [
    placeholder(t("interface.console.placeholder")),
    EditorView.contentAttributes.of({"aria-label":t("interface.console.query"),spellcheck:"false"}),
  ];
  const languageUpdates = ViewPlugin.fromClass(class {
    constructor(view) {
      this.updateLabels = () => view.dispatch({effects:labels.reconfigure(localized())});
      document.addEventListener("mars-language",this.updateLabels);
    }
    destroy() { document.removeEventListener("mars-language",this.updateLabels); }
  });
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(),
        history(),
        drawSelection(),
        highlightActiveLine(),
        sql({ dialect: PostgreSQL }),
        syntaxHighlighting(colors),
        EditorView.lineWrapping,
        labels.of(localized()),
        languageUpdates,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onEdit(u.state.doc.toString());
        }),
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              run();
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
      ],
    }),
  });
}
