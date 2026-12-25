# Import your word list

In **Notebook**, choose **Import a list**, then paste plain text (one word per line) or a themed JSON document:

```json
{
  "format": "hanzinote-words",
  "version": 1,
  "theme": "Lesson 3 · Family",
  "words": [
    { "hanzi": "爸爸", "pinyin": "bàba", "translation": "dad" },
    { "hanzi": "妈妈" },
    { "pinyin": "gēge" },
    { "translation": "younger sister" }
  ]
}
```

One field is enough for each word (`hanzi`, `pinyin`, or an English or French `translation`); the bundled dictionaries fill in the rest. A bare JSON array of strings or objects also works.
