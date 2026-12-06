# Fonts

Static cuts of Eczar and Archivo, one file per `fontFamily` in `@podpal/tokens` (`fontFiles`).
Both families are under the SIL Open Font License: `OFL-Eczar.txt`, `OFL-Archivo.txt`.

| File | Source | Cut at |
|---|---|---|
| `Eczar-SemiBold.ttf`, `Eczar-Bold.ttf`, `Eczar-ExtraBold.ttf` | `Eczar[wght].ttf` | wght 600, 700, 800 |
| `Archivo-Regular.ttf`, `Archivo-Medium.ttf`, `Archivo-SemiBold.ttf` | `Archivo[wdth,wght].ttf` | wght 400, 500, 600; wdth 100 |
| `ArchivoCondensed-SemiBold.ttf`, `ArchivoCondensed-Bold.ttf` | `Archivo[wdth,wght].ttf` | wght 600, 700; wdth 78 (the web's `font-stretch: 78%`) |

Sources are the variable fonts in [google/fonts](https://github.com/google/fonts), `ofl/eczar` and `ofl/archivo`:

```
b52af3a3b457f9b2278612b73c97eaf28270ffc91c99e4c90471cc15bb8748c6  Eczar[wght].ttf
0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053  Archivo[wdth,wght].ttf
```

`cut-fonts.py` makes the files with fontTools (4.69.1 gives these exact bytes):

```sh
uv run --no-project --with fonttools python -I cut-fonts.py <folder with the two variable fonts> .
```

Inside each file the family, full and PostScript names equal the file name, so `fontFamily: 'Eczar-Bold'`
resolves the same way on iOS (name table), Android (file name) and web (`useFonts` key).
`app.json` embeds the files in Android and iOS builds; `src/theme/fonts.ts` loads them everywhere else.
`test/fonts.test.ts` checks the files, the names inside them, `app.json` and the loader against the tokens.
